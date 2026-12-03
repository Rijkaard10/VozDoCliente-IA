import sqlite3
from contextlib import closing, contextmanager
from datetime import UTC, datetime

from .domain import metrics_template, normalize, not_found


def check_limits(buckets, counters, now):
    updates = {}
    blocked_until = []
    for key, seconds, maximum in buckets:
        start = (now // seconds) * seconds
        previous = counters.get(key, {})
        count = previous.get("contagem", 0) if previous.get("janela_inicio") == start else 0
        if count >= maximum:
            blocked_until.append(start + seconds)
        updates[key] = {"janela_inicio": start, "contagem": count + 1, "expira_em": start + seconds}
    if blocked_until:
        return {}, max(blocked_until) - now
    return updates, 0


class SQLiteRepository:
    def __init__(self, path):
        path.parent.mkdir(parents=True, exist_ok=True)
        self.path = path
        with self.connect(write=True) as connection:
            connection.execute("""
                CREATE TABLE IF NOT EXISTS feedbacks (
                    id TEXT PRIMARY KEY, cliente_nome TEXT, texto_original TEXT NOT NULL,
                    sentimento_ia TEXT NOT NULL, plano_acao_ia TEXT NOT NULL, status_acao TEXT NOT NULL,
                    modelo_ia TEXT NOT NULL, versao_prompt TEXT NOT NULL,
                    criado_em TEXT NOT NULL, atualizado_em TEXT NOT NULL, atualizado_por TEXT
                )
            """)
            connection.execute("CREATE INDEX IF NOT EXISTS feedbacks_data ON feedbacks (criado_em DESC, id DESC)")
            connection.execute("""
                CREATE TABLE IF NOT EXISTS rate_limits (
                    chave TEXT PRIMARY KEY, janela_inicio INTEGER NOT NULL,
                    contagem INTEGER NOT NULL, expira_em INTEGER NOT NULL
                )
            """)
            connection.execute("CREATE INDEX IF NOT EXISTS rate_limits_expira ON rate_limits (expira_em)")

    @contextmanager
    def connect(self, write=False):
        with closing(sqlite3.connect(self.path, timeout=5)) as connection, connection:
            connection.row_factory = sqlite3.Row
            connection.create_function("normalize", 1, normalize, deterministic=True)
            if write:
                connection.execute("BEGIN IMMEDIATE")
            yield connection

    def create(self, record):
        with self.connect(write=True) as connection:
            connection.execute("""
                INSERT INTO feedbacks VALUES (
                    :id, :cliente_nome, :texto_original, :sentimento_ia, :plano_acao_ia,
                    :status_acao, :modelo_ia, :versao_prompt, :criado_em, :atualizado_em, :atualizado_por
                )
            """, record)

    def list(self, page, size, sentiment, status, search):
        clauses, params = [], []
        if sentiment:
            clauses.append("sentimento_ia = ?")
            params.append(sentiment)
        if status:
            clauses.append("status_acao = ?")
            params.append(status)
        if search:
            clauses.append("instr(normalize(coalesce(cliente_nome, 'Cliente anônimo') || ' ' || texto_original), ?) > 0")
            params.append(search)
        where = " WHERE " + " AND ".join(clauses) if clauses else ""
        with self.connect() as connection:
            connection.execute("BEGIN")
            total = connection.execute("SELECT count(*) FROM feedbacks" + where, params).fetchone()[0]
            rows = connection.execute(
                "SELECT * FROM feedbacks" + where + " ORDER BY criado_em DESC, id DESC LIMIT ? OFFSET ?",
                [*params, size, (page - 1) * size],
            ).fetchall()
        return [dict(row) for row in rows], total

    def get(self, record_id):
        with self.connect() as connection:
            record = connection.execute("SELECT * FROM feedbacks WHERE id = ?", (record_id,)).fetchone()
        if record is None:
            raise not_found()
        return dict(record)

    def update_status(self, record_id, changes):
        with self.connect(write=True) as connection:
            record = connection.execute("""
                UPDATE feedbacks SET status_acao = :status_acao, atualizado_em = :atualizado_em,
                    atualizado_por = :atualizado_por WHERE id = :id RETURNING *
            """, {**changes, "id": record_id}).fetchone()
            if record is None:
                raise not_found()
            return dict(record)

    def delete(self, record_id):
        with self.connect(write=True) as connection:
            if not connection.execute("DELETE FROM feedbacks WHERE id = ?", (record_id,)).rowcount:
                raise not_found()

    def metrics(self):
        result = metrics_template()
        with self.connect() as connection:
            rows = connection.execute("SELECT sentimento_ia, status_acao, count(*) FROM feedbacks GROUP BY 1, 2")
            for sentiment, status, count in rows:
                result["total"] += count
                result[sentiment.lower()] += count
                result[status.lower()] += count
        return result

    def consume(self, buckets, now):
        with self.connect(write=True) as connection:
            connection.execute("DELETE FROM rate_limits WHERE expira_em <= ?", (now,))
            counters = {}
            for key, _, _ in buckets:
                row = connection.execute("SELECT * FROM rate_limits WHERE chave = ?", (key,)).fetchone()
                if row is not None:
                    counters[key] = dict(row)
            updates, wait = check_limits(buckets, counters, now)
            connection.executemany(
                "INSERT OR REPLACE INTO rate_limits VALUES (?, ?, ?, ?)",
                [(key, values["janela_inicio"], values["contagem"], values["expira_em"]) for key, values in updates.items()],
            )
            return wait


class FirestoreRepository:
    def __init__(self, client):
        from google.cloud import firestore
        from google.cloud.firestore_v1.base_query import FieldFilter

        self.firestore = firestore
        self.field_filter = FieldFilter
        self.client = client
        self.feedbacks = client.collection("feedbacks")
        self.summary = client.collection("metricas").document("geral")
        self.limits = client.collection("rate_limits")

    @staticmethod
    def stored_fields(record):
        return {
            field: datetime.fromisoformat(value) if field in {"criado_em", "atualizado_em"} else value
            for field, value in record.items() if field != "id"
        }

    @staticmethod
    def read_record(snapshot):
        if not snapshot.exists:
            raise not_found()
        record = snapshot.to_dict()
        for field in ("criado_em", "atualizado_em"):
            record[field] = record[field].isoformat()
        return {**record, "id": snapshot.id}

    def write_metrics(self, writer, **changes):
        increments = {field: self.firestore.Increment(count) for field, count in changes.items()}
        writer.set(self.summary, {**increments, "atualizado_em": self.firestore.SERVER_TIMESTAMP}, merge=True)

    def create(self, record):
        batch = self.client.batch()
        batch.create(self.feedbacks.document(record["id"]), self.stored_fields(record))
        self.write_metrics(batch, total=1, **{record["sentimento_ia"].lower(): 1, record["status_acao"].lower(): 1})
        batch.commit(timeout=10)

    def list(self, page, size, sentiment, status, search):
        query = self.feedbacks.order_by("criado_em", direction="DESCENDING")
        if sentiment:
            query = query.where(filter=self.field_filter("sentimento_ia", "==", sentiment))
        if status:
            query = query.where(filter=self.field_filter("status_acao", "==", status))
        offset = (page - 1) * size
        if not search:
            total = query.count().get(timeout=10)[0][0].value
            records = query.offset(offset).limit(size).stream(timeout=10)
            return [self.read_record(snapshot) for snapshot in records], total
        records = []
        total = 0
        for snapshot in query.stream(timeout=20):
            data = snapshot.to_dict()
            client = data["cliente_nome"] or "Cliente anônimo"
            if search in normalize(f"{client} {data['texto_original']}"):
                if offset <= total < offset + size:
                    records.append(self.read_record(snapshot))
                total += 1
        return records, total

    def get(self, record_id):
        return self.read_record(self.feedbacks.document(record_id).get(timeout=10))

    def update_status(self, record_id, changes):
        ref = self.feedbacks.document(record_id)

        @self.firestore.transactional
        def update(transaction):
            record = self.read_record(ref.get(transaction=transaction, timeout=10))
            old, new = record["status_acao"], changes["status_acao"]
            if old != new:
                self.write_metrics(transaction, **{old.lower(): -1, new.lower(): 1})
            transaction.update(ref, self.stored_fields(changes))
            return {**record, **changes}

        return update(self.client.transaction())

    def delete(self, record_id):
        ref = self.feedbacks.document(record_id)

        @self.firestore.transactional
        def delete_record(transaction):
            record = self.read_record(ref.get(transaction=transaction, timeout=10))
            self.write_metrics(transaction, total=-1, **{
                record["status_acao"].lower(): -1, record["sentimento_ia"].lower(): -1,
            })
            transaction.delete(ref)

        delete_record(self.client.transaction())

    def metrics(self):
        summary = self.summary.get(timeout=10).to_dict() or {}
        return {field: summary.get(field, default) for field, default in metrics_template().items()}

    def consume(self, buckets, now):
        refs = {key: self.limits.document(key) for key, _, _ in buckets}

        @self.firestore.transactional
        def consume_limits(transaction):
            counters = {
                key: ref.get(transaction=transaction, timeout=10).to_dict() or {}
                for key, ref in refs.items()
            }
            updates, wait = check_limits(buckets, counters, now)
            for key, values in updates.items():
                values["expira_em"] = datetime.fromtimestamp(values["expira_em"], UTC)
                transaction.set(refs[key], values)
            return wait

        return consume_limits(self.client.transaction())
