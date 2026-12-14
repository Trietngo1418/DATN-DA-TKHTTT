"""Tệp Excel Chuyến và doanh thu (FR-37). Gọi trong threadpool: openpyxl chạy đồng bộ."""

from io import BytesIO
from zoneinfo import ZoneInfo

from openpyxl import Workbook
from openpyxl.styles import Font

from app.modules.reports.revenue import Revenue, TripRow

TZ = ZoneInfo("Asia/Ho_Chi_Minh")
TYPE_NAMES = {"e_scooter": "Scooter điện", "e_bike": "Xe đạp điện", "bike": "Xe đạp"}
MONEY = '#,##0" đ"'


def _local(dt):  # noqa: ANN001, ANN202
    return dt.astimezone(TZ).replace(tzinfo=None)


def build(report: Revenue, trips: list[TripRow]) -> bytes:
    wb = Workbook()
    ws = wb.active
    ws.title = "Chuyến"
    head = [
        "Mã chuyến",
        "Mã xe",
        "Loại xe",
        "Người thuê",
        "Bắt đầu",
        "Kết thúc",
        "Phút tính cước",
        "Mét tính cước",
        "Km theo đường app vẽ",
        "Cước (đồng)",
        "Đã hoàn (đồng)",
    ]
    ws.append(head)
    for c in ws[1]:
        c.font = Font(bold=True)
    for t in trips:
        ws.append(
            [
                t.trip_id,
                t.vehicle_code,
                TYPE_NAMES.get(t.vehicle_type, t.vehicle_type),
                t.renter_email,
                _local(t.started_at),
                _local(t.ended_at),
                t.billed_minutes,
                t.billed_m,
                "Có" if t.by_route else "Không",
                t.fare,
                t.refunded,
            ]
        )
    for row in ws.iter_rows(min_row=2, min_col=5, max_col=6):
        for c in row:
            c.number_format = "dd/mm/yyyy hh:mm"
    for row in ws.iter_rows(min_row=2, min_col=10, max_col=11):
        for c in row:
            c.number_format = MONEY
    for col, width in zip("ABCDEFGHIJK", (38, 9, 13, 30, 17, 17, 9, 9, 10, 13, 13), strict=True):
        ws.column_dimensions[col].width = width
    ws.freeze_panes = "A2"

    rs = wb.create_sheet("Doanh thu")
    types = [line.vehicle_type for line in report.by_type]
    rs.append(["Ngày", *[TYPE_NAMES.get(t, t) for t in types], "Tổng sau hoàn"])
    for c in rs[1]:
        c.font = Font(bold=True)
    for d in report.days:
        rs.append([d.day, *[d.by_type.get(t, 0) for t in types], d.total])
    rs.append([])
    for label, value in (
        ("Tổng Cước", report.fares),
        ("Tổng tiền hoàn", report.refunds),
        ("Doanh thu sau hoàn", report.total),
        ("Kỳ trước", report.previous_total),
    ):
        rs.append([label, value])
        rs.cell(rs.max_row, 1).font = Font(bold=True)
    for row in rs.iter_rows(min_row=2, min_col=2):
        for c in row:
            if isinstance(c.value, int):
                c.number_format = MONEY
    for row in rs.iter_rows(min_row=2, max_col=1):
        for c in row:
            c.number_format = "dd/mm/yyyy"
    rs.column_dimensions["A"].width = 20
    for i in range(len(types) + 1):
        rs.column_dimensions[chr(ord("B") + i)].width = 15

    buf = BytesIO()
    wb.save(buf)
    return buf.getvalue()
