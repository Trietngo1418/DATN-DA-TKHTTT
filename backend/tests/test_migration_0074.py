"""Migration 0074 (AD-21): `damage_report.reported_category` điền cho phiếu cũ.

Phiếu AI hay nhân viên đã đổi loại: lấy giá trị "from" của lần đổi loại sớm nhất; phiếu chưa đổi:
lấy `category`. Khóa ngoại tắt trong lúc chèn dữ liệu thử (`session_replication_role`), để không
phải dựng Xe, Người thuê thật.
"""

import asyncio
import uuid

from alembic import command
from dbutil import alembic_config, execute, fetch
from sqlalchemy.engine import URL


def test_dien_loai_nguoi_thue_chon_tu_lan_doi_loai_som_nhat(empty_db: URL) -> None:
    cfg = alembic_config(empty_db)
    command.upgrade(cfg, "0073")
    changed, untouched = uuid.uuid4(), uuid.uuid4()
    v, u = uuid.uuid4(), uuid.uuid4()
    asyncio.run(
        execute(
            empty_db,
            f"""
            SET session_replication_role = replica;
            INSERT INTO damage_report (id, vehicle_id, reporter_id, category, status, created_at,
                                       updated_at)
            VALUES ('{changed}', '{v}', '{u}', 'other', 'in_progress', now(), now()),
                   ('{untouched}', '{v}', '{u}', 'handlebar', 'new', now(), now());
            INSERT INTO damage_report_change (report_id, actor_id, at, changes) VALUES
              ('{changed}', '{u}', now() - interval '3 minutes',
               '{{"assignee_id": {{"from": null, "to": "{u}"}}}}'),
              ('{changed}', NULL, now() - interval '2 minutes',
               '{{"category": {{"from": "brake", "to": "tire"}}}}'),
              ('{changed}', '{u}', now() - interval '1 minute',
               '{{"category": {{"from": "tire", "to": "other"}}}}');
            """,
        )
    )
    command.upgrade(cfg, "0074")
    rows = asyncio.run(
        fetch(
            empty_db,
            "SELECT id::text || ' ' || reported_category FROM damage_report",
        )
    )
    assert sorted(rows) == sorted([f"{changed} brake", f"{untouched} handlebar"])
    checks = asyncio.run(
        fetch(
            empty_db,
            "SELECT conname FROM pg_constraint "
            "WHERE conname = 'ck_damage_report_reported_category'",
        )
    )
    assert checks == ["ck_damage_report_reported_category"]
    command.downgrade(cfg, "0073")
    cols = asyncio.run(
        fetch(
            empty_db,
            "SELECT column_name FROM information_schema.columns "
            "WHERE table_name = 'damage_report' AND column_name = 'reported_category'",
        )
    )
    assert cols == []
