// Bảng giá ba Loại xe (mở khóa, mỗi phút, mỗi km) của trang mở đầu mới: bảng chương 7, phần cuộn thường và trang
// tĩnh dùng chung. Kiểu bảng ở landing.css (`.landing .prices`); giá lấy từ API công khai.
import { BOARD_TEXT } from "@/copy/landing";
import { VEHICLE_TYPE_TEXT } from "@/copy/vehicle";
import { formatMoney } from "@/lib/format";
import type { VehicleType } from "@/lib/vehicleDot";
import type { Price } from "@/map/publicData";

export const PRICE_TYPES: readonly VehicleType[] = ["e_scooter", "e_bike", "bike"];

export function PriceTable({
  prices,
  caption,
  label,
}: {
  prices: Partial<Record<VehicleType, Price>>;
  /** Dòng nhỏ trên bảng (bảng chương 7). Không có thì bảng chỉ mang `label` cho trình đọc màn hình. */
  caption?: string;
  label?: string;
}) {
  if (!PRICE_TYPES.some((t) => prices[t])) return null;
  return (
    <table className="prices" aria-label={caption ? undefined : label}>
      {caption ? <caption>{caption}</caption> : null}
      <thead>
        <tr>
          <th scope="col">{BOARD_TEXT.type}</th>
          <th scope="col">{BOARD_TEXT.unlock}</th>
          <th scope="col">{BOARD_TEXT.perMinute}</th>
          <th scope="col">{BOARD_TEXT.perKm}</th>
        </tr>
      </thead>
      <tbody>
        {PRICE_TYPES.flatMap((t) => {
          const p = prices[t];
          return p
            ? [
                <tr key={t}>
                  <th scope="row">
                    <span className="type">
                      <i data-type={t} aria-hidden />
                      {VEHICLE_TYPE_TEXT[t]}
                    </span>
                  </th>
                  <td>{formatMoney(p.unlock)}</td>
                  <td>{formatMoney(p.perMinute)}</td>
                  <td>{formatMoney(p.perKm)}</td>
                </tr>,
              ]
            : [];
        })}
      </tbody>
    </table>
  );
}

/** Bốn bãi Cơ sở N kèm số xe sẵn sàng (thẻ P như ghim bản đồ); bãi hết xe ghi "Hết xe". */
export function BayList({ bays }: { bays: readonly { name: string; available: number }[] }) {
  if (!bays.length) return null;
  return (
    <ul className="bays" aria-label={BOARD_TEXT.baysLabel}>
      {bays.map((b) => (
        <li key={b.name}>
          <span className={b.available === 0 ? "pin zero" : "pin"}>
            <b aria-hidden>P</b>
            {b.available}
            <span className="sr-only"> {BOARD_TEXT.vehicles}</span>
          </span>
          <span>{b.name}</span>
          {b.available === 0 ? <span className="empty">{BOARD_TEXT.empty}</span> : null}
        </li>
      ))}
    </ul>
  );
}

/** Thứ tự bãi Cơ sở N trên bảng (khung đã duyệt): từ ký túc xá lên giảng đường, tòa N1, quảng trường. */
export const BAY_ORDER = [
  "Bãi ký túc xá",
  "Bãi giảng đường",
  "Bãi tòa N1",
  "Bãi quảng trường",
] as const;

/** Số xe sẵn sàng từng bãi Cơ sở N theo thứ tự bảng (API công khai). */
export function campusNBays(
  stations: readonly { campus: string; name: string; available: number }[],
): { name: string; available: number }[] {
  const n = stations.filter((x) => x.campus === "N");
  return BAY_ORDER.flatMap((name) => {
    const s = n.find((x) => x.name === name);
    return s ? [{ name, available: s.available }] : [];
  });
}
