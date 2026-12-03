import hmac
from uuid import uuid4

import requests
from itsdangerous import BadSignature, URLSafeTimedSerializer

from .domain import ApiError

SESSION_SECONDS = 3600


def unauthorized():
    return ApiError(401, "NAO_AUTENTICADO", "Entre com credenciais válidas para acessar o painel.",
                    {"WWW-Authenticate": "Bearer"})


class LocalAuth:
    def __init__(self, settings):
        self.email = settings["LOCAL_MANAGER_EMAIL"].strip().lower()
        self.password = settings["LOCAL_MANAGER_PASSWORD"]
        secret = settings["LOCAL_SESSION_SECRET"]
        self.sessions = URLSafeTimedSerializer(secret, salt="vozdocliente-gestor") if len(secret) >= 32 else None

    def login(self, email, password):
        if not self.email or not self.password or self.sessions is None:
            raise ApiError(503, "GESTOR_LOCAL_NAO_CONFIGURADO", "Configure as credenciais e o segredo do gestor local no .env.")
        email_matches = hmac.compare_digest(email.lower().encode(), self.email.encode())
        password_matches = hmac.compare_digest(password.encode(), self.password.encode())
        if not (email_matches and password_matches):
            raise unauthorized()
        return {"token": self.sessions.dumps(self.email), "expires_in": SESSION_SECONDS}

    def authorize(self, token):
        if self.sessions is None:
            raise unauthorized()
        try:
            if self.sessions.loads(token, max_age=SESSION_SECONDS) == self.email:
                return "gestor-local"
        except BadSignature:
            pass
        raise unauthorized()


def create_firebase_app(settings):
    import json

    import firebase_admin
    from firebase_admin import credentials

    service_account = settings["FIREBASE_SERVICE_ACCOUNT_JSON"]
    credential = credentials.Certificate(json.loads(service_account)) if service_account else credentials.ApplicationDefault()
    return firebase_admin.initialize_app(credential, {
        "projectId": settings["FIREBASE_PROJECT_ID"],
        "httpTimeout": 10,
    }, name=f"vozdocliente-{uuid4().hex}")


class FirebaseAuth:
    def __init__(self, firebase_app, api_key):
        from firebase_admin import auth

        self.auth = auth
        self.app = firebase_app
        self.api_key = api_key

    def login(self, email, password):
        try:
            result = requests.post(
                "https://identitytoolkit.googleapis.com/v1/accounts:signInWithPassword",
                params={"key": self.api_key},
                json={"email": email, "password": password, "returnSecureToken": True},
                timeout=10,
                allow_redirects=False,
            )
            payload = result.json()
            if result.ok:
                token = payload["idToken"]
                expires = int(payload["expiresIn"])
            else:
                error = payload.get("error", {}).get("message", "")
                if error in {"EMAIL_NOT_FOUND", "INVALID_PASSWORD", "INVALID_LOGIN_CREDENTIALS", "USER_DISABLED", "INVALID_EMAIL"}:
                    raise unauthorized()
                if result.status_code == 429 or error.startswith("TOO_MANY_ATTEMPTS"):
                    raise ApiError(429, "LIMITE_LOGIN", "Muitas tentativas. Aguarde antes de tentar novamente.")
                raise auth_unavailable()
        except (requests.exceptions.RequestException, ValueError, KeyError, TypeError, AttributeError):
            raise auth_unavailable() from None
        self.authorize(token)
        return {"token": token, "expires_in": expires}

    def authorize(self, token):
        try:
            claims = self.auth.verify_id_token(token, app=self.app, check_revoked=True)
        except self.auth.CertificateFetchError:
            raise auth_unavailable() from None
        except (ValueError, self.auth.InvalidIdTokenError, self.auth.ExpiredIdTokenError,
                self.auth.RevokedIdTokenError, self.auth.UserDisabledError, self.auth.UserNotFoundError):
            raise unauthorized() from None
        except Exception:
            raise auth_unavailable() from None
        if claims.get("gestor") is not True:
            raise ApiError(403, "ACESSO_NEGADO", "Esta conta não tem permissão de gestor.")
        return claims["uid"]


def auth_unavailable():
    return ApiError(503, "AUTENTICACAO_INDISPONIVEL", "O serviço de autenticação está temporariamente indisponível.")
