"""Story 11.7: bảng behavior_cluster, cluster_member (D17), API Nhóm hành vi (Quản trị viên)."""

from collections import Counter
from collections.abc import Iterator
from datetime import date
from pathlib import Path

import pytest
from sqlalchemy import select

from app.core.audit import AuditLog
from app.core.config import get_settings
from app.core.enums import UserRole
from app.ml import manual
from app.ml.factors import CLUSTER_FEATURE_LABELS
from app.ml.features import CLUSTER_FEATURES
from app.ml.history_models import HistRenter
from app.ml.models.cluster import MAIN_PERSONAS
from app.ml.results import BehaviorCluster, ClusterMember
from app.ml.runner import run_model, shutdown_executor
from app.seed.catalog import seed_all
from app.seed.history import DEFAULT_SEED, History, generate
from app.seed.history_db import write_history
from tests.authutil import bearer, client_for, make_user

KEY = "k" * 64
WEEK51 = "ml.cluster.run:2026-W51"
WEEK52 = "ml.cluster.run:2026-W52"


@pytest.fixture(scope="module")
def history() -> History:
    return generate("ml", DEFAULT_SEED, date(2026, 12, 14))


@pytest.fixture(scope="module", autouse=True)
def _pool() -> Iterator[None]:
    yield
    shutdown_executor()


@pytest.fixture
def models_dir(tmp_path: Path, monkeypatch: pytest.MonkeyPatch) -> Iterator[Path]:
    monkeypatch.setenv("ML_MODELS_DIR", str(tmp_path))
    get_settings.cache_clear()
    yield tmp_path
    get_settings.cache_clear()


def test_nhan_cluster_khop_dac_trung() -> None:
    assert list(CLUSTER_FEATURE_LABELS) == list(CLUSTER_FEATURES)


