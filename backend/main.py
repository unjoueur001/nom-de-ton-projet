import hashlib
import hmac
import json
import os
import re
import secrets
import sqlite3
import time
from contextlib import asynccontextmanager, contextmanager
from pathlib import Path
from typing import Any, Optional

from fastapi import Depends, FastAPI, Header, HTTPException
from fastapi.middleware.cors import CORSMiddleware
from pydantic import BaseModel

try:
    import psycopg
    from psycopg.rows import dict_row
except ImportError:
    psycopg = None
    dict_row = None

DATABASE_URL = os.environ.get("DATABASE_URL", "").strip()
USE_PG = bool(DATABASE_URL and psycopg is not None)
DB_PATH = Path(os.environ.get("VISITS_DB_PATH", Path(__file__).parent / "visits.db"))
PSEUDOS_FILE = Path(__file__).parent.parent / "V°7" / "data" / "pseudos.json"

USERNAME_RE = re.compile(r"^[A-Za-z0-9_.-]{3,24}$")
MAX_AVATAR_LEN = 450_000  # ~300 KB en data URI base64

# Défis anti-robot en mémoire : {challenge_id: (expected_answer, expires_at)}
CHALLENGES: dict[str, tuple[int, float]] = {}


def _adapt_sql(sql: str) -> str:
    return sql.replace("?", "%s") if USE_PG else sql


@contextmanager
def get_db():
    if USE_PG:
        conn = psycopg.connect(DATABASE_URL, row_factory=dict_row)
        try:
            yield conn
            conn.commit()
        except Exception:
            conn.rollback()
            raise
        finally:
            conn.close()
    else:
        DB_PATH.parent.mkdir(parents=True, exist_ok=True)
        conn = sqlite3.connect(DB_PATH)
        conn.row_factory = sqlite3.Row
        try:
            yield conn
            conn.commit()
        except Exception:
            conn.rollback()
            raise
        finally:
            conn.close()


def db_execute(conn: Any, sql: str, params: tuple = ()):
    return conn.execute(_adapt_sql(sql), params)


def db_fetchone(conn: Any, sql: str, params: tuple = ()) -> Optional[dict]:
    row = db_execute(conn, sql, params).fetchone()
    return dict(row) if row is not None else None


def db_fetchall(conn: Any, sql: str, params: tuple = ()) -> list[dict]:
    rows = db_execute(conn, sql, params).fetchall()
    return [dict(r) for r in rows]


def sync_pseudos_file(conn: Any) -> None:
    """Enregistre la liste publique des pseudos utilisés (sans mots de passe) dans V°7/data/pseudos.json."""
    try:
        rows = db_fetchall(conn, "SELECT username FROM users ORDER BY LOWER(username)")
        PSEUDOS_FILE.parent.mkdir(parents=True, exist_ok=True)
        PSEUDOS_FILE.write_text(
            json.dumps({"pseudos": [r["username"] for r in rows]}, ensure_ascii=False, indent=2) + "\n",
            encoding="utf-8",
        )
    except OSError:
        pass


