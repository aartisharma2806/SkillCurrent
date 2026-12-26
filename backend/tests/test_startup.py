"""Tests for startup schema locking, DDL skipping, and bulk taxonomy idempotency."""
from __future__ import annotations

import concurrent.futures
from contextlib import contextmanager
from unittest.mock import patch

from sqlalchemy import create_engine, event, func, select
from sqlalchemy.orm import sessionmaker

from app import main as main_module
from app.database import Base
from app.models import Skill, SkillAlias
from app.services import ingest


def test_ensure_taxonomy_bulk_idempotent_and_preserves_custom_records(tmp_path):
    engine = create_engine(f"sqlite:///{(tmp_path / 'tax.db').as_posix()}")
    Base.metadata.create_all(bind=engine)
    Session = sessionmaker(bind=engine)

    with Session() as db:
        first_created = ingest.ensure_taxonomy(db)
        expected_skills, expected_aliases = ingest.expected_taxonomy_counts()
        assert first_created == expected_skills
        assert db.scalar(select(func.count()).select_from(Skill)) == expected_skills
        assert db.scalar(select(func.count()).select_from(SkillAlias)) == expected_aliases

        # Add a custom skill + alias; re-running ensure_taxonomy must preserve both.
        custom = Skill(canonical_name="CustomInternalTool", category="Tools & Practice", difficulty=1)
        db.add(custom)
        db.flush()
        db.add(SkillAlias(skill_id=custom.id, alias="custominternal"))
        db.commit()

    # Count SQL statements executed on an already-seeded second run (must be bulk, not N+1).
    executed: list[str] = []

    @event.listens_for(engine, "before_cursor_execute")
    def _count_queries(_conn, _cursor, statement, _params, _ctx, _many):
        executed.append(statement)

    with Session() as db:
        second_created = ingest.ensure_taxonomy(db)
        assert second_created == 0
        assert db.scalar(select(Skill).where(Skill.canonical_name == "CustomInternalTool")) is not None
        assert db.scalar(select(SkillAlias).where(SkillAlias.alias == "custominternal")) is not None

    # Exclude the 2 verification SELECTs at the end: ensure_taxonomy itself should only run 2 SELECTs.
    assert len(executed) <= 4, f"Expected bulk queries, got {len(executed)}: {executed}"
    engine.dispose()


def test_ensure_schema_skips_ddl_when_already_current(tmp_path):
    engine = create_engine(f"sqlite:///{(tmp_path / 'current.db').as_posix()}")
    main_module._ensure_schema(engine, ensure_tax=True)

    with (
        patch.object(Base.metadata, "create_all") as create_mock,
        patch.object(main_module, "_migrate_columns") as migrate_mock,
        patch.object(ingest, "ensure_taxonomy") as tax_mock,
    ):
        main_module._ensure_schema(engine, ensure_tax=True)
        create_mock.assert_not_called()
        migrate_mock.assert_not_called()
        tax_mock.assert_not_called()

    engine.dispose()


def test_ensure_schema_postgres_advisory_lock_same_connection_and_double_check():
    events: list[tuple[str, int]] = []
    schema_checks = {"count": 0}
    tax_checks = {"count": 0}

    class FakeDialect:
        name = "postgresql"

    class FakeConn:
        dialect = FakeDialect()

        def execute(self, stmt, params=None):
            sql = str(stmt)
            if "pg_advisory_lock" in sql:
                events.append(("lock", id(self)))
            elif "pg_advisory_unlock" in sql:
                events.append(("unlock", id(self)))
            return None

        def commit(self):
            events.append(("commit", id(self)))

        def rollback(self):
            events.append(("rollback", id(self)))

    fake_conn = FakeConn()

    class FakeEngine:
        @contextmanager
        def connect(self):
            yield fake_conn

    def fake_get_schema(conn):
        assert conn is fake_conn
        schema_checks["count"] += 1
        # Simulate missing table before lock, already created by sibling container after lock!
        if schema_checks["count"] == 1:
            return {}
        return {tbl: {c.name for c in t.columns} for tbl, t in Base.metadata.tables.items()}

    def fake_tax_ready(conn):
        assert conn is fake_conn
        tax_checks["count"] += 1
        return True

    with (
        patch.object(main_module, "_get_existing_schema", side_effect=fake_get_schema),
        patch.object(main_module, "_taxonomy_ready", side_effect=fake_tax_ready),
        patch.object(Base.metadata, "create_all") as create_mock,
        patch.object(main_module, "_migrate_columns") as migrate_mock,
    ):
        main_module._ensure_schema(FakeEngine(), ensure_tax=True)
        create_mock.assert_not_called()
        migrate_mock.assert_not_called()

    lock_events = [(kind, cid) for kind, cid in events if kind in {"lock", "unlock"}]
    assert len(lock_events) == 2
    assert lock_events[0][0] == "lock"
    assert lock_events[1][0] == "unlock"
    assert lock_events[0][1] == lock_events[1][1] == id(fake_conn)
    assert schema_checks["count"] == 2


def test_ensure_schema_postgres_unlocks_on_failure():
    events: list[tuple[str, int]] = []

    class FakeDialect:
        name = "postgresql"

    class FakeConn:
        dialect = FakeDialect()

        def execute(self, stmt, params=None):
            sql = str(stmt)
            if "pg_advisory_lock" in sql:
                events.append(("lock", id(self)))
            elif "pg_advisory_unlock" in sql:
                events.append(("unlock", id(self)))

        def commit(self):
            pass

        def rollback(self):
            pass

    fake_conn = FakeConn()

    class FakeEngine:
        @contextmanager
        def connect(self):
            yield fake_conn

    with (
        patch.object(main_module, "_get_existing_schema", return_value={}),
        patch.object(Base.metadata, "create_all", side_effect=RuntimeError("boom")),
    ):
        try:
            main_module._ensure_schema(FakeEngine(), ensure_tax=True)
            raise AssertionError("Expected RuntimeError")
        except RuntimeError as exc:
            assert str(exc) == "boom"

    lock_events = [(kind, cid) for kind, cid in events if kind in {"lock", "unlock"}]
    assert lock_events == [("lock", id(fake_conn)), ("unlock", id(fake_conn))]


def test_concurrent_ensure_schema_sqlite(tmp_path):
    engine = create_engine(
        f"sqlite:///{(tmp_path / 'concurrent.db').as_posix()}",
        connect_args={"check_same_thread": False},
    )
    with concurrent.futures.ThreadPoolExecutor(max_workers=4) as ex:
        futs = [ex.submit(main_module._ensure_schema, engine, ensure_tax=True) for _ in range(4)]
        for fut in futs:
            fut.result()

    Session = sessionmaker(bind=engine)
    expected_skills, expected_aliases = ingest.expected_taxonomy_counts()
    with Session() as db:
        assert db.scalar(select(func.count()).select_from(Skill)) == expected_skills
        assert db.scalar(select(func.count()).select_from(SkillAlias)) == expected_aliases
    engine.dispose()
