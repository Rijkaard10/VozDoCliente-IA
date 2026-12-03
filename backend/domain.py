import unicodedata
from datetime import UTC, datetime

SENTIMENTS = ("POSITIVO", "NEGATIVO", "NEUTRO")
STATUSES = ("PENDENTE", "EM_ANALISE", "CONCLUIDO")


class ApiError(Exception):
    def __init__(self, status, code, message, headers=None):
        super().__init__(message)
        self.status = status
        self.code = code
        self.headers = headers or {}


def utc_now():
    return datetime.now(UTC)


def normalize(value):
    return "".join(
        letter for letter in unicodedata.normalize("NFD", value.casefold())
        if not unicodedata.combining(letter)
    )


def metrics_template():
    return dict.fromkeys(("total", "positivo", "negativo", "neutro", "pendente", "em_analise", "concluido"), 0)


def not_found():
    return ApiError(404, "FEEDBACK_NAO_ENCONTRADO", "Feedback não encontrado.")
