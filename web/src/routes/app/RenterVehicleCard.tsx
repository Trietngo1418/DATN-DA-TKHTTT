// Thẻ xe của Người thuê (audit 21/12, R2 và C1): cao vừa nội dung, khoảng 40% màn điện thoại. Đầu thẻ
// là ảnh 3D nhỏ cạnh mã xe (danh tính, chữ display duy nhất của thẻ), dưới mã là loại xe và tên bãi.
// Pin và giá mỗi thứ một dòng, không kiểu bảng nhãn và giá trị. Đáy thẻ là phần nút do nơi dùng truyền
// vào (hai nút viền rồi một nút tô đầy), đứng yên ở đáy khi phần trên phải cuộn. Xe chưa cho thuê
// được thì ảnh và số mờ đi, lý do nằm trong ô nền mist. Thẻ của Khách vẫn là `map/VehicleCard`.
import type { ReactNode } from "react";
import { Icon } from "@/components/Icon";
import { CARD_TEXT as T } from "@/copy/map";
import { VEHICLE_TYPE_TEXT } from "@/copy/vehicle";
import { formatMoney, formatNumber } from "@/lib/format";
import { cn } from "@/lib/utils";
import type { Price, VehicleInfo } from "@/map/publicData";

export function RenterVehicleCard({
  vehicle,
  price,
  onClose,
  visual,
  muted = false,
  note,
  extra,
  footer,
  className,
}: {
  vehicle: VehicleInfo;
  price?: Price;
  onClose: () => void;
  /** Ảnh xe nhỏ cạnh mã xe (khung 3D 80px). */
  visual?: ReactNode;
  /** Xe chưa thuê được: ảnh xám, số nhạt, để khác hẳn xe sẵn sàng. */
  muted?: boolean;
  /** Ô ghi chú dưới dòng giá (lý do chưa cho thuê, lỗi nhẹ, giờ giữ còn lại, lỗi giữ xe). */
  note?: ReactNode;
  /** Lối phụ cuối phần cuộn (dòng điều hướng báo hỏng). */
  extra?: ReactNode;
  /** Các nút ở đáy thẻ. */
  footer: ReactNode;
  className?: string;
}) {
  const range =
    vehicle.rangeM == null
      ? null
      : vehicle.rangeM < 1000
        ? `${formatNumber(vehicle.rangeM)} m`
        : `${formatNumber(vehicle.rangeM / 1000)} km`;
  return (
    <section
      aria-label={T.label(vehicle.code)}
      className={cn("relative flex min-h-0 flex-col rounded-xl bg-card text-ink", className)}
    >
      {/* Nút đóng nằm ở góc thẻ, không lấy chỗ của cột mã xe và tên bãi. */}
      <button
        type="button"
        onClick={onClose}
        aria-label={T.close}
        className="absolute top-2 right-2 z-10 inline-flex size-11 cursor-pointer items-center justify-center rounded-full text-ink-secondary hover:bg-mist hover:text-ink"
      >
        <Icon name="x" size={20} />
      </button>
      <div className="flex min-h-0 flex-col gap-4 overflow-y-auto px-card pt-card pb-2">
        <header className="flex items-center gap-4">
          <div
            className={cn(
              "size-[72px] shrink-0 overflow-hidden rounded-lg min-[390px]:size-20",
              muted && "opacity-60 grayscale",
            )}
          >
            {visual}
          </div>
          <div className="min-w-0 flex-1">
            <h2 className="m-0 font-display-type text-[48px] uppercase leading-none text-ink">
              {vehicle.code}
            </h2>
            <p className="m-0 mt-1.5 text-body-md text-ink-secondary">
              {VEHICLE_TYPE_TEXT[vehicle.vehicleType]}
              {/* Tên bãi không gãy giữa chừng: chật thì xuống dòng sau dấu "·". */}
              {vehicle.stationName ? (
                <>
                  {" · "}
                  <span className="whitespace-nowrap">{vehicle.stationName}</span>
                </>
              ) : null}
            </p>
          </div>
        </header>
        <div className={cn("flex flex-col gap-1", muted && "text-ink-secondary")}>
          {vehicle.batteryPct != null ? (
            <p className="num m-0 text-body-lg font-semibold">
              {T.batteryValue(vehicle.batteryPct, range)}
            </p>
          ) : null}
          <p className="num m-0 text-body-md text-ink-secondary">
            {price
              ? `${T.priceUnlock(formatMoney(price.unlock))} · ${T.priceRate(
                  formatMoney(price.perMinute),
                  formatMoney(price.perKm),
                )}`
              : T.priceMissing}
          </p>
        </div>
        {note}
        {/* Lối phụ (dòng điều hướng có đường kẻ trên) ở cuối phần cuộn. */}
        {extra}
      </div>
      <div className="flex shrink-0 flex-col gap-2 px-card pt-1 pb-[calc(24px+env(safe-area-inset-bottom))] md:pb-card">
        {footer}
      </div>
    </section>
  );
}
