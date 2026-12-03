import hashlib
import hmac
import sqlite3
import time
from uuid import UUID, uuid4

from flask import Flask, Response, g, jsonify, request, send_from_directory
from werkzeug.exceptions import HTTPException
from werkzeug.middleware.proxy_fix import ProxyFix

from .analysis import PROMPT_VERSION, gemini_analysis, local_analysis
from .auth import FirebaseAuth, LocalAuth, create_firebase_app, unauthorized
from .config import ROOT, load_config
from .domain import SENTIMENTS, STATUSES, ApiError, normalize, not_found, utc_now
from .repository import FirestoreRepository, SQLiteRepository

API = "/api/v1"


def json_body():
    if not request.is_json:
        raise ApiError(415, "TIPO_NAO_SUPORTADO", "Envie os dados no formato JSON.")
    data = request.get_json()
    if not isinstance(data, dict):
        raise ApiError(400, "JSON_INVALIDO", "Envie um objeto JSON.")
    return data


def feedback_fields(data):
    name, text = data.get("nome"), data.get("texto")
    if name is not None and (not isinstance(name, str) or len(name.strip()) > 80):
        raise ApiError(422, "NOME_INVALIDO", "O nome deve ter até 80 caracteres.")
    if not isinstance(text, str) or not 10 <= len(text.strip()) <= 2000:
        raise ApiError(422, "FEEDBACK_INVALIDO", "O texto deve ter entre 10 e 2000 caracteres.")
    # Surrogates from malformed JSON cannot be stored as UTF-8.
    try:
        (name or "").encode("utf-8")
        text.encode("utf-8")
    except UnicodeEncodeError:
        raise ApiError(422, "FEEDBACK_INVALIDO", "O feedback contém caracteres inválidos.") from None
    return (name or "").strip() or None, text.strip()


def list_parameters():
    try:
        page = int(request.args.get("page", "1"))
        size = int(request.args.get("limit", "8"))
    except ValueError:
        raise ApiError(400, "PAGINACAO_INVALIDA", "Informe uma página e um limite válidos.") from None
    if not 1 <= page <= 100_000 or not 1 <= size <= 50:
        raise ApiError(400, "PAGINACAO_INVALIDA", "Informe uma página válida e um limite entre 1 e 50.")
    sentiment = request.args.get("sentimento", "")
    status = request.args.get("status", "")
    search = request.args.get("busca", "").strip()
    if (sentiment and sentiment not in SENTIMENTS) or (status and status not in STATUSES) or len(search) > 200:
        raise ApiError(400, "FILTRO_INVALIDO", "Confira os filtros e use até 200 caracteres na busca.")
    return page, size, sentiment, status, normalize(search)


