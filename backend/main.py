import os
import sqlite3
from contextlib import asynccontextmanager
from pathlib import Path

from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware

DB_PATH = Path(os.environ.get("VISITS_DB_PATH", Path(__file__).parent / "visits.db"))


def get_connection() -> sqlite3.Connection:
    DB_PATH.parent.mkdir(parents=True, exist_ok=True)
    conn = sqlite3.connect(DB_PATH)
    conn.row_factory = sqlite3.Row
    return conn


def init_db() -> None:
    with get_connection() as conn:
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
        conn.commit()


@asynccontextmanager
async def lifespan(_app: FastAPI):
    init_db()
    yield


app = FastAPI(title="Site Visits API", lifespan=lifespan)

app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_methods=["GET", "POST"],
    allow_headers=["*"],
)


@app.get("/health")
def health() -> dict[str, str]:
    return {"status": "ok"}


@app.post("/api/visits")
def record_visit() -> dict[str, int]:
    """Increment the global visit counter by 1 and return the new total."""
    with get_connection() as conn:
        conn.execute(
            "UPDATE site_stats SET total_visits = total_visits + 1 WHERE id = 1"
        )
        conn.commit()
        row = conn.execute(
            "SELECT total_visits FROM site_stats WHERE id = 1"
        ).fetchone()
    return {"total_visits": row["total_visits"]}


@app.get("/api/visits")
def get_visits() -> dict[str, int]:
    """Return the current global visit count without incrementing."""
    with get_connection() as conn:
        row = conn.execute(
            "SELECT total_visits FROM site_stats WHERE id = 1"
        ).fetchone()
    return {"total_visits": row["total_visits"]}
