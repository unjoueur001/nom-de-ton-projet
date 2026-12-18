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
from pydantic import BaseModel, Field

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
MAX_PASSWORD_LEN = 128
MAX_AVATAR_LEN = 450_000  # ~300 KB en data URI base64
ADMIN_USERNAME = "unjoueur001"
VALID_PRESETS = {"preset:letter", "preset:pierre", "preset:chat"}
VALID_STATUSES = {"online", "afk", "dnd", "offline"}

SAFE_IMAGE_DATA_RE = re.compile(r"^data:image/(png|jpeg|jpg|webp|gif);base64,[A-Za-z0-9+/=\s]+$", re.IGNORECASE)
SAFE_VIDEO_DATA_RE = re.compile(r"^data:video/(mp4|webm|ogg);base64,[A-Za-z0-9+/=\s]+$", re.IGNORECASE)
GENERIC_DATA_URI_RE = re.compile(r"^data:([a-z0-9.+-]+/[a-z0-9.+-]+);base64,[A-Za-z0-9+/=\s]+$", re.IGNORECASE)
FORBIDDEN_FILE_MIMES = {
    "text/html",
    "application/xhtml+xml",
    "image/svg+xml",
    "text/javascript",
    "application/javascript",
    "application/ecmascript",
    "text/xml",
    "application/xml",
}

# Défis anti-robot en mémoire : {challenge_id: (expected_answer, expires_at)}
CHALLENGES: dict[str, tuple[int, float]] = {}
MAX_CHALLENGES = 2000

# Limitation anti brute-force sur les connexions : {key: [timestamps]}
FAILED_LOGINS: dict[str, list[float]] = {}
MAX_RATE_LIMIT_KEYS = 5000
MAX_FAILED_ATTEMPTS = 6
MAX_IP_ATTEMPTS = 24
MAX_CHALLENGE_REQUESTS = 30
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


def generate_account_id() -> str:
    return f"ACC-{secrets.token_hex(24)}"


def generate_private_account_id() -> str:
    return f"PRV-{secrets.token_hex(32)}"


def generate_session_id() -> str:
    return f"SES-{secrets.token_hex(20)}"


def ensure_admin_identity(conn: Any) -> None:
    """Verrouille l'identité administrateur (ID public + ID privé + pseudo) sur le compte Unjoueur001."""
    existing = db_fetchone(conn, "SELECT * FROM admin_identity WHERE id = 1")
    if existing:
        return
    admin_row = db_fetchone(
        conn, "SELECT * FROM users WHERE LOWER(username) = LOWER(?)", (ADMIN_USERNAME,)
    )
    if not admin_row:
        return
    pub_id = admin_row.get("account_id") or generate_account_id()
    prv_id = admin_row.get("private_account_id") or generate_private_account_id()
    if not admin_row.get("account_id") or not admin_row.get("private_account_id"):
        db_execute(
            conn,
            "UPDATE users SET account_id = ?, private_account_id = ? WHERE id = ?",
            (pub_id, prv_id, admin_row["id"]),
        )
    db_execute(
        conn,
        "UPDATE users SET is_admin = ? WHERE id = ?",
        (True if USE_PG else 1, admin_row["id"]),
    )
    db_execute(
        conn,
        """
        INSERT INTO admin_identity (id, user_id, account_id, private_account_id, username)
        VALUES (1, ?, ?, ?, ?)
        """,
        (admin_row["id"], pub_id, prv_id, admin_row["username"]),
    )