def create_app(overrides=None):
    app = Flask(__name__, static_folder=None)
    app.config.update(load_config(overrides))
    config = app.config
    production = config["APP_ENV"] == "production"
    if config["TRUSTED_PROXY_HOPS"]:
        app.wsgi_app = ProxyFix(app.wsgi_app, x_for=config["TRUSTED_PROXY_HOPS"])

    if production:
        from firebase_admin import firestore
        from google.api_core.exceptions import GoogleAPICallError

        firebase_app = create_firebase_app(config)
        repository = FirestoreRepository(firestore.client(app=firebase_app))
        auth = FirebaseAuth(firebase_app, config["FIREBASE_WEB_API_KEY"])
    else:
        repository = SQLiteRepository(config["SQLITE_DATABASE"])
        auth = LocalAuth(config)

    @app.before_request
    def identify_request():
        g.request_id = uuid4().hex
        if request.method == "OPTIONS" and request.path.startswith(API + "/"):
            return "", 204

    @app.after_request
    def response_headers(response):
        if request.path.startswith(API + "/"):
            response.headers["Cache-Control"] = "no-store"
            response.headers["X-Request-ID"] = g.request_id
            origin = request.headers.get("Origin")
            response.vary.add("Origin")
            if origin and origin == config["ALLOWED_ORIGIN"]:
                response.headers["Access-Control-Allow-Origin"] = origin
                response.headers["Access-Control-Allow-Headers"] = "Authorization, Content-Type"
                response.headers["Access-Control-Allow-Methods"] = "GET, POST, PATCH, DELETE, OPTIONS"
        response.headers["X-Content-Type-Options"] = "nosniff"
        return response

    def success(data, status=200):
        return jsonify(data=data, request_id=g.request_id), status

    @app.errorhandler(ApiError)
    def api_error(error):
        response = jsonify(error={"code": error.code, "message": str(error)}, request_id=g.request_id)
        response.headers.update(error.headers)
        return response, error.status

    @app.errorhandler(HTTPException)
    def http_error(error):
        messages = {
            400: ("JSON_INVALIDO", "O corpo da requisição ou os parâmetros são inválidos."),
            404: ("ROTA_NAO_ENCONTRADA", "Recurso não encontrado."),
            405: ("METODO_NAO_PERMITIDO", "Método não permitido nesta rota."),
            413: ("CORPO_MUITO_GRANDE", "O corpo da requisição excede o limite."),
        }
        code, message = messages.get(error.code, ("ERRO_HTTP", "Não foi possível concluir a requisição."))
        headers = {"Allow": error.get_response().headers["Allow"]} if error.code == 405 else None
        return api_error(ApiError(error.code, code, message, headers))

    @app.errorhandler(sqlite3.Error)
    def storage_error(error):
        app.logger.error("Falha de armazenamento, tipo=%s request_id=%s", type(error).__name__, g.request_id)
        return api_error(ApiError(503, "BANCO_INDISPONIVEL", "O armazenamento está temporariamente indisponível."))

    if production:
        app.register_error_handler(GoogleAPICallError, storage_error)

    @app.errorhandler(Exception)
    def unexpected_error(error):
        app.logger.error("Falha interna, tipo=%s request_id=%s", type(error).__name__, g.request_id)
        return api_error(ApiError(500, "ERRO_INTERNO", "Não foi possível concluir a operação."))

    def authenticated_manager():
        parts = request.headers.get("Authorization", "").split()
        if len(parts) != 2 or parts[0].lower() != "bearer" or len(parts[1]) > 8192:
            raise unauthorized()
        return auth.authorize(parts[1])

    def consume_limits(scope, limits):
        secret = (config["RATE_LIMIT_HMAC_SECRET"] or config["LOCAL_SESSION_SECRET"] or "vozdocliente-local").encode()
        ip_hash = hmac.new(secret, (request.remote_addr or "unknown").encode(), hashlib.sha256).hexdigest()
        buckets = [(f"{scope}-{ip_hash if name == 'ip' else name}", seconds, maximum)
                   for name, seconds, maximum in limits]
        wait = repository.consume(buckets, int(time.time()))
        if wait:
            raise ApiError(429, "LIMITE_ATINGIDO", "Limite de tentativas atingido. Aguarde e tente novamente.",
                           {"Retry-After": str(wait)})

    @app.get(API + "/health")
    def health():
        return success({"status": "ok"})

    @app.post(API + "/auth/login")
    def login():
        data = json_body()
        email, password = data.get("email"), data.get("password")
        if (not isinstance(email, str) or not 1 <= len(email.strip()) <= 254
                or not isinstance(password, str) or not 1 <= len(password) <= 1024):
            raise ApiError(422, "CREDENCIAIS_INVALIDAS", "Informe o e-mail e a senha.")
        try:
            email.encode("utf-8")
            password.encode("utf-8")
        except UnicodeEncodeError:
            raise ApiError(422, "CREDENCIAIS_INVALIDAS", "Informe o e-mail e a senha.") from None
        consume_limits("login", [("ip", 60, 10), ("global", 60, 60)])
        return success(auth.login(email.strip(), password))

    @app.post(API + "/feedbacks")
    def create_feedback():
        name, text = feedback_fields(json_body())
        consume_limits("feedback", [
            ("ip", 60, config["FEEDBACK_REQUESTS_PER_IP_PER_MINUTE"]),
            ("minuto", 60, config["AI_REQUESTS_PER_MINUTE"]),
            ("dia", 86400, config["AI_REQUESTS_PER_DAY"]),
        ])
        if config["AI_PROVIDER"] == "gemini":
            sentiment, action = gemini_analysis(text, config)
            model = config["GEMINI_MODEL"]
        else:
            sentiment, action = local_analysis(text)
            model = "regras-locais"
        now = utc_now().isoformat()
        record_id = str(uuid4())
        repository.create({
            "id": record_id, "cliente_nome": name, "texto_original": text,
            "sentimento_ia": sentiment, "plano_acao_ia": action, "status_acao": "PENDENTE",
            "modelo_ia": model, "versao_prompt": PROMPT_VERSION,
            "criado_em": now, "atualizado_em": now, "atualizado_por": None,
        })
        return success({"id": record_id, "mensagem": "Feedback recebido e registrado."}, 201)

    @app.get(API + "/feedbacks")
    def list_feedbacks():
        authenticated_manager()
        page, size, sentiment, status, search = list_parameters()
        items, total = repository.list(page, size, sentiment, status, search)
        return success({"items": items, "page": page, "limit": size, "total": total})

    def record_identifier(record_id):
        try:
            return str(UUID(record_id))
        except ValueError:
            raise not_found() from None

    @app.get(API + "/feedbacks/<record_id>")
    def get_feedback(record_id):
        authenticated_manager()
        return success(repository.get(record_identifier(record_id)))

    @app.patch(API + "/feedbacks/<record_id>/status")
    def set_status(record_id):
        manager = authenticated_manager()
        status = json_body().get("status_acao")
        if status not in STATUSES:
            raise ApiError(422, "STATUS_INVALIDO", "Escolha um status válido.")
        return success(repository.update_status(record_identifier(record_id), {
            "status_acao": status,
            "atualizado_em": utc_now().isoformat(),
            "atualizado_por": manager,
        }))

    @app.delete(API + "/feedbacks/<record_id>")
    def remove_feedback(record_id):
        authenticated_manager()
        repository.delete(record_identifier(record_id))
        return "", 204

    @app.get(API + "/dashboard/metricas")
    def dashboard():
        authenticated_manager()
        return success(repository.metrics())

    @app.get("/openapi.json")
    def openapi():
        return send_from_directory(ROOT / "docs", "openapi.json")

    @app.get("/docs")
    def docs():
        return Response("""<!doctype html><html lang="pt-BR"><meta charset="utf-8">
            <title>API VozDoCliente IA</title><main><h1>API VozDoCliente IA</h1>
            <p>A API está disponível em <code>/api/v1</code>.</p>
            <p><a href="/openapi.json">Abrir contrato OpenAPI</a></p></main></html>""", mimetype="text/html")

    @app.get("/")
    def frontend():
        return send_from_directory(ROOT / "dist", "index.html")

    @app.get("/assets/<path:filename>")
    def frontend_asset(filename):
        return send_from_directory(ROOT / "dist/assets", filename)

    @app.get("/favicon.svg")
    def favicon():
        return send_from_directory(ROOT / "public", "favicon.svg")

    return app
