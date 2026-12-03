import os
import re
from pathlib import Path

from dotenv import load_dotenv

ROOT = Path(__file__).resolve().parent.parent


def load_config(overrides=None):
    load_dotenv(ROOT / ".env")
    environment = os.getenv("APP_ENV", "development")
    settings = {
        "APP_ENV": environment,
        "AI_PROVIDER": os.getenv("AI_PROVIDER", "gemini" if environment == "production" else "local"),
        "SQLITE_DATABASE": os.getenv("SQLITE_DATABASE") or ROOT / "instance/vozdocliente.sqlite3",
        "GEMINI_MODEL": os.getenv("GEMINI_MODEL", "gemini-3.1-flash-lite"),
        "GEMINI_API_KEY": os.getenv("GEMINI_API_KEY") or os.getenv("GEMINI_API", ""),
        "MAX_CONTENT_LENGTH": 32_768,
    }
    for field in (
        "LOCAL_MANAGER_EMAIL", "LOCAL_MANAGER_PASSWORD", "LOCAL_SESSION_SECRET",
        "RATE_LIMIT_HMAC_SECRET", "FIREBASE_PROJECT_ID", "FIREBASE_WEB_API_KEY",
        "FIREBASE_SERVICE_ACCOUNT_JSON", "ALLOWED_ORIGIN",
    ):
        settings[field] = os.getenv(field, "")
    for field, default in {
        "AI_TIMEOUT_SECONDS": 20,
        "AI_REQUESTS_PER_MINUTE": 5,
        "AI_REQUESTS_PER_DAY": 100,
        "FEEDBACK_REQUESTS_PER_IP_PER_MINUTE": 3,
        "TRUSTED_PROXY_HOPS": 0,
    }.items():
        settings[field] = os.getenv(field, default)
    settings.update(overrides or {})
    for field in (
        "AI_TIMEOUT_SECONDS", "AI_REQUESTS_PER_MINUTE",
        "AI_REQUESTS_PER_DAY", "FEEDBACK_REQUESTS_PER_IP_PER_MINUTE", "TRUSTED_PROXY_HOPS",
    ):
        settings[field] = int(settings[field])
        if field == "TRUSTED_PROXY_HOPS" and settings[field] < 0:
            raise ValueError("TRUSTED_PROXY_HOPS deve ser zero ou um inteiro positivo.")
        if field != "TRUSTED_PROXY_HOPS" and settings[field] < 1:
            raise ValueError(f"{field} deve ser um inteiro positivo.")

    if settings["APP_ENV"] not in {"development", "production"}:
        raise ValueError("APP_ENV deve ser development ou production.")
    if settings["AI_PROVIDER"] not in {"local", "gemini"}:
        raise ValueError("AI_PROVIDER deve ser local ou gemini.")
    if settings["APP_ENV"] == "production":
        if settings["AI_PROVIDER"] != "gemini":
            raise ValueError("Configure AI_PROVIDER=gemini em produção.")
        if not settings["FIREBASE_PROJECT_ID"] or not settings["FIREBASE_WEB_API_KEY"]:
            raise ValueError("Configure FIREBASE_PROJECT_ID e FIREBASE_WEB_API_KEY.")
        if len(settings["RATE_LIMIT_HMAC_SECRET"]) < 32:
            raise ValueError("Configure RATE_LIMIT_HMAC_SECRET com pelo menos 32 caracteres.")
    if settings["AI_PROVIDER"] == "gemini":
        if not settings["GEMINI_API_KEY"]:
            raise ValueError("Configure GEMINI_API_KEY para usar o Gemini.")
        if not re.fullmatch(r"[A-Za-z0-9_.-]+", settings["GEMINI_MODEL"]):
            raise ValueError("GEMINI_MODEL deve conter somente o identificador do modelo.")
    if settings["APP_ENV"] == "development":
        settings["SQLITE_DATABASE"] = ROOT / Path(settings["SQLITE_DATABASE"])
    return settings