def test_nhom_hanh_vi_tong_hop_doi_ten_va_chi_quan_tri_vien(
    run_db, history: History, models_dir: Path
) -> None:
    async def go(sm):
        await seed_all(sm, KEY)
        async with sm() as s, s.begin():
            await write_history(s, history)
        first = await run_model("cluster", run_id=WEEK51, trigger="schedule", sessionmaker=sm)
        admin = await make_user(sm, "admin@ueh.edu.vn", UserRole.ADMIN)
        operator = await make_user(sm, "ops@ueh.edu.vn", UserRole.OPERATOR)
        out: dict = {"first": first}
        async with client_for(sm) as c:
            base = "/api/v1/staff/behavior-clusters"
            out["ops"] = [
                (await c.get(base, headers=bearer(operator))).status_code,
                (await c.post(f"{base}/runs", headers=bearer(operator))).status_code,
            ]
            out["listed"] = listed = await c.get(base, headers=bearer(admin))
            groups = listed.json()["groups"]
            weekend = next(g for g in groups if g["suggested_name"] == "Dùng cuối tuần")
            short = next(g for g in groups if g["suggested_name"] == "Đi ngắn trong khuôn viên")
            url = f"{base}/{weekend['id']}"
            out["ops"].append(
                (await c.patch(url, json={"name": "x"}, headers=bearer(operator))).status_code
            )
            patch = {
                "renamed": {"name": "  Sinh viên đi chơi  "},
                "blank": {"name": "   "},
                "reserved": {"name": "khác"},
            }
            for key, body in patch.items():
                out[key] = await c.patch(url, json=body, headers=bearer(admin))
            out["reset"] = await c.patch(
                f"{base}/{short['id']}", json={"name": "Tạm"}, headers=bearer(admin)
            )
            out["reset2"] = await c.patch(
                f"{base}/{short['id']}", json={"name": None}, headers=bearer(admin)
            )
            out["missing"] = await c.patch(
                f"{base}/00000000-0000-0000-0000-000000000000",
                json={"name": "x"},
                headers=bearer(admin),
            )
            out["after"] = await c.get(base, headers=bearer(admin))
            # Job tuần sau: tên đã đặt mang sang nhóm cùng tên gợi ý.
            out["second"] = await run_model(
                "cluster", run_id=WEEK52, trigger="schedule", sessionmaker=sm
            )
            out["next_week"] = await c.get(base, headers=bearer(admin))
            out["stale"] = await c.patch(url, json={"name": "y"}, headers=bearer(admin))
            out["rerun"] = await c.post(f"{base}/runs", headers=bearer(admin))
            await manual.wait("cluster")
        async with sm() as s:
            out["renters"] = list((await s.execute(select(HistRenter.id, HistRenter.code))).all())
            out["persona"] = dict(
                (await s.execute(select(HistRenter.id, HistRenter.persona))).all()
            )
            out["members"] = list(
                (
                    await s.execute(
                        select(ClusterMember.renter_id, BehaviorCluster.suggested_name)
                        .join(BehaviorCluster, BehaviorCluster.id == ClusterMember.cluster_id)
                        .where(BehaviorCluster.run_id == WEEK52)
                    )
                ).all()
            )
            out["member_runs"] = set(
                (
                    await s.execute(
                        select(BehaviorCluster.run_id).join(
                            ClusterMember, ClusterMember.cluster_id == BehaviorCluster.id
                        )
                    )
                ).scalars()
            )
            out["logs"] = list(
                (
                    await s.execute(
                        select(AuditLog).where(AuditLog.action == "behavior_cluster.rename")
                    )
                ).scalars()
            )
        return out

    out = run_db(go)
    assert out["first"].status == out["second"].status == "succeeded"
    assert out["ops"] == [403, 403, 403]

    listed = out["listed"]
    body = listed.json()
    assert body["run_id"] == WEEK51
    groups = body["groups"]
    assert all(g["size"] >= 5 for g in groups)
    names = [g["suggested_name"] for g in groups]
    assert len(names) == len(set(names))  # tên gợi ý duy nhất trong một lần chạy
    assert set(MAIN_PERSONAS.values()) <= set(names)
    # Độ khớp với kiểu người thuê đã biết, lấy từ metrics của lần chạy đang hiện.
    checks = {c["name"]: c for c in body["checks"]}
    assert set(checks) == set(MAIN_PERSONAS.values())
    assert all(0 <= c["share"] <= 1 and isinstance(c["passed"], bool) for c in checks.values())
    # Kiểu 3 người gài sẵn ở story 11.1 rơi vào nhóm nhỏ, gộp thành "Khác"; dưới 5 người thì
    # không lộ tâm cụm của nhóm nhỏ đó.
    other = body["other"]
    assert other is not None and other["name"] == "Khác" and other["size"] < 5
    assert other["centroid"] is None
    assert body["renters"] == sum(g["size"] for g in groups) + other["size"]
    assert abs(sum(g["share"] for g in groups) + other["share"] - 1) < 1e-3
    for g in groups:
        assert [f["code"] for f in g["centroid"]] == list(CLUSTER_FEATURES)
    # Không trả tên hay mã Người thuê, kể cả trong phản hồi đổi tên.
    for text in (listed.text, out["renamed"].text, out["next_week"].text):
        assert not any(str(rid) in text or code in text for rid, code in out["renters"])

    renamed = out["renamed"]
    assert renamed.status_code == 200, renamed.text
    assert renamed.json()["name"] == "Sinh viên đi chơi" and renamed.json()["renamed"] is True
    for key in ("blank", "reserved"):
        assert out[key].status_code == 422
        assert out[key].json()["error"]["details"]["fields"][0]["loc"] == [
            "body",
            "name",
        ]
    assert out["missing"].status_code == 404
    assert out["reset2"].json()["renamed"] is False
    after = {g["suggested_name"]: g["name"] for g in out["after"].json()["groups"]}
    assert after["Dùng cuối tuần"] == "Sinh viên đi chơi"
    assert after["Đi ngắn trong khuôn viên"] == "Đi ngắn trong khuôn viên"
    logs = out["logs"]
    assert sorted((x.new_value["name"] or "") for x in logs) == ["", "Sinh viên đi chơi", "Tạm"]
    assert {x.new_value["run_id"] for x in logs} == {WEEK51}

    week52 = out["next_week"].json()
    assert week52["run_id"] == WEEK52
    carried = {g["suggested_name"]: g["name"] for g in week52["groups"]}
    assert carried["Dùng cuối tuần"] == "Sinh viên đi chơi"
    assert carried["Đi ngắn trong khuôn viên"] == "Đi ngắn trong khuôn viên"
    # Trang mở từ tuần trước: đổi tên nhóm cũ bị từ chối thay vì mất lặng lẽ.
    assert out["stale"].status_code == 409
    assert out["stale"].json()["error"]["code"] == "BEHAVIOR_CLUSTER_STALE"
    assert out["rerun"].status_code == 202
    # Thành viên chỉ giữ cho hai lần chạy gần nhất.
    assert WEEK51 not in out["member_runs"]

    # Ba kiểu chính ở ba nhóm khác nhau, mỗi nhóm chứa ≥ 80% người của kiểu đó, tên khớp kiểu.
    by_persona: dict[str, Counter] = {}
    for rid, name in out["members"]:
        by_persona.setdefault(out["persona"][rid], Counter())[name] += 1
    majority = {}
    for p, expected in MAIN_PERSONAS.items():
        name, n = by_persona[p].most_common(1)[0]
        assert n / sum(by_persona[p].values()) >= 0.8
        assert name == expected
        majority[p] = name
    assert len(set(majority.values())) == 3


