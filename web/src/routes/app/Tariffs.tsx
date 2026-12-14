// Màn Bảng giá (NT-04, story 4.5): phí mở khóa, giá mỗi phút, mỗi km của ba Loại xe theo loại
// Người thuê, từ API công khai nên Khách cũng xem được. Người thuê đã đăng nhập thấy nhóm giá của
// loại mình lên trước. Câu nhắc số dư tối thiểu để mở khóa luôn ở cuối.
import { useMemo } from "react";
import { useSession } from "@/api/account";
import { usePublicTariffs } from "@/api/queries";
import { Button } from "@/components/Button";
import { Tag } from "@/components/Tag";
import { VehicleDot } from "@/components/VehicleDot";
import { RENTER_KIND_SHORT_TEXT, TARIFFS_TEXT as T } from "@/copy/renter";
import { VEHICLE_TYPE_TEXT } from "@/copy/vehicle";
import { formatMoney } from "@/lib/format";
import { kindOrder } from "@/lib/tariffs";
import { cn } from "@/lib/utils";
import { VEHICLE_TYPES } from "@/lib/vehicleDot";
import { pricesFor } from "@/map/publicData";
import { AppPage } from "./AppPage";

export default function Tariffs() {
  const session = useSession();
  const tariffs = usePublicTariffs();
  const own = session.data?.role === "renter" ? session.data.renter_kind : null;
  const groups = useMemo(() => {
    const items = tariffs.data?.items ?? [];
    return kindOrder(own).map((kind) => ({ kind, prices: pricesFor(items, kind) }));
  }, [tariffs.data, own]);

  return (
    <AppPage
      documentTitle={T.documentTitle}
      headline={T.headline}
      lede={T.lede}
      back={{ to: "/app", label: T.back }}
    >
      {tariffs.isPending ? (
        <p role="status" className="m-0 text-body-lg text-ink-secondary">
          {T.loading}
        </p>
      ) : tariffs.isError ? (
        <div role="alert" className="flex flex-col items-start gap-3">
          <p className="m-0 text-body-lg text-ink">{T.error}</p>
          <Button variant="ghost" size="md" onClick={() => tariffs.refetch()}>
            {T.retry}
          </Button>
        </div>
      ) : (
        <div className="flex flex-col gap-8">
          {groups.map(({ kind, prices }) => (
            <section
              key={kind}
              aria-labelledby={`gia-${kind}`}
              className={cn(kind === own && "-mx-4 rounded-xl bg-mist p-4")}
            >
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h2
                  id={`gia-${kind}`}
                  className="m-0 font-mono text-label-mono uppercase text-ink-tertiary"
                >
                  {RENTER_KIND_SHORT_TEXT[kind]}
                </h2>
                {kind === own ? <Tag className="px-3 py-1">{T.yours}</Tag> : null}
              </div>
              <ul className="m-0 mt-2 list-none p-0">
                {VEHICLE_TYPES.map((type) => {
                  const p = prices[type];
                  return (
                    <li
                      key={type}
                      className="flex items-start gap-3 border-line border-t py-3 first:border-t-0"
                    >
                      <span className="mt-0.5 shrink-0">
                        <VehicleDot vehicleType={type} mode="renter" size={22} />
                      </span>
                      <span className="min-w-0 flex-1 text-body-lg font-medium text-ink">
                        {VEHICLE_TYPE_TEXT[type]}
                      </span>
                      <span className="num text-right text-body-lg">
                        {p ? (
                          <>
                            <span className="block font-medium text-ink">
                              {T.unlock(formatMoney(p.unlock))}
                            </span>
                            <span className="block text-body-md text-ink-secondary">
                              {T.rate(formatMoney(p.perMinute), formatMoney(p.perKm))}
                            </span>
                          </>
                        ) : (
                          <span className="text-ink-tertiary">{T.missing}</span>
                        )}
                      </span>
                    </li>
                  );
                })}
              </ul>
            </section>
          ))}
          <div className="flex flex-col gap-1 border-line border-t pt-5">
            <p className="m-0 text-body-lg font-medium text-ink">{T.minBalance}</p>
            <p className="m-0 text-body-md text-ink-secondary">{T.charged}</p>
          </div>
        </div>
      )}
    </AppPage>
  );
}