def init_db() -> None:
    with get_db() as conn:
        if USE_PG:
            conn.execute(
                """
                CREATE TABLE IF NOT EXISTS site_stats (
                    id INTEGER PRIMARY KEY CHECK (id = 1),
                    total_visits INTEGER NOT NULL DEFAULT 0
                )
                """
            )
            conn.execute(
                "INSERT INTO site_stats (id, total_visits) VALUES (1, 0) ON CONFLICT (id) DO NOTHING"
            )
            conn.execute(
                """
                CREATE TABLE IF NOT EXISTS users (
                    id SERIAL PRIMARY KEY,
                    username TEXT NOT NULL UNIQUE,
                    password_hash TEXT NOT NULL,
                    avatar TEXT DEFAULT '',
                    visit_count INTEGER NOT NULL DEFAULT 0,
                    created_at BIGINT NOT NULL
                )
                """
            )
            conn.execute(
                "CREATE UNIQUE INDEX IF NOT EXISTS idx_users_username_lower ON users (LOWER(username))"
            )
            conn.execute(
                """
                CREATE TABLE IF NOT EXISTS sessions (
                    token TEXT PRIMARY KEY,
                    user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
                    created_at BIGINT NOT NULL,
                    expires_at BIGINT NOT NULL
                )
                """
            )
        else:
            conn.execute(
                """
                CREATE TABLE IF NOT EXISTS site_stats (
                    id INTEGER PRIMARY KEY CHECK (id = 1),
                    total_visits INTEGER NOT NULL DEFAULT 0
                )
                """
            )
            conn.execute(
                "INSERT OR IGNORE INTO site_stats (id, total_visits) VALUES (1, 0)"
            )
            conn.execute(
                """
                CREATE TABLE IF NOT EXISTS users (
                    id INTEGER PRIMARY KEY AUTOINCREMENT,
                    username TEXT NOT NULL UNIQUE COLLATE NOCASE,
                    password_hash TEXT NOT NULL,
                    avatar TEXT DEFAULT '',
                    visit_count INTEGER NOT NULL DEFAULT 0,
                    created_at INTEGER NOT NULL
                )
                """
            )
            conn.execute(
                """
                CREATE TABLE IF NOT EXISTS sessions (
                    token TEXT PRIMARY KEY,
                    user_id INTEGER NOT NULL,
                    created_at INTEGER NOT NULL,
                    expires_at INTEGER NOT NULL,
                    FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
                )
                """
            )
        sync_pseudos_file(conn)


def hash_password(password: str) -> str:
    salt = secrets.token_hex(16)
    dk = hashlib.pbkdf2_hmac("sha256", password.encode("utf-8"), bytes.fromhex(salt), 200_000)
    return f"pbkdf2_sha256$200000${salt}${dk.hex()}"


def verify_password(password: str, stored: str) -> bool:
    try:
        algo, iterations_s, salt, digest_hex = stored.split("$")
        if algo != "pbkdf2_sha256":
            return False
        dk = hashlib.pbkdf2_hmac(
            "sha256", password.encode("utf-8"), bytes.fromhex(salt), int(iterations_s)
        )
        return hmac.compare_digest(dk.hex(), digest_hex)
    except Exception:
        return False


def validate_username(username: str) -> str:
    u = username.strip()
    if not USERNAME_RE.match(u):
        raise HTTPException(
            status_code=400,
            detail="Le pseudo doit contenir 3 à 24 caractères (lettres, chiffres, _, ., -).",
        )
    return u


def validate_avatar(avatar: Optional[str]) -> str:
    if not avatar:
        return ""
    if not avatar.startswith("data:image/"):
        raise HTTPException(status_code=400, detail="Format d'image invalide.")
    if len(avatar) > MAX_AVATAR_LEN:
        raise HTTPException(status_code=400, detail="Image trop lourde (300 Ko max).")
    return avatar


def cleanup_challenges() -> None:
    now = time.time()
    expired = [cid for cid, (_ans, exp) in CHALLENGES.items() if exp < now]
    for cid in expired:
        CHALLENGES.pop(cid, None)


def verify_challenge(challenge_id: str, answer: str) -> None:
    cleanup_challenges()
    entry = CHALLENGES.pop(challenge_id, None)
    if not entry:
        raise HTTPException(
            status_code=400,
            detail="Vérification anti-robot expirée ou invalide. Recharge le calcul.",
        )
    expected, _exp = entry
    try:
        given = int(str(answer).strip())
    except ValueError:
        raise HTTPException(status_code=400, detail="Réponse anti-robot incorrecte.")
    if given != expected:
        raise HTTPException(status_code=400, detail="Réponse anti-robot incorrecte.")


def create_session(conn: Any, user_id: int) -> str:
    token = secrets.token_urlsafe(32)
    now = int(time.time())
    expires = now + 60 * 60 * 24 * 30  # 30 jours
    db_execute(
        conn,
        "INSERT INTO sessions (token, user_id, created_at, expires_at) VALUES (?, ?, ?, ?)",
        (token, user_id, now, expires),
    )
    return token


