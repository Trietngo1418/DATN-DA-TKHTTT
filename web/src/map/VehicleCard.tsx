// Thẻ xe cho Khách (màn NT-02 của app-flow, phần Khách của story 4.4): mã xe và Loại xe, pin và quãng còn đi
// (xe điện), bãi đang đỗ, giá trước nút, nút chính "Đăng nhập để thuê xe". Thẻ trắng phẳng bo 24 (Standard Card),
// nút đen đặc bo 8 (Filled Dark Button). Nơi dùng đặt vị trí: bảng trượt từ đáy trên điện thoại, bảng nổi bên phải
// trên laptop. Dùng chung cho nhịp 6 của trang mở đầu và bản đồ xe `/app`.
import type { ReactNode } from "react";
import { Link } from "react-router";
import { Button } from "@/components/Button";
import { Icon } from "@/components/Icon";
import { VehicleDot } from "@/components/VehicleDot";
import { CARD_TEXT as T } from "@/copy/map";
import { VEHICLE_TYPE_TEXT } from "@/copy/vehicle";
import { formatMoney, formatNumber } from "@/lib/format";
import { cn } from "@/lib/utils";
import type { Price, VehicleInfo } from "./publicData";

export function VehicleCard({
  vehicle,
  price,
  onClose,
  className,
  priceLabel = T.price,
  priceLink,
  note,
  actions,
  signInTo = "/app/dang-nhap",
  visual,
}: {
  vehicle: VehicleInfo;
  price?: Price;
  onClose: () => void;
  className?: string;
  // Các tùy chọn dưới đây cho bản Người thuê của bản đồ `/app` (story 4.5); bỏ trống thì như thẻ của Khách.
  /** Nhãn dòng giá, ví dụ "Giá giảng viên, nhân viên" theo loại Người thuê. */
  priceLabel?: string;
  /** Lối nhỏ dưới dòng giá, ví dụ liên kết tới màn Bảng giá. */
  priceLink?: ReactNode;
  /** Dòng ghi chú trên nút, ví dụ xe mở từ QR nhưng chưa thuê được. */
  note?: ReactNode;
  /** Nút của Người thuê (giữ xe, mở khóa) thay cho nút "Đăng nhập để thuê xe". */
  actions?: ReactNode;
  /** Đích của nút đăng nhập (giữ đường quay lại, ví dụ link QR). */
  signInTo?: string;
  /** Hình xe dưới tiêu đề (điểm nhấn 3D của app, story 13.7); bỏ trống thì không có. */
  visual?: ReactNode;
}) {
  return (
    <section
      aria-label={T.label(vehicle.code)}
      className={cn("flex flex-col gap-4 rounded-xl bg-card p-card text-ink", className)}
    >
      <header className="flex items-start gap-3">
        <span className="mt-0.5 shrink-0">
          <VehicleDot vehicleType={vehicle.vehicleType} mode="renter" size={28} />
        </span>
        <div className="min-w-0 flex-1">
          <h2 className="font-display-type text-[28px] uppercase leading-[1.04] text-ink">
            {vehicle.code}
          </h2>
          <p className="font-mono text-label-mono uppercase text-ink-tertiary">
            {VEHICLE_TYPE_TEXT[vehicle.vehicleType]}
          </p>
        </div>
        <button
          type="button"
          onClick={onClose}
          aria-label={T.close}
          className="-mt-2 -mr-2 inline-flex size-11 cursor-pointer items-center justify-center rounded-full text-ink-secondary hover:bg-mist hover:text-ink"
        >
          <Icon name="x" size={20} />
        </button>
      </header>
      {visual}
      <dl className="grid gap-2 text-body-lg">
        {vehicle.batteryPct != null ? (
          <div className="flex justify-between gap-4">
            <dt className="text-ink-secondary">{T.battery}</dt>
            <dd className="num font-medium">
              {T.batteryValue(
                vehicle.batteryPct,
                vehicle.rangeM == null
                  ? null
                  : vehicle.rangeM < 1000
                    ? `${formatNumber(vehicle.rangeM)} m`
                    : `${formatNumber(vehicle.rangeM / 1000)} km`,
              )}
            </dd>
          </div>
        ) : null}
        {vehicle.stationName ? (
          <div className="flex justify-between gap-4">
            <dt className="text-ink-secondary">{T.where}</dt>
            <dd className="font-medium">{vehicle.stationName}</dd>
          </div>
        ) : null}
        <div className="flex justify-between gap-4">
          <dt className="shrink-0 text-ink-secondary">{priceLabel}</dt>
          <dd className="num text-right font-medium">
            {price ? (
              <>
                <span className="block">{T.priceUnlock(formatMoney(price.unlock))}</span>
                <span className="block text-ink-secondary">
                  {T.priceRate(formatMoney(price.perMinute), formatMoney(price.perKm))}
                </span>
              </>
            ) : (
              T.priceMissing
            )}
          </dd>
        </div>
      </dl>
      {priceLink ? <div className="-mt-2 flex justify-end">{priceLink}</div> : null}
      {note}
      {actions ?? (
        <Button asChild className="w-full">
          <Link to={signInTo}>{T.signIn}</Link>
        </Button>
      )}
    </section>
  );
}