def is_verified_admin(conn: Any, user: Optional[dict]) -> bool:
    """Vérifie l'administrateur par ID public + ID privé (caché) + pseudo + statut admin."""
    if not user or not bool(user.get("is_admin")):
        return False
    username = (user.get("username") or "").lower()
    if username != ADMIN_USERNAME:
        return False
    pub_id = user.get("account_id") or ""
    prv_id = user.get("private_account_id") or ""
    if not pub_id or not prv_id:
        return False
    admin_id_row = db_fetchone(conn, "SELECT * FROM admin_identity WHERE id = 1")
    if not admin_id_row:
        return False
    expected_pub = os.environ.get("ADMIN_PUBLIC_ACCOUNT_ID", "").strip() or (admin_id_row.get("account_id") or "")
    expected_prv = os.environ.get("ADMIN_PRIVATE_ACCOUNT_ID", "").strip() or (admin_id_row.get("private_account_id") or "")
    if not expected_pub or not expected_prv:
        return False
    return (
        hmac.compare_digest(pub_id, expected_pub)
        and hmac.compare_digest(prv_id, expected_prv)
        and (admin_id_row.get("username") or "").lower() == ADMIN_USERNAME
    )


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
                    account_id TEXT UNIQUE,
                    private_account_id TEXT UNIQUE,
                    username TEXT NOT NULL UNIQUE,
                    password_hash TEXT NOT NULL,
                    avatar TEXT DEFAULT 'preset:letter',
                    status TEXT NOT NULL DEFAULT 'online',
                    is_admin BOOLEAN NOT NULL DEFAULT FALSE,
                    visit_count INTEGER NOT NULL DEFAULT 0,
                    created_at BIGINT NOT NULL
                )
                """
            )
            conn.execute(
                "ALTER TABLE users ADD COLUMN IF NOT EXISTS account_id TEXT"
            )
            conn.execute(
                "ALTER TABLE users ADD COLUMN IF NOT EXISTS private_account_id TEXT"
            )
            conn.execute(
                "ALTER TABLE users ADD COLUMN IF NOT EXISTS status TEXT NOT NULL DEFAULT 'online'"
            )
            conn.execute(
                "ALTER TABLE users ADD COLUMN IF NOT EXISTS is_admin BOOLEAN NOT NULL DEFAULT FALSE"
            )
            conn.execute(
                "UPDATE users SET is_admin = TRUE WHERE LOWER(username) = LOWER(%s)",
                (ADMIN_USERNAME,),
            )
            missing_acc = db_fetchall(conn, "SELECT id FROM users WHERE account_id IS NULL OR account_id = ''")
            for row in missing_acc:
                db_execute(conn, "UPDATE users SET account_id = ? WHERE id = ?", (generate_account_id(), row["id"]))
            missing_prv = db_fetchall(conn, "SELECT id FROM users WHERE private_account_id IS NULL OR private_account_id = ''")
            for row in missing_prv:
                db_execute(conn, "UPDATE users SET private_account_id = ? WHERE id = ?", (generate_private_account_id(), row["id"]))
            conn.execute(
                "CREATE UNIQUE INDEX IF NOT EXISTS idx_users_account_id ON users (account_id)"
            )
            conn.execute(
                "CREATE UNIQUE INDEX IF NOT EXISTS idx_users_private_account_id ON users (private_account_id)"
            )
            conn.execute(
                "CREATE UNIQUE INDEX IF NOT EXISTS idx_users_username_lower ON users (LOWER(username))"
            )
            conn.execute(
                """
                CREATE TABLE IF NOT EXISTS admin_identity (
                    id INTEGER PRIMARY KEY CHECK (id = 1),
                    user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
                    account_id TEXT NOT NULL,
                    private_account_id TEXT NOT NULL,
                    username TEXT NOT NULL
                )
                """
            )
            conn.execute(
                """
                CREATE TABLE IF NOT EXISTS sessions (
                    token TEXT PRIMARY KEY,
                    session_id TEXT UNIQUE,
                    user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
                    created_at BIGINT NOT NULL,
                    expires_at BIGINT NOT NULL
                )
                """
            )
            conn.execute(
                "ALTER TABLE sessions ADD COLUMN IF NOT EXISTS session_id TEXT"
            )
            missing_ses = db_fetchall(conn, "SELECT token FROM sessions WHERE session_id IS NULL OR session_id = ''")
            for row in missing_ses:
                db_execute(conn, "UPDATE sessions SET session_id = ? WHERE token = ?", (generate_session_id(), row["token"]))
            conn.execute(
                """
                CREATE TABLE IF NOT EXISTS posts (
                    id SERIAL PRIMARY KEY,
                    author TEXT NOT NULL,
                    title TEXT NOT NULL,
                    category TEXT NOT NULL DEFAULT 'Publication',
                    description TEXT NOT NULL DEFAULT '',
                    attachments_json TEXT NOT NULL DEFAULT '[]',
                    font TEXT NOT NULL DEFAULT 'default',
                    card_style TEXT NOT NULL DEFAULT 'classic',
                    card_color TEXT NOT NULL DEFAULT '',
                    created_at BIGINT NOT NULL
                )
                """
            )
            conn.execute("ALTER TABLE posts ADD COLUMN IF NOT EXISTS font TEXT NOT NULL DEFAULT 'default'")
            conn.execute("ALTER TABLE posts ADD COLUMN IF NOT EXISTS card_style TEXT NOT NULL DEFAULT 'classic'")
            conn.execute("ALTER TABLE posts ADD COLUMN IF NOT EXISTS card_color TEXT NOT NULL DEFAULT ''")
            conn.execute(
                """
                CREATE TABLE IF NOT EXISTS notifications (
                    id SERIAL PRIMARY KEY,
                    author TEXT NOT NULL,
                    title TEXT NOT NULL,
                    message TEXT NOT NULL,
                    link TEXT NOT NULL DEFAULT '',
                    created_at BIGINT NOT NULL,
                    updated_at BIGINT NOT NULL
                )
                """
            )
            conn.execute(
                """
                CREATE TABLE IF NOT EXISTS private_feedback (
                    id SERIAL PRIMARY KEY,
                    sender TEXT NOT NULL DEFAULT 'Anonyme',
                    message TEXT NOT NULL,
                    created_at BIGINT NOT NULL
                )
                """
            )
            conn.execute(
                """
                CREATE TABLE IF NOT EXISTS gallery_photos (
                    id SERIAL PRIMARY KEY,
                    author TEXT NOT NULL,
                    title TEXT NOT NULL,
                    shader TEXT NOT NULL DEFAULT '',
                    image_data TEXT NOT NULL,
                    created_at BIGINT NOT NULL
                )
                """
            )
            conn.execute(
                """
                CREATE TABLE IF NOT EXISTS pages_config (
                    page_key TEXT PRIMARY KEY,
                    is_public INTEGER NOT NULL DEFAULT 1,
                    title TEXT NOT NULL DEFAULT '',
                    subtitle TEXT NOT NULL DEFAULT '',
                    blocks_json TEXT NOT NULL DEFAULT '[]',
                    updated_at BIGINT NOT NULL DEFAULT 0
                )
                """
            )
            conn.execute(
                """
                CREATE TABLE IF NOT EXISTS custom_credits (
                    id SERIAL PRIMARY KEY,
                    label TEXT NOT NULL,
                    value TEXT NOT NULL,
                    link TEXT NOT NULL DEFAULT '',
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
                    account_id TEXT UNIQUE,
                    private_account_id TEXT UNIQUE,
                    username TEXT NOT NULL UNIQUE COLLATE NOCASE,
                    password_hash TEXT NOT NULL,
                    avatar TEXT DEFAULT 'preset:letter',
                    status TEXT NOT NULL DEFAULT 'online',
                    is_admin INTEGER NOT NULL DEFAULT 0,
                    visit_count INTEGER NOT NULL DEFAULT 0,
                    created_at INTEGER NOT NULL
                )
                """
            )
            cols = [r["name"] for r in conn.execute("PRAGMA table_info(users)").fetchall()]
            if "account_id" not in cols:
                conn.execute("ALTER TABLE users ADD COLUMN account_id TEXT")
            if "private_account_id" not in cols:
                conn.execute("ALTER TABLE users ADD COLUMN private_account_id TEXT")
            if "status" not in cols:
                conn.execute("ALTER TABLE users ADD COLUMN status TEXT NOT NULL DEFAULT 'online'")
            if "is_admin" not in cols:
                conn.execute("ALTER TABLE users ADD COLUMN is_admin INTEGER NOT NULL DEFAULT 0")
            conn.execute(
                "UPDATE users SET is_admin = 1 WHERE LOWER(username) = LOWER(?)",
                (ADMIN_USERNAME,),
            )
            missing_acc = db_fetchall(conn, "SELECT id FROM users WHERE account_id IS NULL OR account_id = ''")
            for row in missing_acc:
                db_execute(conn, "UPDATE users SET account_id = ? WHERE id = ?", (generate_account_id(), row["id"]))
            missing_prv = db_fetchall(conn, "SELECT id FROM users WHERE private_account_id IS NULL OR private_account_id = ''")
            for row in missing_prv:
                db_execute(conn, "UPDATE users SET private_account_id = ? WHERE id = ?", (generate_private_account_id(), row["id"]))
            conn.execute(
                "CREATE UNIQUE INDEX IF NOT EXISTS idx_users_account_id ON users (account_id)"
            )
            conn.execute(
                "CREATE UNIQUE INDEX IF NOT EXISTS idx_users_private_account_id ON users (private_account_id)"
            )
            conn.execute(
                """
                CREATE TABLE IF NOT EXISTS admin_identity (
                    id INTEGER PRIMARY KEY CHECK (id = 1),
                    user_id INTEGER NOT NULL,
                    account_id TEXT NOT NULL,
                    private_account_id TEXT NOT NULL,
                    username TEXT NOT NULL,
                    FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
                )
                """
            )
            conn.execute(
                """
                CREATE TABLE IF NOT EXISTS sessions (
                    token TEXT PRIMARY KEY,
                    session_id TEXT UNIQUE,
                    user_id INTEGER NOT NULL,
                    created_at INTEGER NOT NULL,
                    expires_at INTEGER NOT NULL,
                    FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
                )
                """
            )
            scols = [r["name"] for r in conn.execute("PRAGMA table_info(sessions)").fetchall()]
            if "session_id" not in scols:
                conn.execute("ALTER TABLE sessions ADD COLUMN session_id TEXT")
            missing_ses = db_fetchall(conn, "SELECT token FROM sessions WHERE session_id IS NULL OR session_id = ''")
            for row in missing_ses:
                db_execute(conn, "UPDATE sessions SET session_id = ? WHERE token = ?", (generate_session_id(), row["token"]))
            conn.execute(
                """
                CREATE TABLE IF NOT EXISTS posts (
                    id INTEGER PRIMARY KEY AUTOINCREMENT,
                    author TEXT NOT NULL,
                    title TEXT NOT NULL,
                    category TEXT NOT NULL DEFAULT 'Publication',
                    description TEXT NOT NULL DEFAULT '',
                    attachments_json TEXT NOT NULL DEFAULT '[]',
                    font TEXT NOT NULL DEFAULT 'default',
                    card_style TEXT NOT NULL DEFAULT 'classic',
                    card_color TEXT NOT NULL DEFAULT '',
                    created_at INTEGER NOT NULL
                )
                """
            )
            post_cols = {row["name"] for row in db_fetchall(conn, "PRAGMA table_info(posts)")}
            if "font" not in post_cols:
                conn.execute("ALTER TABLE posts ADD COLUMN font TEXT NOT NULL DEFAULT 'default'")
            if "card_style" not in post_cols:
                conn.execute("ALTER TABLE posts ADD COLUMN card_style TEXT NOT NULL DEFAULT 'classic'")
            if "card_color" not in post_cols:
                conn.execute("ALTER TABLE posts ADD COLUMN card_color TEXT NOT NULL DEFAULT ''")
            conn.execute(
                """
                CREATE TABLE IF NOT EXISTS notifications (
                    id INTEGER PRIMARY KEY AUTOINCREMENT,
                    author TEXT NOT NULL,
                    title TEXT NOT NULL,
                    message TEXT NOT NULL,
                    link TEXT NOT NULL DEFAULT '',
                    created_at INTEGER NOT NULL,
                    updated_at INTEGER NOT NULL
                )
                """
            )
            conn.execute(
                """
                CREATE TABLE IF NOT EXISTS private_feedback (
                    id INTEGER PRIMARY KEY AUTOINCREMENT,
                    sender TEXT NOT NULL DEFAULT 'Anonyme',
                    message TEXT NOT NULL,
                    created_at INTEGER NOT NULL
                )
                """
            )
            conn.execute(
                """
                CREATE TABLE IF NOT EXISTS gallery_photos (
                    id INTEGER PRIMARY KEY AUTOINCREMENT,
                    author TEXT NOT NULL,
                    title TEXT NOT NULL,
                    shader TEXT NOT NULL DEFAULT '',
                    image_data TEXT NOT NULL,
                    created_at INTEGER NOT NULL
                )
                """
            )
            conn.execute(
                """
                CREATE TABLE IF NOT EXISTS pages_config (
                    page_key TEXT PRIMARY KEY,
                    is_public INTEGER NOT NULL DEFAULT 1,
                    title TEXT NOT NULL DEFAULT '',
                    subtitle TEXT NOT NULL DEFAULT '',
                    blocks_json TEXT NOT NULL DEFAULT '[]',
                    updated_at INTEGER NOT NULL DEFAULT 0
                )
                """
            )
            conn.execute(
                """
                CREATE TABLE IF NOT EXISTS custom_credits (
                    id INTEGER PRIMARY KEY AUTOINCREMENT,
                    label TEXT NOT NULL,
                    value TEXT NOT NULL,
                    link TEXT NOT NULL DEFAULT '',
                    created_at INTEGER NOT NULL
                )
                """
            )
        ensure_admin_identity(conn)
        sync_pseudos_file(conn)


def _peppered(password: str) -> bytes:
    return hmac.new(
        PASSWORD_PEPPER.encode("utf-8"), password.encode("utf-8"), hashlib.sha256
    ).digest()


def hash_password(password: str) -> str:
    """Hachage renforcé scrypt (memory-hard) + sel 16 octets + poivre serveur."""
    if len(password) > MAX_PASSWORD_LEN:
        raise HTTPException(
            status_code=400,
            detail=f"Le mot de passe ne doit pas dépasser {MAX_PASSWORD_LEN} caractères.",
        )
    salt = secrets.token_bytes(16)
    dk = hashlib.scrypt(_peppered(password), salt=salt, n=2**14, r=8, p=1, dklen=32)
    return f"scrypt$16384$8$1${salt.hex()}${dk.hex()}"


def verify_password(password: str, stored: str) -> tuple[bool, bool]:
    """Retourne (valide, doit_migrer_vers_scrypt)."""
    if not password or len(password) > MAX_PASSWORD_LEN:
        return False, False
    try:
        parts = stored.split("$")
        if parts[0] == "scrypt" and len(parts) == 6:
            _, n_s, r_s, p_s, salt_hex, digest_hex = parts
            n_val, r_val, p_val = int(n_s), int(r_s), int(p_s)
            if not (1024 <= n_val <= 65536 and 1 <= r_val <= 16 and 1 <= p_val <= 4):
                return False, False
            dk = hashlib.scrypt(
                _peppered(password),
                salt=bytes.fromhex(salt_hex),
                n=n_val,
                r=r_val,
                p=p_val,
                dklen=32,
            )
            return hmac.compare_digest(dk.hex(), digest_hex), False
        if parts[0] == "pbkdf2_sha256" and len(parts) == 4:
            _, iterations_s, salt_hex, digest_hex = parts
            iterations = int(iterations_s)
            if not (10_000 <= iterations <= 600_000):
                return False, False
            dk = hashlib.pbkdf2_hmac(
                "sha256", password.encode("utf-8"), bytes.fromhex(salt_hex), iterations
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
    if len(password) > MAX_PASSWORD_LEN:
        raise HTTPException(
            status_code=400,
            detail=f"Le mot de passe ne doit pas dépasser {MAX_PASSWORD_LEN} caractères.",
        )
    if not any(c.islower() for c in password) or not any(c.isupper() for c in password) or not any(c.isdigit() for c in password):
        raise HTTPException(
            status_code=400,
            detail="Le mot de passe doit contenir au moins 1 majuscule, 1 minuscule et 1 chiffre.",
        )


def get_client_ip(request: Request) -> str:
    forwarded = request.headers.get("x-forwarded-for", "").strip()
    if forwarded:
        first_ip = forwarded.split(",")[0].strip()
        if first_ip:
            return first_ip[:64]
    if request.client and request.client.host:
        return str(request.client.host)[:64]
    return "unknown"


def _prune_rate_limits(now: float) -> None:
    expired_keys = [
        k for k, ts_list in FAILED_LOGINS.items()
        if not ts_list or (now - ts_list[-1]) >= LOCKOUT_WINDOW_SEC
    ]
    for k in expired_keys:
        FAILED_LOGINS.pop(k, None)
    if len(FAILED_LOGINS) >= MAX_RATE_LIMIT_KEYS:
        excess = len(FAILED_LOGINS) - MAX_RATE_LIMIT_KEYS + 1
        for k in list(FAILED_LOGINS.keys())[:excess]:
            FAILED_LOGINS.pop(k, None)


def check_rate_limit(key: str, max_attempts: int = MAX_FAILED_ATTEMPTS) -> None:
    now = time.time()
    attempts = [t for t in FAILED_LOGINS.get(key, []) if now - t < LOCKOUT_WINDOW_SEC]
    if attempts:
        FAILED_LOGINS[key] = attempts
    else:
        FAILED_LOGINS.pop(key, None)
    if len(attempts) >= max_attempts:
        raise HTTPException(
            status_code=429,
            detail="Trop de tentatives. Réessaie dans 3 minutes.",
        )


def record_failed_login(key: str) -> None:
    now = time.time()
    if len(FAILED_LOGINS) >= MAX_RATE_LIMIT_KEYS:
        _prune_rate_limits(now)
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
    if len(avatar) > MAX_AVATAR_LEN:
        raise HTTPException(status_code=400, detail="Image trop lourde (300 Ko max).")
    if not SAFE_IMAGE_DATA_RE.match(avatar):
        raise HTTPException(status_code=400, detail="Format d'image invalide (PNG, JPEG, WebP ou GIF uniquement).")
    return avatar


def validate_attachment_data(kind: str, data: str) -> str:
    if not data:
        return ""
    if kind == "link":
        return ""
    if kind == "image":
        if not SAFE_IMAGE_DATA_RE.match(data):
            raise HTTPException(status_code=400, detail="Format d'image non autorisé (PNG, JPEG, WebP ou GIF).")
        return data
    if kind == "video":
        if not SAFE_VIDEO_DATA_RE.match(data):
            raise HTTPException(status_code=400, detail="Format vidéo non autorisé (MP4, WebM ou OGG).")
        return data
    match = GENERIC_DATA_URI_RE.match(data)
    if not match:
        raise HTTPException(status_code=400, detail="Format de pièce jointe invalide.")
    mime = match.group(1).lower()
    if mime in FORBIDDEN_FILE_MIMES:
        raise HTTPException(status_code=400, detail="Type de fichier non autorisé pour des raisons de sécurité.")
    return data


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
    if len(CHALLENGES) >= MAX_CHALLENGES:
        excess = len(CHALLENGES) - MAX_CHALLENGES + 1
        for cid in list(CHALLENGES.keys())[:excess]:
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


def create_session(conn: Any, user_id: int) -> tuple[str, str]:
    token = secrets.token_urlsafe(32)
    session_id = generate_session_id()
    now = int(time.time())
    expires = now + 60 * 60 * 24 * 30  # 30 jours
    db_execute(conn, "DELETE FROM sessions WHERE expires_at <= ?", (now,))
    db_execute(
        conn,
        "INSERT INTO sessions (token, session_id, user_id, created_at, expires_at) VALUES (?, ?, ?, ?, ?)",
        (token, session_id, user_id, now, expires),
    )
    return token, session_id


def user_payload(row: dict, session_id: Optional[str] = None, verified_admin: Optional[bool] = None) -> dict:
    """Construit la réponse publique utilisateur (n'expose JAMAIS private_account_id)."""
    if verified_admin is None:
        with get_db() as conn:
            verified_admin = is_verified_admin(conn, row)
    return {
        "id": row["id"],
        "account_id": row.get("account_id") or "",
        "session_id": session_id or row.get("current_session_id") or "",
        "username": row["username"],
        "avatar": row["avatar"] or "preset:letter",
        "status": row.get("status") or "online",
        "is_admin": bool(verified_admin),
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
            SELECT u.*, s.session_id AS current_session_id FROM users u
            JOIN sessions s ON s.user_id = u.id
            WHERE s.token = ? AND s.expires_at > ?
            """,
            (token, now),
        )
    if not row:
        raise HTTPException(status_code=401, detail="Session expirée ou invalide.")
    return row


class RegisterBody(BaseModel):
    username: str = Field(..., max_length=32)
    password: str = Field(..., max_length=MAX_PASSWORD_LEN)
    avatar: Optional[str] = Field(default="preset:letter", max_length=MAX_AVATAR_LEN)
    challenge_id: str = Field(..., max_length=64)
    challenge_answer: str = Field(..., max_length=16)


class LoginBody(BaseModel):
    username: str = Field(..., max_length=32)
    password: str = Field(..., max_length=MAX_PASSWORD_LEN)
    challenge_id: str = Field(..., max_length=64)
    challenge_answer: str = Field(..., max_length=16)


class ProfileUpdateBody(BaseModel):
    username: Optional[str] = Field(default=None, max_length=32)
    avatar: Optional[str] = Field(default=None, max_length=MAX_AVATAR_LEN)
    status: Optional[str] = Field(default=None, max_length=16)
    current_password: Optional[str] = Field(default=None, max_length=MAX_PASSWORD_LEN)
    new_password: Optional[str] = Field(default=None, max_length=MAX_PASSWORD_LEN)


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


ALLOWED_POST_FONTS = {"default", "pixel", "arcade", "mono", "serif", "hand", "bold"}
ALLOWED_POST_STYLES = {"classic", "pixel16", "minecraft", "dark", "neon", "parchment", "custom"}
HEX_COLOR_RE = re.compile(r"^#[0-9a-fA-F]{6}$")


class CreatePostBody(BaseModel):
    title: str
    category: Optional[str] = "Publication"
    description: Optional[str] = ""
    attachments: list[PostAttachment] = []
    font: Optional[str] = "default"
    card_style: Optional[str] = "classic"
    card_color: Optional[str] = ""


class NotificationBody(BaseModel):
    title: str
    message: str
    link: Optional[str] = ""


class PrivateFeedbackBody(BaseModel):
    sender: Optional[str] = "Anonyme"
    message: str


class GalleryPhotoBody(BaseModel):
    title: str
    shader: Optional[str] = ""
    image_data: str


ALLOWED_PAGE_KEYS = {"index", "projet1", "projet2", "projet3"}


class PageConfigBody(BaseModel):
    is_public: Optional[bool] = None
    title: Optional[str] = None
    subtitle: Optional[str] = None
    blocks: Optional[list[dict[str, Any]]] = None


class CreditBody(BaseModel):
    label: str
    value: str
    link: Optional[str] = ""


def require_admin_user(user: dict = Depends(get_current_user)) -> dict:
    with get_db() as conn:
        allowed = is_verified_admin(conn, user)
    if not allowed:
        raise HTTPException(
            status_code=403,
            detail="Accès refusé : identité administrateur (ID public, ID privé et pseudo) non vérifiée.",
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
        "font": row.get("font") or "default",
        "card_style": row.get("card_style") or "classic",
        "card_color": row.get("card_color") or "",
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
    allow_methods=["GET", "POST", "PUT", "PATCH", "DELETE", "OPTIONS"],
    allow_headers=["*"],
)


@app.middleware("http")
async def add_security_headers(request: Request, call_next):
    response = await call_next(request)
    response.headers["X-Content-Type-Options"] = "nosniff"
    response.headers["X-Frame-Options"] = "DENY"
    response.headers["Referrer-Policy"] = "strict-origin-when-cross-origin"
    response.headers["Permissions-Policy"] = "camera=(), microphone=(), geolocation=()"
    return response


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
def get_challenge(request: Request) -> dict[str, str]:
    ip = get_client_ip(request)
    challenge_key = f"challenge_ip:{ip}"
    check_rate_limit(challenge_key, max_attempts=MAX_CHALLENGE_REQUESTS)
    record_failed_login(challenge_key)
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
def register(body: RegisterBody, request: Request) -> dict:
    ip = get_client_ip(request)
    reg_key = f"register_ip:{ip}"
    check_rate_limit(reg_key, max_attempts=MAX_FAILED_ATTEMPTS)
    record_failed_login(reg_key)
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
        account_id = generate_account_id()
        private_account_id = generate_private_account_id()
        if USE_PG:
            inserted = db_fetchone(
                conn,
                "INSERT INTO users (account_id, private_account_id, username, password_hash, avatar, status, visit_count, created_at) VALUES (?, ?, ?, ?, ?, 'online', 1, ?) RETURNING id",
                (account_id, private_account_id, username, pw_hash, avatar, now),
            )
            user_id = inserted["id"]
        else:
            cur = db_execute(
                conn,
                "INSERT INTO users (account_id, private_account_id, username, password_hash, avatar, status, visit_count, created_at) VALUES (?, ?, ?, ?, ?, 'online', 1, ?)",
                (account_id, private_account_id, username, pw_hash, avatar, now),
            )
            user_id = cur.lastrowid
        ensure_admin_identity(conn)
        token, session_id = create_session(conn, user_id)
        sync_pseudos_file(conn)
        user = db_fetchone(conn, "SELECT * FROM users WHERE id = ?", (user_id,))
        verified_admin = is_verified_admin(conn, user)

    return {"token": token, "session_id": session_id, "user": user_payload(user, session_id, verified_admin)}


@app.post("/api/auth/login")
def login(body: LoginBody, request: Request) -> dict:
    verify_challenge(body.challenge_id, body.challenge_answer)
    username = body.username.strip()
    if len(body.password) > MAX_PASSWORD_LEN:
        raise HTTPException(status_code=401, detail="Pseudo ou mot de passe incorrect.")
    ip = get_client_ip(request)
    rate_key = f"login:{ip}:{username.lower()}"
    ip_rate_key = f"login_ip:{ip}"
    check_rate_limit(rate_key, max_attempts=MAX_FAILED_ATTEMPTS)
    check_rate_limit(ip_rate_key, max_attempts=MAX_IP_ATTEMPTS)

    with get_db() as conn:
        user = db_fetchone(
            conn, "SELECT * FROM users WHERE LOWER(username) = LOWER(?)", (username,)
        )
        ok, should_upgrade = (
            verify_password(body.password, user["password_hash"]) if user else (False, False)
        )
        if not user or not ok:
            record_failed_login(rate_key)
            record_failed_login(ip_rate_key)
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
        token, session_id = create_session(conn, user["id"])
        user = db_fetchone(conn, "SELECT * FROM users WHERE id = ?", (user["id"],))

    return {"token": token, "session_id": session_id, "user": user_payload(user, session_id)}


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
    return {"user": user_payload(updated, user.get("current_session_id"))}



@app.patch("/api/auth/status")
def update_status(body: StatusBody, user: dict = Depends(get_current_user)) -> dict:
    new_status = validate_status(body.status)
    with get_db() as conn:
        db_execute(conn, "UPDATE users SET status = ? WHERE id = ?", (new_status, user["id"]))
        updated = db_fetchone(conn, "SELECT * FROM users WHERE id = ?", (user["id"],))
    return {"user": user_payload(updated, user.get("current_session_id"))}



@app.patch("/api/auth/profile")
def update_profile(
    body: ProfileUpdateBody, request: Request, user: dict = Depends(get_current_user)
) -> dict:
    new_username = user["username"]
    new_avatar = user["avatar"] or "preset:letter"
    new_status = user.get("status") or "online"
    new_hash = user["password_hash"]
    username_changed = False
    password_changed = False

    if body.username is not None and body.username.strip() != user["username"]:
        candidate = validate_username(body.username)
        if candidate.lower() == ADMIN_USERNAME and not bool(user.get("is_admin")):
            raise HTTPException(status_code=403, detail="Ce pseudo est réservé.")
        new_username = candidate
        username_changed = True

    if body.avatar is not None:
        new_avatar = validate_avatar(body.avatar)

    if body.status is not None:
        new_status = validate_status(body.status)

    if body.new_password:
        ip = get_client_ip(request)
        pw_key = f"pwchange:{user['id']}"
        pw_ip_key = f"pwchange_ip:{ip}"
        check_rate_limit(pw_key, max_attempts=MAX_FAILED_ATTEMPTS)
        check_rate_limit(pw_ip_key, max_attempts=MAX_IP_ATTEMPTS)
        validate_password_strength(body.new_password)
        ok, _ = verify_password(body.current_password or "", user["password_hash"])
        if not body.current_password or not ok:
            record_failed_login(pw_key)
            record_failed_login(pw_ip_key)
            raise HTTPException(status_code=400, detail="Mot de passe actuel incorrect.")
        FAILED_LOGINS.pop(pw_key, None)
        new_hash = hash_password(body.new_password)
        password_changed = True

    new_token: Optional[str] = None
    active_session_id: Optional[str] = user.get("current_session_id")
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
        if password_changed:
            db_execute(conn, "DELETE FROM sessions WHERE user_id = ?", (user["id"],))
            new_token, active_session_id = create_session(conn, user["id"])
        if username_changed:
            sync_pseudos_file(conn)
        updated = db_fetchone(conn, "SELECT * FROM users WHERE id = ?", (user["id"],))

    result: dict[str, Any] = {"user": user_payload(updated, active_session_id)}
    if new_token:
        result["token"] = new_token
        result["session_id"] = active_session_id
    return result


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

    cleaned: list[dict] = []
    for att in body.attachments:
        kind = att.kind if att.kind in {"image", "video", "file", "folder", "link"} else "file"
        name = (att.name or "fichier").strip()[:180]
        data = validate_attachment_data(kind, att.data or "")
        url = (att.url or "").strip()[:500]
        if url and not (url.startswith("http://") or url.startswith("https://")):
            raise HTTPException(status_code=400, detail="Les liens doivent commencer par http:// ou https://.")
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

    font = (body.font or "default").strip()
    if font not in ALLOWED_POST_FONTS:
        font = "default"
    card_style = (body.card_style or "classic").strip()
    if card_style not in ALLOWED_POST_STYLES:
        card_style = "classic"
    raw_color = (body.card_color or "").strip()
    card_color = raw_color if HEX_COLOR_RE.match(raw_color) else ""

    now = int(time.time())
    attachments_json = json.dumps(cleaned, ensure_ascii=False)

    with get_db() as conn:
        if USE_PG:
            inserted = db_fetchone(
                conn,
                "INSERT INTO posts (author, title, category, description, attachments_json, font, card_style, card_color, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?) RETURNING id",
                (user["username"], title, category, description, attachments_json, font, card_style, card_color, now),
            )
            post_id = inserted["id"]
        else:
            cur = db_execute(
                conn,
                "INSERT INTO posts (author, title, category, description, attachments_json, font, card_style, card_color, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)",
                (user["username"], title, category, description, attachments_json, font, card_style, card_color, now),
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


def serialize_notification(row: dict) -> dict:
    return {
        "id": row["id"],
        "author": row["author"],
        "title": row["title"],
        "message": row["message"],
        "link": row.get("link") or "",
        "created_at": row["created_at"],
        "updated_at": row["updated_at"],
    }


def _validate_notification(body: NotificationBody) -> tuple[str, str, str]:
    title = (body.title or "").strip()
    message = (body.message or "").strip()
    link = (body.link or "").strip()[:500]
    if not title or len(title) > 120:
        raise HTTPException(status_code=400, detail="Le titre doit contenir entre 1 et 120 caractères.")
    if not message or len(message) > 600:
        raise HTTPException(status_code=400, detail="Le message doit contenir entre 1 et 600 caractères.")
    if link and not (link.startswith("http://") or link.startswith("https://") or link.startswith("/") or link.endswith(".html")):
        raise HTTPException(status_code=400, detail="Lien invalide.")
    return title, message, link


@app.get("/api/notifications")
def list_notifications() -> dict:
    with get_db() as conn:
        rows = db_fetchall(conn, "SELECT * FROM notifications ORDER BY updated_at DESC, id DESC LIMIT 30")
    return {"notifications": [serialize_notification(r) for r in rows]}


@app.post("/api/notifications")
def create_notification(body: NotificationBody, user: dict = Depends(require_admin_user)) -> dict:
    title, message, link = _validate_notification(body)
    now = int(time.time())
    with get_db() as conn:
        if USE_PG:
            inserted = db_fetchone(
                conn,
                "INSERT INTO notifications (author, title, message, link, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?) RETURNING id",
                (user["username"], title, message, link, now, now),
            )
            notif_id = inserted["id"]
        else:
            cur = db_execute(
                conn,
                "INSERT INTO notifications (author, title, message, link, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?)",
                (user["username"], title, message, link, now, now),
            )
            notif_id = cur.lastrowid
        row = db_fetchone(conn, "SELECT * FROM notifications WHERE id = ?", (notif_id,))
    return {"notification": serialize_notification(row)}


@app.put("/api/notifications/{notif_id}")
def update_notification(notif_id: int, body: NotificationBody, _user: dict = Depends(require_admin_user)) -> dict:
    title, message, link = _validate_notification(body)
    now = int(time.time())
    with get_db() as conn:
        existing = db_fetchone(conn, "SELECT id FROM notifications WHERE id = ?", (notif_id,))
        if not existing:
            raise HTTPException(status_code=404, detail="Notification introuvable.")
        db_execute(
            conn,
            "UPDATE notifications SET title = ?, message = ?, link = ?, updated_at = ? WHERE id = ?",
            (title, message, link, now, notif_id),
        )
        row = db_fetchone(conn, "SELECT * FROM notifications WHERE id = ?", (notif_id,))
    return {"notification": serialize_notification(row)}


@app.delete("/api/notifications/{notif_id}")
def delete_notification(notif_id: int, _user: dict = Depends(require_admin_user)) -> dict[str, bool]:
    with get_db() as conn:
        existing = db_fetchone(conn, "SELECT id FROM notifications WHERE id = ?", (notif_id,))
        if not existing:
            raise HTTPException(status_code=404, detail="Notification introuvable.")
        db_execute(conn, "DELETE FROM notifications WHERE id = ?", (notif_id,))
    return {"ok": True}


FEEDBACK_RATE: dict[str, list[float]] = {}


@app.post("/api/feedback")
def create_private_feedback(body: PrivateFeedbackBody, request: Request) -> dict:
    ip = (request.headers.get("x-forwarded-for") or (request.client.host if request.client else "unknown")).split(",")[0].strip()
    now_f = time.time()
    recent = [t for t in FEEDBACK_RATE.get(ip, []) if now_f - t < 600]
    if len(recent) >= 5:
        raise HTTPException(status_code=429, detail="Trop de messages envoyés. Réessaie dans quelques minutes.")
    recent.append(now_f)
    FEEDBACK_RATE[ip] = recent

    sender = (body.sender or "Anonyme").strip()[:60] or "Anonyme"
    message = (body.message or "").strip()
    if not message or len(message) > 2000:
        raise HTTPException(status_code=400, detail="Le message doit contenir entre 1 et 2000 caractères.")
    now = int(time.time())
    with get_db() as conn:
        if USE_PG:
            inserted = db_fetchone(
                conn,
                "INSERT INTO private_feedback (sender, message, created_at) VALUES (?, ?, ?) RETURNING id",
                (sender, message, now),
            )
            fb_id = inserted["id"]
        else:
            cur = db_execute(
                conn,
                "INSERT INTO private_feedback (sender, message, created_at) VALUES (?, ?, ?)",
                (sender, message, now),
            )
            fb_id = cur.lastrowid
    return {"ok": True, "id": fb_id}


@app.get("/api/feedback")
def list_private_feedback(_user: dict = Depends(require_admin_user)) -> dict:
    with get_db() as conn:
        rows = db_fetchall(conn, "SELECT * FROM private_feedback ORDER BY created_at DESC, id DESC LIMIT 100")
    return {
        "messages": [
            {
                "id": r["id"],
                "sender": r["sender"],
                "message": r["message"],
                "created_at": r["created_at"],
            }
            for r in rows
        ]
    }


@app.delete("/api/feedback/{fb_id}")
def delete_private_feedback(fb_id: int, _user: dict = Depends(require_admin_user)) -> dict[str, bool]:
    with get_db() as conn:
        existing = db_fetchone(conn, "SELECT id FROM private_feedback WHERE id = ?", (fb_id,))
        if not existing:
            raise HTTPException(status_code=404, detail="Message introuvable.")
        db_execute(conn, "DELETE FROM private_feedback WHERE id = ?", (fb_id,))
    return {"ok": True}


def serialize_gallery_photo(row: dict) -> dict:
    return {
        "id": row["id"],
        "author": row["author"],
        "title": row["title"],
        "shader": row.get("shader") or "",
        "image_data": row["image_data"],
        "created_at": row["created_at"],
    }


@app.get("/api/gallery")
def list_gallery_photos() -> dict:
    with get_db() as conn:
        rows = db_fetchall(conn, "SELECT * FROM gallery_photos ORDER BY created_at DESC, id DESC LIMIT 120")
    return {"photos": [serialize_gallery_photo(r) for r in rows]}


@app.post("/api/gallery")
def create_gallery_photo(body: GalleryPhotoBody, user: dict = Depends(require_admin_user)) -> dict:
    title = (body.title or "").strip()
    if not title or len(title) > 160:
        raise HTTPException(status_code=400, detail="La légende doit contenir entre 1 et 160 caractères.")
    shader = (body.shader or "").strip()[:80]
    image_data = validate_attachment_data("image", body.image_data or "")
    if not image_data:
        raise HTTPException(status_code=400, detail="Image invalide ou manquante.")
    now = int(time.time())
    with get_db() as conn:
        if USE_PG:
            inserted = db_fetchone(
                conn,
                "INSERT INTO gallery_photos (author, title, shader, image_data, created_at) VALUES (?, ?, ?, ?, ?) RETURNING id",
                (user["username"], title, shader, image_data, now),
            )
            photo_id = inserted["id"]
        else:
            cur = db_execute(
                conn,
                "INSERT INTO gallery_photos (author, title, shader, image_data, created_at) VALUES (?, ?, ?, ?, ?)",
                (user["username"], title, shader, image_data, now),
            )
            photo_id = cur.lastrowid
        row = db_fetchone(conn, "SELECT * FROM gallery_photos WHERE id = ?", (photo_id,))
    return {"photo": serialize_gallery_photo(row)}


@app.delete("/api/gallery/{photo_id}")
def delete_gallery_photo(photo_id: int, _user: dict = Depends(require_admin_user)) -> dict[str, bool]:
    with get_db() as conn:
        existing = db_fetchone(conn, "SELECT id FROM gallery_photos WHERE id = ?", (photo_id,))
        if not existing:
            raise HTTPException(status_code=404, detail="Photographie introuvable.")
        db_execute(conn, "DELETE FROM gallery_photos WHERE id = ?", (photo_id,))
    return {"ok": True}


def _default_page_config(page_key: str) -> dict[str, Any]:
    return {
        "page_key": page_key,
        "is_public": page_key != "projet3",
        "title": "",
        "subtitle": "",
        "blocks": [],
        "updated_at": 0,
    }


def _optional_admin(authorization: Optional[str]) -> bool:
    if not authorization:
        return False
    parts = authorization.strip().split(" ", 1)
    if len(parts) != 2 or parts[0].lower() != "bearer":
        return False
    token = parts[1].strip()
    if not token:
        return False
    with get_db() as conn:
        row = db_fetchone(
            conn,
            "SELECT u.* FROM sessions s JOIN users u ON u.id = s.user_id WHERE s.token = ?",
            (token,),
        )
        if not row:
            return False
        return is_verified_admin(conn, row)


@app.get("/api/pages/{page_key}")
def get_page_config(page_key: str, authorization: Optional[str] = Header(default=None)) -> dict[str, Any]:
    if page_key not in ALLOWED_PAGE_KEYS:
        raise HTTPException(status_code=404, detail="Page inconnue.")
    admin = _optional_admin(authorization)
    with get_db() as conn:
        row = db_fetchone(conn, "SELECT * FROM pages_config WHERE page_key = ?", (page_key,))
    if not row:
        cfg = _default_page_config(page_key)
    else:
        try:
            blocks = json.loads(row.get("blocks_json") or "[]")
            if not isinstance(blocks, list):
                blocks = []
        except Exception:
            blocks = []
        cfg = {
            "page_key": page_key,
            "is_public": bool(row.get("is_public", 1)),
            "title": row.get("title") or "",
            "subtitle": row.get("subtitle") or "",
            "blocks": blocks,
            "updated_at": int(row.get("updated_at") or 0),
        }
    if not cfg["is_public"] and not admin:
        return {
            "page_key": page_key,
            "is_public": False,
            "locked": True,
            "title": "",
            "subtitle": "",
            "blocks": [],
            "updated_at": cfg["updated_at"],
        }
    cfg["locked"] = False
    return cfg


@app.put("/api/pages/{page_key}")
def update_page_config(page_key: str, body: PageConfigBody, _user: dict = Depends(require_admin_user)) -> dict[str, Any]:
    if page_key not in ALLOWED_PAGE_KEYS:
        raise HTTPException(status_code=404, detail="Page inconnue.")
    now = int(time.time())
    with get_db() as conn:
        row = db_fetchone(conn, "SELECT * FROM pages_config WHERE page_key = ?", (page_key,))
        base = _default_page_config(page_key)
        if row:
            base["is_public"] = bool(row.get("is_public", 1))
            base["title"] = row.get("title") or ""
            base["subtitle"] = row.get("subtitle") or ""
            try:
                parsed = json.loads(row.get("blocks_json") or "[]")
                if isinstance(parsed, list):
                    base["blocks"] = parsed
            except Exception:
                pass

        is_public = base["is_public"] if body.is_public is None else bool(body.is_public)
        title = base["title"] if body.title is None else body.title.strip()[:160]
        subtitle = base["subtitle"] if body.subtitle is None else body.subtitle.strip()[:400]
        if body.blocks is None:
            blocks = base["blocks"]
        else:
            blocks = []
            for raw in body.blocks[:80]:
                if not isinstance(raw, dict):
                    continue
                b_url = str(raw.get("url") or "").strip()[:500]
                if b_url and not (b_url.startswith("http://") or b_url.startswith("https://")):
                    b_url = ""
                b_img = str(raw.get("image") or "").strip()
                if b_img and not b_img.startswith("data:image/"):
                    b_img = ""
                blocks.append({
                    "id": str(raw.get("id") or "")[:40],
                    "type": raw.get("type") if raw.get("type") in {"text", "card", "image", "button", "divider"} else "text",
                    "title": str(raw.get("title") or "")[:160],
                    "text": str(raw.get("text") or "")[:3000],
                    "url": b_url,
                    "image": b_img[:900_000],
                    "width": raw.get("width") if raw.get("width") in {"sm", "md", "lg", "full"} else "full",
                    "height": max(0, min(600, int(raw.get("height") or 0))),
                    "size": raw.get("size") if raw.get("size") in {"sm", "md", "lg", "xl"} else "md",
                    "align": raw.get("align") if raw.get("align") in {"left", "center", "right"} else "left",
                    "style": raw.get("style") if raw.get("style") in {"classic", "pixel16", "minecraft", "neon", "glass", "parchment"} else "classic",
                    "font": raw.get("font") if raw.get("font") in ALLOWED_POST_FONTS else "default",
                    "anim": raw.get("anim") if raw.get("anim") in {"none", "float", "bounce", "pulse", "fade", "slide", "glow"} else "none",
                    "bg": str(raw.get("bg") or "") if HEX_COLOR_RE.match(str(raw.get("bg") or "")) else "#ffffff",
                    "fg": str(raw.get("fg") or "") if HEX_COLOR_RE.match(str(raw.get("fg") or "")) else "#15241e",
                })
        blocks_json = json.dumps(blocks, ensure_ascii=False)
        if len(blocks_json) > 6_000_000:
            raise HTTPException(status_code=400, detail="La page dépasse la taille maximale autorisée (6 Mo).")

        if row:
            db_execute(
                conn,
                "UPDATE pages_config SET is_public = ?, title = ?, subtitle = ?, blocks_json = ?, updated_at = ? WHERE page_key = ?",
                (1 if is_public else 0, title, subtitle, blocks_json, now, page_key),
            )
        else:
            db_execute(
                conn,
                "INSERT INTO pages_config (page_key, is_public, title, subtitle, blocks_json, updated_at) VALUES (?, ?, ?, ?, ?, ?)",
                (page_key, 1 if is_public else 0, title, subtitle, blocks_json, now),
            )

    return {
        "page_key": page_key,
        "is_public": is_public,
        "locked": False,
        "title": title,
        "subtitle": subtitle,
        "blocks": blocks,
        "updated_at": now,
    }


@app.get("/api/credits")
def list_custom_credits() -> dict:
    with get_db() as conn:
        rows = db_fetchall(conn, "SELECT * FROM custom_credits ORDER BY id ASC LIMIT 60")
    return {
        "credits": [
            {
                "id": r["id"],
                "label": r["label"],
                "value": r["value"],
                "link": r.get("link") or "",
                "created_at": r["created_at"],
            }
            for r in rows
        ]
    }


@app.post("/api/credits")
def create_custom_credit(body: CreditBody, _user: dict = Depends(require_admin_user)) -> dict:
    label = (body.label or "").strip()
    value = (body.value or "").strip()
    link = (body.link or "").strip()[:500]
    if not label or len(label) > 80:
        raise HTTPException(status_code=400, detail="Le rôle/titre doit contenir entre 1 et 80 caractères.")
    if not value or len(value) > 100:
        raise HTTPException(status_code=400, detail="Le nom/valeur doit contenir entre 1 et 100 caractères.")
    if link and not (link.startswith("http://") or link.startswith("https://")):
        raise HTTPException(status_code=400, detail="Le lien doit commencer par http:// ou https://.")
    now = int(time.time())
    with get_db() as conn:
        if USE_PG:
            inserted = db_fetchone(
                conn,
                "INSERT INTO custom_credits (label, value, link, created_at) VALUES (?, ?, ?, ?) RETURNING id",
                (label, value, link, now),
            )
            cid = inserted["id"]
        else:
            cur = db_execute(
                conn,
                "INSERT INTO custom_credits (label, value, link, created_at) VALUES (?, ?, ?, ?)",
                (label, value, link, now),
            )
            cid = cur.lastrowid
    return {"credit": {"id": cid, "label": label, "value": value, "link": link, "created_at": now}}


@app.delete("/api/credits/{credit_id}")
def delete_custom_credit(credit_id: int, _user: dict = Depends(require_admin_user)) -> dict[str, bool]:
    with get_db() as conn:
        existing = db_fetchone(conn, "SELECT id FROM custom_credits WHERE id = ?", (credit_id,))
        if not existing:
            raise HTTPException(status_code=404, detail="Crédit introuvable.")
        db_execute(conn, "DELETE FROM custom_credits WHERE id = ?", (credit_id,))
    return {"ok": True}