def user_payload(row: dict) -> dict:
    return {
        "id": row["id"],
        "username": row["username"],
        "avatar": row["avatar"] or "",
        "visit_count": row["visit_count"],
        "created_at": row["created_at"],
    }


def get_current_user(authorization: Optional[str] = Header(default=None)) -> dict:
    if not authorization or not authorization.startswith("Bearer "):
        raise HTTPException(status_code=401, detail="Non connecté.")
    token = authorization[7:].strip()
    now = int(time.time())
    with get_db() as conn:
        row = db_fetchone(
            conn,
            """
            SELECT u.* FROM users u
            JOIN sessions s ON s.user_id = u.id
            WHERE s.token = ? AND s.expires_at > ?
            """,
            (token, now),
        )
    if not row:
        raise HTTPException(status_code=401, detail="Session expirée ou invalide.")
    return row


class RegisterBody(BaseModel):
    username: str
    password: str
    avatar: Optional[str] = ""
    challenge_id: str
    challenge_answer: str


class LoginBody(BaseModel):
    username: str
    password: str
    challenge_id: str
    challenge_answer: str


class ProfileUpdateBody(BaseModel):
    username: Optional[str] = None
    avatar: Optional[str] = None
    current_password: Optional[str] = None
    new_password: Optional[str] = None


@asynccontextmanager
async def lifespan(_app: FastAPI):
    init_db()
    yield


app = FastAPI(title="Site Visits & Accounts API", lifespan=lifespan)

app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_methods=["GET", "POST", "PATCH", "DELETE", "OPTIONS"],
    allow_headers=["*"],
)


@app.get("/health")
def health() -> dict[str, str]:
    return {"status": "ok", "database": "postgresql" if USE_PG else "sqlite"}


@app.post("/api/visits")
def record_visit() -> dict[str, int]:
    """Increment the global visit counter by 1 and return the new total."""
    with get_db() as conn:
        db_execute(conn, "UPDATE site_stats SET total_visits = total_visits + 1 WHERE id = 1")
        row = db_fetchone(conn, "SELECT total_visits FROM site_stats WHERE id = 1")
    return {"total_visits": row["total_visits"]}


@app.get("/api/visits")
def get_visits() -> dict[str, int]:
    """Return the current global visit count without incrementing."""
    with get_db() as conn:
        row = db_fetchone(conn, "SELECT total_visits FROM site_stats WHERE id = 1")
    return {"total_visits": row["total_visits"]}


@app.get("/api/auth/challenge")
def get_challenge() -> dict[str, str]:
    cleanup_challenges()
    a = secrets.randbelow(9) + 2
    b = secrets.randbelow(9) + 1
    cid = secrets.token_urlsafe(12)
    CHALLENGES[cid] = (a + b, time.time() + 300)
    return {"challenge_id": cid, "question": f"Combien font {a} + {b} ?"}


@app.get("/api/auth/check-username")
def check_username(username: str) -> dict[str, bool]:
    u = username.strip()
    if not USERNAME_RE.match(u):
        return {"available": False, "valid": False}
    with get_db() as conn:
        row = db_fetchone(conn, "SELECT 1 AS ok FROM users WHERE LOWER(username) = LOWER(?)", (u,))
    return {"available": row is None, "valid": True}


@app.post("/api/auth/register")
def register(body: RegisterBody) -> dict:
    verify_challenge(body.challenge_id, body.challenge_answer)
    username = validate_username(body.username)
    if len(body.password) < 6:
        raise HTTPException(
            status_code=400, detail="Le mot de passe doit faire au moins 6 caractères."
        )
    avatar = validate_avatar(body.avatar)
    pw_hash = hash_password(body.password)
    now = int(time.time())

    with get_db() as conn:
        existing = db_fetchone(
            conn, "SELECT 1 AS ok FROM users WHERE LOWER(username) = LOWER(?)", (username,)
        )
        if existing:
            raise HTTPException(status_code=409, detail="Ce pseudo est déjà pris.")
        if USE_PG:
            inserted = db_fetchone(
                conn,
                "INSERT INTO users (username, password_hash, avatar, visit_count, created_at) VALUES (?, ?, ?, 1, ?) RETURNING id",
                (username, pw_hash, avatar, now),
            )
            user_id = inserted["id"]
        else:
            cur = db_execute(
                conn,
                "INSERT INTO users (username, password_hash, avatar, visit_count, created_at) VALUES (?, ?, ?, 1, ?)",
                (username, pw_hash, avatar, now),
            )
            user_id = cur.lastrowid
        token = create_session(conn, user_id)
        sync_pseudos_file(conn)
        user = db_fetchone(conn, "SELECT * FROM users WHERE id = ?", (user_id,))

    return {"token": token, "user": user_payload(user)}