def test_chua_chay_thi_rong(run_db) -> None:
    async def go(sm):
        admin = await make_user(sm, "admin@ueh.edu.vn", UserRole.ADMIN)
        async with client_for(sm) as c:
            return (await c.get("/api/v1/staff/behavior-clusters", headers=bearer(admin))).json()

    body = run_db(go)
    assert body["run_id"] is None and body["groups"] == [] and body["other"] is None
    assert body["checks"] == []


def test_ten_goi_y_nhom_it_khi_thue() -> None:
    import pandas as pd

    from app.ml.models.cluster import suggest_name

    base = {
        "inter_campus_share": 0.05,
        "avg_distance_km": 1.0,
        "avg_duration_min": 6.0,
        "peak_share": 0.5,
        "weekend_share": 0.08,
    }
    assert suggest_name(pd.Series({**base, "active_days": 4.25})) == "Ít khi thuê"
    often = {**base, "active_days": 20, "peak_share": 0.3}
    assert suggest_name(pd.Series(often)) == "Đi ngắn trong khuôn viên"
    # Kiểu đã biết đứng trước: liên cơ sở, cuối tuần không bị đổi thành "Ít khi thuê".
    assert (
        suggest_name(pd.Series({**base, "weekend_share": 0.9, "active_days": 4}))
        == "Đi ngắn cuối tuần"
    )


def test_ten_goi_y_phu_het_moi_tam_cum() -> None:
    import itertools

    import pandas as pd

    from app.ml.models.cluster import suggest_name

    def name(inter, peak, weekend, days, km):  # noqa: ANN001, ANN202
        return suggest_name(
            pd.Series(
                {
                    "inter_campus_share": inter,
                    "peak_share": peak,
                    "weekend_share": weekend,
                    "active_days": days,
                    "avg_distance_km": km,
                }
            )
        )

    # Khách đi đều 26 ngày giờ cao điểm từng bị gọi là "Đi lẻ tẻ".
    assert name(0, 0.9, 0, 26, 4) == "Đi quãng vừa giờ cao điểm"
    assert name(0, 0.9, 0, 26, 0.5) == "Đi ngắn giờ cao điểm"
    assert name(0.6, 0.1, 0.8, 8, 10) == "Đi liên cơ sở cuối tuần"
    shares = [0, 0.2, 0.4, 0.5, 0.8, 1]
    grid = itertools.product(shares, shares, shares, [1, 6, 7, 20, 30], [0.3, 1.5, 4, 12, 20])
    for inter, peak, weekend, days, km in grid:
        got = name(inter, peak, weekend, days, km)
        assert ("liên cơ sở" in got) == (inter >= 0.5)
        assert ("cuối tuần" in got) == (weekend >= 0.5)
        if "ngoài giờ cao điểm" in got:
            assert peak < 0.5
        elif "giờ cao điểm" in got:
            assert peak >= 0.5


def test_hai_nhom_trung_ten_thi_them_diem_khac_nhau() -> None:
    import pandas as pd

    from app.ml.features import CLUSTER_FEATURES
    from app.ml.models.cluster import unique_names

    rows = [
        [0, 0.5, 4, 0.1, 0, 20, 30],
        [0, 0.6, 4, 0.1, 0, 9, 10],
        [0, 1.4, 4, 0.1, 0, 20, 8],
        [0, 0.5, 4, 0.1, 0, 20, 5],
    ]
    centers = pd.DataFrame(rows, columns=[*CLUSTER_FEATURES, "size"])
    centers["name"] = "Đi ngắn trong khuôn viên"
    # Cột theo thứ tự CLUSTER_FEATURES: liên cơ sở, km, phút, cao điểm, cuối tuần, số ngày.
    spread = pd.Series([0.4, 1.0, 10.0, 0.3, 0.3, 5.0], index=list(CLUSTER_FEATURES))
    names = unique_names(centers, spread)
    assert names[0] == "Đi ngắn trong khuôn viên"
    assert names[1] == "Đi ngắn trong khuôn viên, đi thưa hơn"
    assert names[2] == "Đi ngắn trong khuôn viên, quãng dài hơn"
    assert len(set(names.values())) == 4  # giống hệt nhau thì đánh số
