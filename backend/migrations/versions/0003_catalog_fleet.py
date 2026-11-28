"""Danh mục (catalog: Cơ sở, Bãi xe, Dock sạc, vùng, Bảng giá) và Xe (fleet).

Cột mã là text + CHECK theo enum ở app/core/enums.py (AD-33); tọa độ kiểu geography(…, 4326)
có chỉ mục GiST (AD-5).

Revision ID: 0003
Revises: 0002
Create Date: 2026-11-28
"""

from collections.abc import Sequence

import sqlalchemy as sa
from alembic import op
from geoalchemy2 import Geography
from sqlalchemy.dialects import postgresql

from app.core.enums import CampusCode, RenterKind, VehicleStatus, VehicleType, ZoneKind, check_sql

revision: str = "0003"
down_revision: str | None = "0002"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None


def _id() -> sa.Column:
    return sa.Column(
        "id",
        postgresql.UUID(as_uuid=True),
        primary_key=True,
        server_default=sa.text("gen_random_uuid()"),
    )


def _created(name: str = "created_at") -> sa.Column:
    return sa.Column(
        name, sa.DateTime(timezone=True), nullable=False, server_default=sa.text("now()")
    )


def _geo(kind: str) -> Geography:
    # Chỉ mục GiST tạo riêng bên dưới, đặt tên theo quy ước idx_<bảng>_<cột> của GeoAlchemy2.
    return Geography(geometry_type=kind, srid=4326, spatial_index=False)


def _gist(table: str, column: str) -> None:
    op.create_index(f"idx_{table}_{column}", table, [column], postgresql_using="gist")


