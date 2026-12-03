import tempfile
import unittest
from pathlib import Path
from unittest.mock import Mock, patch

from requests.exceptions import Timeout

from backend.app import create_app
from backend.domain import ApiError

PREFIX = "/api/v1"


class ApiTests(unittest.TestCase):
    def setUp(self):
        directory = tempfile.TemporaryDirectory()
        self.addCleanup(directory.cleanup)
        self.config = {
            "APP_ENV": "development",
            "AI_PROVIDER": "local",
            "SQLITE_DATABASE": Path(directory.name) / "feedbacks.sqlite3",
            "LOCAL_MANAGER_EMAIL": "gestor@example.test",
            "LOCAL_MANAGER_PASSWORD": "senha-ficticia-de-teste",
            "LOCAL_SESSION_SECRET": "segredo-de-teste-que-nao-serve-para-producao",
            "RATE_LIMIT_HMAC_SECRET": "segredo-de-teste-exclusivo-para-rate-limit",
            "AI_REQUESTS_PER_MINUTE": 50,
            "AI_REQUESTS_PER_DAY": 50,
            "FEEDBACK_REQUESTS_PER_IP_PER_MINUTE": 20,
            "ALLOWED_ORIGIN": "https://interface.example.test",
        }
        self.client = create_app(self.config).test_client()

    def submit(self, text="Excelente atendimento, voltarei em breve.", name=None, client=None):
        return (client or self.client).post(PREFIX + "/feedbacks", json={"nome": name, "texto": text})

    def login(self, client=None):
        response = (client or self.client).post(PREFIX + "/auth/login", json={
            "email": self.config["LOCAL_MANAGER_EMAIL"],
            "password": self.config["LOCAL_MANAGER_PASSWORD"],
        })
        self.assertEqual(response.status_code, 200)
        return {"Authorization": f"Bearer {response.json['data']['token']}"}

    def metric(self, headers, client=None):
        return (client or self.client).get(PREFIX + "/dashboard/metricas", headers=headers).json["data"]

    def test_validation_and_protected_routes(self):
        response = self.submit("   ")
        self.assertEqual(response.status_code, 422)
        self.assertEqual(response.json["error"]["code"], "FEEDBACK_INVALIDO")
        self.assertEqual(response.headers["X-Request-ID"], response.json["request_id"])
        self.assertEqual(self.submit(name="x" * 81).status_code, 422)
        self.assertEqual(self.client.post(PREFIX + "/feedbacks", data="plain").status_code, 415)
        self.assertEqual(self.client.post(PREFIX + "/feedbacks", data="{broken", content_type="application/json").status_code, 400)
        self.assertEqual(self.client.post(PREFIX + "/feedbacks", json={"texto": "x" * 33_000}).status_code, 413)
        self.assertEqual(self.client.get(PREFIX + "/feedbacks").status_code, 401)
        self.assertEqual(self.client.get(PREFIX + "/dashboard/metricas", headers={"Authorization": "Bearer fake"}).status_code, 401)
        self.assertEqual(self.client.post(PREFIX + "/auth/login", json={"email": "x@example.test", "password": "errada"}).status_code, 401)

    def test_lifecycle_persists_after_restarting_app(self):
        response = self.submit(name="  Vitória  ")
        self.assertEqual(response.status_code, 201)
        self.assertEqual(set(response.json["data"]), {"id", "mensagem"})
        path = PREFIX + "/feedbacks/" + response.json["data"]["id"]
        headers = self.login()
        self.assertEqual(self.metric(headers)["positivo"], 1)
        self.assertEqual(self.client.get(path, headers=headers).json["data"]["cliente_nome"], "Vitória")
        self.assertEqual(self.client.patch(path + "/status", json={"status_acao": "incorreto"}, headers=headers).status_code, 422)
        updated = self.client.patch(path + "/status", json={"status_acao": "CONCLUIDO"}, headers=headers)
        self.assertEqual(updated.json["data"]["atualizado_por"], "gestor-local")
        restarted = create_app(self.config).test_client()
        self.assertEqual(restarted.get(path, headers=headers).json["data"]["status_acao"], "CONCLUIDO")
        self.assertEqual(self.metric(headers, restarted)["pendente"], 0)
        self.assertEqual(self.metric(headers, restarted)["concluido"], 1)
        self.assertEqual(restarted.delete(path, headers=headers).status_code, 204)
        self.assertEqual(restarted.get(path, headers=headers).status_code, 404)
        self.assertEqual(restarted.delete(path, headers=headers).status_code, 404)
        self.assertEqual(self.metric(headers, restarted)["total"], 0)

    def test_pagination_and_filters(self):
        for name in ("José Maria", "Cláudia", "Pedro"):
            self.assertEqual(self.submit(name=name).status_code, 201)
        headers = self.login()
        page_1 = self.client.get(PREFIX + "/feedbacks?limit=2", headers=headers).json["data"]
        page_2 = self.client.get(PREFIX + "/feedbacks?limit=2&page=2", headers=headers).json["data"]
        self.assertEqual(page_2["total"], 3)
        self.assertEqual([item["cliente_nome"] for item in page_1["items"]], ["Pedro", "Cláudia"])
        self.assertEqual([item["cliente_nome"] for item in page_2["items"]], ["José Maria"])
        search = self.client.get(PREFIX + "/feedbacks?busca=jose&sentimento=POSITIVO&status=PENDENTE", headers=headers)
        self.assertEqual(search.json["data"]["total"], 1)
        self.assertEqual(self.client.get(PREFIX + "/feedbacks?limit=51", headers=headers).status_code, 400)

    def test_rate_limit_shared_and_resets_by_window(self):
        config = {**self.config, "AI_REQUESTS_PER_MINUTE": 1}
        with patch("backend.app.time.time", return_value=120):
            self.assertEqual(self.submit(client=create_app(config).test_client()).status_code, 201)
            other_worker = create_app(config).test_client()
            response = self.submit(client=other_worker)
            self.assertEqual(response.status_code, 429)
            self.assertEqual(response.headers["Retry-After"], "60")
        with patch("backend.app.time.time", return_value=180):
            self.assertEqual(self.submit(client=create_app(config).test_client()).status_code, 201)

    def test_gemini_uses_only_text_and_validates_before_persisting(self):
        config = {**self.config, "AI_PROVIDER": "gemini", "GEMINI_API_KEY": "mock-key"}
        client = create_app(config).test_client()
        headers = self.login(client)
        with patch("backend.analysis.requests.post", side_effect=Timeout):
            self.assertEqual(self.submit(client=client).status_code, 504)
        response = Mock(ok=True)
        response.json.return_value = {"candidates": [{
            "finishReason": "STOP",
            "content": {"parts": [{"text": '{"sentimento":"INEXISTENTE","plano_acao":"Sugestão"}'}]},
        }]}
        with patch("backend.analysis.requests.post", return_value=response):
            self.assertEqual(self.submit(client=client).status_code, 502)
        self.assertEqual(self.metric(headers, client)["total"], 0)
        response.json.return_value["candidates"][0]["content"]["parts"][0]["text"] = (
            '{"sentimento":"POSITIVO","plano_acao":"Compartilhar a experiência com a equipe."}'
        )
        with patch("backend.analysis.requests.post", return_value=response) as outbound:
            self.assertEqual(self.submit(name="Nome privado do cliente", client=client).status_code, 201)
        self.assertNotIn("Nome privado do cliente", str(outbound.call_args.kwargs))
        self.assertEqual(self.metric(headers, client)["positivo"], 1)

    def test_response_needs_successful_storage(self):
        import sqlite3

        with patch("backend.repository.SQLiteRepository.create", side_effect=sqlite3.OperationalError):
            self.assertEqual(self.submit().status_code, 503)
        self.assertEqual(self.metric(self.login())["total"], 0)

    def test_http_contract(self):
        preflight = self.client.options(PREFIX + "/feedbacks", headers={"Origin": "https://interface.example.test"})
        self.assertEqual(preflight.status_code, 204)
        self.assertEqual(preflight.headers["Access-Control-Allow-Origin"], "https://interface.example.test")
        health = self.client.get(PREFIX + "/health")
        self.assertEqual(health.status_code, 200)
        self.assertEqual(health.headers["Cache-Control"], "no-store")
        with self.client.get("/openapi.json") as response:
            self.assertEqual(response.json["openapi"], "3.1.0")

    def test_permissions_for_firebase_account(self):
        from backend.auth import FirebaseAuth

        adapter = FirebaseAuth.__new__(FirebaseAuth)
        adapter.app = object()
        adapter.auth = Mock()
        adapter.auth.verify_id_token.return_value = {"uid": "uid-ficticio", "gestor": False}
        with self.assertRaises(ApiError) as denied:
            adapter.authorize("token")
        self.assertEqual(denied.exception.status, 403)
        adapter.auth.verify_id_token.return_value["gestor"] = True
        self.assertEqual(adapter.authorize("token"), "uid-ficticio")
        adapter.auth.verify_id_token.assert_called_with("token", app=adapter.app, check_revoked=True)