@app.post("/api/auth/login")
def login(body: LoginBody) -> dict:
    verify_challenge(body.challenge_id, body.challenge_answer)
    username = body.username.strip()
    with get_db() as conn:
        user = db_fetchone(
            conn, "SELECT * FROM users WHERE LOWER(username) = LOWER(?)", (username,)
        )
        if not user or not verify_password(body.password, user["password_hash"]):
            raise HTTPException(status_code=401, detail="Pseudo ou mot de passe incorrect.")
        db_execute(conn, "UPDATE users SET visit_count = visit_count + 1 WHERE id = ?", (user["id"],))
        token = create_session(conn, user["id"])
        user = db_fetchone(conn, "SELECT * FROM users WHERE id = ?", (user["id"],))

    return {"token": token, "user": user_payload(user)}


@app.post("/api/auth/logout")
def logout(authorization: Optional[str] = Header(default=None)) -> dict[str, bool]:
    if authorization and authorization.startswith("Bearer "):
        token = authorization[7:].strip()
        with get_db() as conn:
            db_execute(conn, "DELETE FROM sessions WHERE token = ?", (token,))
    return {"ok": True}


@app.get("/api/auth/me")
def me(user: dict = Depends(get_current_user)) -> dict:
    return {"user": user_payload(user)}


@app.post("/api/auth/visit")
def record_user_visit(user: dict = Depends(get_current_user)) -> dict:
    with get_db() as conn:
        db_execute(conn, "UPDATE users SET visit_count = visit_count + 1 WHERE id = ?", (user["id"],))
        updated = db_fetchone(conn, "SELECT * FROM users WHERE id = ?", (user["id"],))
    return {"user": user_payload(updated)}


@app.patch("/api/auth/profile")
def update_profile(
    body: ProfileUpdateBody, user: dict = Depends(get_current_user)
) -> dict:
    new_username = user["username"]
    new_avatar = user["avatar"] or ""
    new_hash = user["password_hash"]
    username_changed = False

    if body.username is not None and body.username.strip() != user["username"]:
        new_username = validate_username(body.username)
        username_changed = True

    if body.avatar is not None:
        new_avatar = validate_avatar(body.avatar)

    if body.new_password:
        if len(body.new_password) < 6:
            raise HTTPException(
                status_code=400, detail="Le nouveau mot de passe doit faire au moins 6 caractères."
            )
        if not body.current_password or not verify_password(body.current_password, user["password_hash"]):
            raise HTTPException(status_code=400, detail="Mot de passe actuel incorrect.")
        new_hash = hash_password(body.new_password)

    with get_db() as conn:
        if username_changed:
            taken = db_fetchone(
                conn,
                "SELECT 1 AS ok FROM users WHERE LOWER(username) = LOWER(?) AND id != ?",
                (new_username, user["id"]),
            )
            if taken:
                raise HTTPException(status_code=409, detail="Ce pseudo est déjà pris.")
        db_execute(
            conn,
            "UPDATE users SET username = ?, avatar = ?, password_hash = ? WHERE id = ?",
            (new_username, new_avatar, new_hash, user["id"]),
        )
        if username_changed:
            sync_pseudos_file(conn)
        updated = db_fetchone(conn, "SELECT * FROM users WHERE id = ?", (user["id"],))

    return {"user": user_payload(updated)}