def upgrade() -> None:
    op.create_table(
        "campus",
        _id(),
        sa.Column("code", sa.Text(), nullable=False, unique=True),
        sa.Column("name", sa.Text(), nullable=False),
        sa.Column("boundary", _geo("POLYGON"), nullable=False),
        sa.Column("center", _geo("POINT"), nullable=False),
        _created(),
        sa.CheckConstraint(check_sql("code", CampusCode), name="ck_campus_code"),
    )
    _gist("campus", "boundary")

    op.create_table(
        "station",
        _id(),
        sa.Column(
            "campus_id", postgresql.UUID(as_uuid=True), sa.ForeignKey("campus.id"), nullable=False
        ),
        sa.Column("name", sa.Text(), nullable=False),
        sa.Column("location", _geo("POINT"), nullable=False),
        sa.Column("radius_m", sa.Integer(), nullable=False),
        sa.Column("capacity", sa.Integer(), nullable=False),
        _created(),
        sa.UniqueConstraint("campus_id", "name", name="uq_station_campus_name"),
        sa.CheckConstraint("radius_m > 0", name="ck_station_radius"),
        sa.CheckConstraint("capacity > 0", name="ck_station_capacity"),
    )
    _gist("station", "location")
    op.create_index("ix_station_campus_id", "station", ["campus_id"])

    op.create_table(
        "charging_dock",
        _id(),
        sa.Column(
            "station_id", postgresql.UUID(as_uuid=True), sa.ForeignKey("station.id"), nullable=False
        ),
        sa.Column("code", sa.Text(), nullable=False, unique=True),
        sa.Column("location", _geo("POINT"), nullable=False),
        _created(),
    )
    op.create_index("ix_charging_dock_station_id", "charging_dock", ["station_id"])

    op.create_table(
        "zone",
        _id(),
        sa.Column("name", sa.Text(), nullable=False, unique=True),
        sa.Column("kind", sa.Text(), nullable=False),
        sa.Column("vehicle_type", sa.Text(), nullable=True),
        sa.Column("area", _geo("MULTIPOLYGON"), nullable=False),
        _created(),
        sa.CheckConstraint(check_sql("kind", ZoneKind), name="ck_zone_kind"),
        sa.CheckConstraint(
            check_sql("vehicle_type", VehicleType, nullable=True), name="ck_zone_vehicle_type"
        ),
        sa.CheckConstraint(
            "(kind = 'operating' AND vehicle_type IS NOT NULL) OR kind = 'no_parking'",
            name="ck_zone_operating_type",
        ),
    )
    _gist("zone", "area")

    op.create_table(
        "tariff",
        _id(),
        sa.Column("renter_kind", sa.Text(), nullable=False),
        sa.Column("vehicle_type", sa.Text(), nullable=False),
        sa.Column("unlock_fee", sa.BigInteger(), nullable=False),
        sa.Column("per_minute", sa.BigInteger(), nullable=False),
        sa.Column("per_km", sa.BigInteger(), nullable=False),
        sa.Column("effective_from", sa.DateTime(timezone=True), nullable=False),
        _created(),
        sa.UniqueConstraint("renter_kind", "vehicle_type", "effective_from", name="uq_tariff_key"),
        sa.CheckConstraint(check_sql("renter_kind", RenterKind), name="ck_tariff_renter_kind"),
        sa.CheckConstraint(check_sql("vehicle_type", VehicleType), name="ck_tariff_vehicle_type"),
        sa.CheckConstraint(
            "unlock_fee >= 0 AND per_minute >= 0 AND per_km >= 0", name="ck_tariff_money"
        ),
    )

    op.create_table(
        "vehicle",
        _id(),
        sa.Column("code", sa.Text(), nullable=False, unique=True),
        sa.Column("vehicle_type", sa.Text(), nullable=False),
        sa.Column(
            "campus_id", postgresql.UUID(as_uuid=True), sa.ForeignKey("campus.id"), nullable=False
        ),
        sa.Column(
            "station_id", postgresql.UUID(as_uuid=True), sa.ForeignKey("station.id"), nullable=True
        ),
        sa.Column("qr_token", sa.Text(), nullable=False, unique=True),
        sa.Column("device_code", sa.Text(), nullable=False, unique=True),
        sa.Column("device_secret_hash", sa.Text(), nullable=False),
        sa.Column("is_simulated", sa.Boolean(), nullable=False, server_default=sa.text("false")),
        sa.Column("status", sa.Text(), nullable=False),
        sa.Column("battery_pct", sa.Integer(), nullable=False),
        sa.Column("last_location", _geo("POINT"), nullable=True),
        sa.Column("last_seen_at", sa.DateTime(timezone=True), nullable=True),
        _created("added_at"),
        sa.CheckConstraint(check_sql("vehicle_type", VehicleType), name="ck_vehicle_type"),
        sa.CheckConstraint(check_sql("status", VehicleStatus), name="ck_vehicle_status"),
        sa.CheckConstraint("battery_pct BETWEEN 0 AND 100", name="ck_vehicle_battery"),
        sa.CheckConstraint("device_code ~ '^dev-[a-z0-9]{12}$'", name="ck_vehicle_device_code"),
    )
    _gist("vehicle", "last_location")
    op.create_index("ix_vehicle_campus_id", "vehicle", ["campus_id"])
    op.create_index("ix_vehicle_station_id", "vehicle", ["station_id"])

    # AD-13: dòng Bảng giá đã tới effective_from là bất biến (đổi giá là thêm dòng mới).
    op.execute(
        """
        CREATE FUNCTION tariff_reject_effective() RETURNS trigger LANGUAGE plpgsql AS $$
        BEGIN
            IF OLD.effective_from <= now() THEN
                RAISE EXCEPTION 'tariff % is in effect and immutable: % rejected', OLD.id, TG_OP
                    USING ERRCODE = 'insufficient_privilege';
            END IF;
            RETURN CASE WHEN TG_OP = 'DELETE' THEN OLD ELSE NEW END;
        END;
        $$
        """
    )
    op.execute(
        "CREATE TRIGGER tariff_immutable BEFORE UPDATE OR DELETE ON tariff "
        "FOR EACH ROW EXECUTE FUNCTION tariff_reject_effective()"
    )


def downgrade() -> None:
    for table in ("vehicle", "tariff", "zone", "charging_dock", "station", "campus"):
        op.drop_table(table)
    op.execute("DROP FUNCTION IF EXISTS tariff_reject_effective()")
