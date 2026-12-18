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

from fastapi import Depends, FastAPI, Header, HTTPException, Request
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
PASSWORD_PEPPER = os.environ.get("PASSWORD_PEPPER", "portfolio-unjoueur001-pepper-v1")

USERNAME_RE = re.compile(r"^[A-Za-z0-9_.-]{3,24}$")
MAX_AVATAR_LEN = 450_000  # ~300 KB en data URI base64
ADMIN_USERNAME = "unjoueur001"
MAX_POST_ATTACHMENTS = 30
MAX_POST_PAYLOAD_BYTES = 14_000_000  # ~10 Mo binaires encodés en base64
VALID_PRESETS = {"preset:letter", "preset:pierre", "preset:chat"}
VALID_STATUSES = {"online", "afk", "dnd", "offline"}

# Défis anti-robot en mémoire : {challenge_id: (expected_answer, expires_at)}
CHALLENGES: dict[str, tuple[int, float]] = {}

# Limitation anti brute-force sur les connexions : {key: [timestamps]}
FAILED_LOGINS: dict[str, list[float]] = {}
MAX_FAILED_ATTEMPTS = 6
LOCKOUT_WINDOW_SEC = 180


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
                    avatar TEXT DEFAULT 'preset:letter',
                    status TEXT NOT NULL DEFAULT 'online',
                    visit_count INTEGER NOT NULL DEFAULT 0,
                    created_at BIGINT NOT NULL
                )
                """
            )
            conn.execute(
                "ALTER TABLE users ADD COLUMN IF NOT EXISTS status TEXT NOT NULL DEFAULT 'online'"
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
            conn.execute(
                """
                CREATE TABLE IF NOT EXISTS posts (
                    id SERIAL PRIMARY KEY,
                    author TEXT NOT NULL,
                    title TEXT NOT NULL,
                    category TEXT NOT NULL DEFAULT 'Publication',
                    description TEXT NOT NULL DEFAULT '',
                    attachments_json TEXT NOT NULL DEFAULT '[]',
                    created_at BIGINT NOT NULL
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
                    avatar TEXT DEFAULT 'preset:letter',
                    status TEXT NOT NULL DEFAULT 'online',
                    visit_count INTEGER NOT NULL DEFAULT 0,
                    created_at INTEGER NOT NULL
                )
                """
            )
            cols = [r["name"] for r in conn.execute("PRAGMA table_info(users)").fetchall()]
            if "status" not in cols:
                conn.execute("ALTER TABLE users ADD COLUMN status TEXT NOT NULL DEFAULT 'online'")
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
            conn.execute(
                """
                CREATE TABLE IF NOT EXISTS posts (
                    id INTEGER PRIMARY KEY AUTOINCREMENT,
                    author TEXT NOT NULL,
                    title TEXT NOT NULL,
                    category TEXT NOT NULL DEFAULT 'Publication',
                    description TEXT NOT NULL DEFAULT '',
                    attachments_json TEXT NOT NULL DEFAULT '[]',
                    created_at INTEGER NOT NULL
                )
                """
            )
        sync_pseudos_file(conn)


def _peppered(password: str) -> bytes:
    return hmac.new(
        PASSWORD_PEPPER.encode("utf-8"), password.encode("utf-8"), hashlib.sha256
    ).digest()


def hash_password(password: str) -> str:
    """Hachage renforcé scrypt (memory-hard) + sel 16 octets + poivre serveur."""
    salt = secrets.token_bytes(16)
    dk = hashlib.scrypt(_peppered(password), salt=salt, n=2**14, r=8, p=1, dklen=32)
    return f"scrypt$16384$8$1${salt.hex()}${dk.hex()}"


def verify_password(password: str, stored: str) -> tuple[bool, bool]:
    """Retourne (valide, doit_migrer_vers_scrypt)."""
    try:
        parts = stored.split("$")
        if parts[0] == "scrypt" and len(parts) == 6:
            _, n_s, r_s, p_s, salt_hex, digest_hex = parts
            dk = hashlib.scrypt(
                _peppered(password),
                salt=bytes.fromhex(salt_hex),
                n=int(n_s),
                r=int(r_s),
                p=int(p_s),
                dklen=32,
            )
            return hmac.compare_digest(dk.hex(), digest_hex), False
        if parts[0] == "pbkdf2_sha256" and len(parts) == 4:
            _, iterations_s, salt_hex, digest_hex = parts
            dk = hashlib.pbkdf2_hmac(
                "sha256", password.encode("utf-8"), bytes.fromhex(salt_hex), int(iterations_s)
            )
            ok = hmac.compare_digest(dk.hex(), digest_hex)
            return ok, ok
        return False, False
    except Exception:
        return False, False


def validate_password_strength(password: str) -> None:
    if len(password) < 8:
        raise HTTPException(
            status_code=400,
            detail="Le mot de passe doit contenir au moins 8 caractères.",
        )
    if not any(c.islower() for c in password) or not any(c.isupper() for c in password) or not any(c.isdigit() for c in password):
        raise HTTPException(
            status_code=400,
            detail="Le mot de passe doit contenir au moins 1 majuscule, 1 minuscule et 1 chiffre.",
        )


def check_rate_limit(key: str) -> None:
    now = time.time()
    attempts = [t for t in FAILED_LOGINS.get(key, []) if now - t < LOCKOUT_WINDOW_SEC]
    FAILED_LOGINS[key] = attempts
    if len(attempts) >= MAX_FAILED_ATTEMPTS:
        raise HTTPException(
            status_code=429,
            detail="Trop de tentatives échouées. Réessaie dans 3 minutes.",
        )


def record_failed_login(key: str) -> None:
    now = time.time()
    attempts = [t for t in FAILED_LOGINS.get(key, []) if now - t < LOCKOUT_WINDOW_SEC]
    attempts.append(now)
    FAILED_LOGINS[key] = attempts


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
        return "preset:letter"
    if avatar in VALID_PRESETS:
        return avatar
    if not avatar.startswith("data:image/"):
        raise HTTPException(status_code=400, detail="Format d'image invalide.")
    if len(avatar) > MAX_AVATAR_LEN:
        raise HTTPException(status_code=400, detail="Image trop lourde (300 Ko max).")
    return avatar


def validate_status(status: str) -> str:
    s = status.strip().lower()
    if s not in VALID_STATUSES:
        raise HTTPException(status_code=400, detail="Statut invalide.")
    return s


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
        "avatar": row["avatar"] or "preset:letter",
        "status": row.get("status") or "online",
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
    avatar: Optional[str] = "preset:letter"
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
    status: Optional[str] = None
    current_password: Optional[str] = None
    new_password: Optional[str] = None


class StatusBody(BaseModel):
    status: str


class PostAttachment(BaseModel):
    kind: str  # "image" | "video" | "file" | "folder" | "link"
    name: str
    mime: Optional[str] = ""
    size: Optional[int] = 0
    folder: Optional[str] = ""
    data: Optional[str] = ""
    url: Optional[str] = ""


class CreatePostBody(BaseModel):
    title: str
    category: Optional[str] = "Publication"
    description: Optional[str] = ""
    attachments: list[PostAttachment] = []


def require_admin_user(user: dict = Depends(get_current_user)) -> dict:
    if (user.get("username") or "").lower() != ADMIN_USERNAME:
        raise HTTPException(
            status_code=403,
            detail="Seul le compte Unjoueur001 peut publier ou supprimer des posts.",
        )
    return user


def serialize_post(row: dict) -> dict:
    try:
        attachments = json.loads(row.get("attachments_json") or "[]")
        if not isinstance(attachments, list):
            attachments = []
    except Exception:
        attachments = []
    return {
        "id": row["id"],
        "author": row["author"],
        "title": row["title"],
        "category": row["category"],
        "description": row["description"],
        "attachments": attachments,
        "created_at": row["created_at"],
    }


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
    validate_password_strength(body.password)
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
                "INSERT INTO users (username, password_hash, avatar, status, visit_count, created_at) VALUES (?, ?, ?, 'online', 1, ?) RETURNING id",
                (username, pw_hash, avatar, now),
            )
            user_id = inserted["id"]
        else:
            cur = db_execute(
                conn,
                "INSERT INTO users (username, password_hash, avatar, status, visit_count, created_at) VALUES (?, ?, ?, 'online', 1, ?)",
                (username, pw_hash, avatar, now),
            )
            user_id = cur.lastrowid
        token = create_session(conn, user_id)
        sync_pseudos_file(conn)
        user = db_fetchone(conn, "SELECT * FROM users WHERE id = ?", (user_id,))

    return {"token": token, "user": user_payload(user)}


@app.post("/api/auth/login")
def login(body: LoginBody, request: Request) -> dict:
    verify_challenge(body.challenge_id, body.challenge_answer)
    username = body.username.strip()
    rate_key = f"{request.client.host if request.client else 'unknown'}:{username.lower()}"
    check_rate_limit(rate_key)

    with get_db() as conn:
        user = db_fetchone(
            conn, "SELECT * FROM users WHERE LOWER(username) = LOWER(?)", (username,)
        )
        ok, should_upgrade = (
            verify_password(body.password, user["password_hash"]) if user else (False, False)
        )
        if not user or not ok:
            record_failed_login(rate_key)
            raise HTTPException(status_code=401, detail="Pseudo ou mot de passe incorrect.")

        FAILED_LOGINS.pop(rate_key, None)
        if should_upgrade:
            db_execute(
                conn,
                "UPDATE users SET password_hash = ? WHERE id = ?",
                (hash_password(body.password), user["id"]),
            )
        new_status = user.get("status") if user.get("status") in {"online", "afk", "dnd"} else "online"
        db_execute(
            conn,
            "UPDATE users SET visit_count = visit_count + 1, status = ? WHERE id = ?",
            (new_status, user["id"]),
        )
        token = create_session(conn, user["id"])
        user = db_fetchone(conn, "SELECT * FROM users WHERE id = ?", (user["id"],))

    return {"token": token, "user": user_payload(user)}


@app.post("/api/auth/logout")
def logout(authorization: Optional[str] = Header(default=None)) -> dict[str, bool]:
    if authorization and authorization.startswith("Bearer "):
        token = authorization[7:].strip()
        with get_db() as conn:
            row = db_fetchone(conn, "SELECT user_id FROM sessions WHERE token = ?", (token,))
            if row:
                db_execute(conn, "UPDATE users SET status = 'offline' WHERE id = ?", (row["user_id"],))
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



@app.patch("/api/auth/status")
def update_status(body: StatusBody, user: dict = Depends(get_current_user)) -> dict:
    new_status = validate_status(body.status)
    with get_db() as conn:
        db_execute(conn, "UPDATE users SET status = ? WHERE id = ?", (new_status, user["id"]))
        updated = db_fetchone(conn, "SELECT * FROM users WHERE id = ?", (user["id"],))
    return {"user": user_payload(updated)}



@app.patch("/api/auth/profile")
def update_profile(
    body: ProfileUpdateBody, user: dict = Depends(get_current_user)
) -> dict:
    new_username = user["username"]
    new_avatar = user["avatar"] or "preset:letter"
    new_status = user.get("status") or "online"
    new_hash = user["password_hash"]
    username_changed = False

    if body.username is not None and body.username.strip() != user["username"]:
        new_username = validate_username(body.username)
        username_changed = True

    if body.avatar is not None:
        new_avatar = validate_avatar(body.avatar)

    if body.status is not None:
        new_status = validate_status(body.status)

    if body.new_password:
        validate_password_strength(body.new_password)
        ok, _ = verify_password(body.current_password or "", user["password_hash"])
        if not body.current_password or not ok:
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
            "UPDATE users SET username = ?, avatar = ?, status = ?, password_hash = ? WHERE id = ?",
            (new_username, new_avatar, new_status, new_hash, user["id"]),
        )
        if username_changed:
            sync_pseudos_file(conn)
        updated = db_fetchone(conn, "SELECT * FROM users WHERE id = ?", (user["id"],))

    return {"user": user_payload(updated)}


@app.get("/api/posts")
def list_posts() -> dict:
    with get_db() as conn:
        rows = db_fetchall(conn, "SELECT * FROM posts ORDER BY created_at DESC, id DESC")
    return {"posts": [serialize_post(r) for r in rows]}


@app.post("/api/posts")
def create_post(body: CreatePostBody, user: dict = Depends(require_admin_user)) -> dict:
    title = body.title.strip()
    if not title or len(title) > 160:
        raise HTTPException(status_code=400, detail="Le titre doit contenir entre 1 et 160 caractères.")
    category = (body.category or "Publication").strip()[:48] or "Publication"
    description = (body.description or "").strip()[:5000]

    if len(body.attachments) > MAX_POST_ATTACHMENTS:
        raise HTTPException(
            status_code=400, detail=f"Maximum {MAX_POST_ATTACHMENTS} fichiers/médias par publication."
        )

    cleaned: list[dict] = []
    total_size = 0
    for att in body.attachments:
        kind = att.kind if att.kind in {"image", "video", "file", "folder", "link"} else "file"
        name = (att.name or "fichier").strip()[:180]
        data = att.data or ""
        url = (att.url or "").strip()[:500]
        if url and not (url.startswith("http://") or url.startswith("https://")):
            raise HTTPException(status_code=400, detail="Les liens doivent commencer par http:// ou https://.")
        total_size += len(data)
        if total_size > MAX_POST_PAYLOAD_BYTES:
            raise HTTPException(
                status_code=413, detail="Taille totale des fichiers trop grande (10 Mo max par post)."
            )
        cleaned.append(
            {
                "kind": kind,
                "name": name,
                "mime": (att.mime or "")[:100],
                "size": int(att.size or 0),
                "folder": (att.folder or "").strip()[:180],
                "data": data,
                "url": url,
            }
        )

    now = int(time.time())
    attachments_json = json.dumps(cleaned, ensure_ascii=False)

    with get_db() as conn:
        if USE_PG:
            inserted = db_fetchone(
                conn,
                "INSERT INTO posts (author, title, category, description, attachments_json, created_at) VALUES (?, ?, ?, ?, ?, ?) RETURNING id",
                (user["username"], title, category, description, attachments_json, now),
            )
            post_id = inserted["id"]
        else:
            cur = db_execute(
                conn,
                "INSERT INTO posts (author, title, category, description, attachments_json, created_at) VALUES (?, ?, ?, ?, ?, ?)",
                (user["username"], title, category, description, attachments_json, now),
            )
            post_id = cur.lastrowid
        row = db_fetchone(conn, "SELECT * FROM posts WHERE id = ?", (post_id,))

    return {"post": serialize_post(row)}


@app.delete("/api/posts/{post_id}")
def delete_post(post_id: int, _user: dict = Depends(require_admin_user)) -> dict[str, bool]:
    with get_db() as conn:
        existing = db_fetchone(conn, "SELECT id FROM posts WHERE id = ?", (post_id,))
        if not existing:
            raise HTTPException(status_code=404, detail="Publication introuvable.")
        db_execute(conn, "DELETE FROM posts WHERE id = ?", (post_id,))
    return {"ok": True}
