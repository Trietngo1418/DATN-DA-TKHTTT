import { useState } from "react";
import { BadgeCount } from "@/components/BadgeCount";
import { Button } from "@/components/Button";
import { FilterChips } from "@/components/FilterChips";
import { Icon } from "@/components/Icon";
import { MoneyFigure } from "@/components/MoneyFigure";
import { SegmentedToggle } from "@/components/SegmentedToggle";
import { StatusChip } from "@/components/StatusChip";
import { Tag } from "@/components/Tag";
import { VEHICLE_STATUSES, VEHICLE_TYPES, VehicleDot } from "@/components/VehicleDot";
import { DEV_TEXT as T } from "@/copy/dev";
import { VEHICLE_STATUS_TEXT, VEHICLE_TYPE_TEXT } from "@/copy/vehicle";
import { formatFareBreakdown } from "@/lib/format";
import { cn } from "@/lib/utils";
import { DevShell, Section } from "./DevShell";
import { OverlaySections } from "./OverlayDemo";

const COUNTS = { e_scooter: 26, e_bike: 14, bike: 10 } as const;

function DotGrid({ mode, onCard }: { mode: "admin" | "renter"; onCard: boolean }) {
  const statuses = mode === "renter" ? (["available"] as const) : VEHICLE_STATUSES;
  return (
    <div
      className={cn(
        "overflow-x-auto",
        // Trên thẻ: đặt bảng thẳng lên thẻ (không thẻ lồng thẻ). Nền bản đồ: hộp bo lg.
        onCard ? "py-4" : "rounded-lg bg-map-base p-4",
      )}
    >
      <table className="border-separate border-spacing-x-4 border-spacing-y-3">
        <thead>
          <tr>
            <th />
            {VEHICLE_TYPES.map((t) => (
              <th
                key={t}
                className="whitespace-nowrap text-left font-mono text-label-mono-sm font-normal text-ink-tertiary"
              >
                {VEHICLE_TYPE_TEXT[t]}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {statuses.map((s) => (
            <tr key={s}>
              <th className="whitespace-nowrap pr-2 text-left text-body-sm font-normal text-ink-secondary">
                {VEHICLE_STATUS_TEXT[s]}
              </th>
              {VEHICLE_TYPES.map((t) => (
                <td key={t}>
                  <VehicleDot
                    vehicleType={t}
                    status={s}
                    mode={mode}
                    onCard={onCard}
                    size={24}
                    label={`${VEHICLE_TYPE_TEXT[t]}, ${VEHICLE_STATUS_TEXT[s]}`}
                  />
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

export default function Components() {
  const [filter, setFilter] = useState("all");
  const [range, setRange] = useState<string>(T.segments[0]);
  const total = COUNTS.e_scooter + COUNTS.e_bike + COUNTS.bike;
  return (
    <DevShell title={T.componentsTitle}>
      <p className="mb-6 text-body-md text-ink-secondary">{T.sections.focus}</p>

      <Section title={T.sections.buttons}>
        <div className="flex flex-wrap items-center gap-4">
          <Button>
            <Icon name="lock" size={18} />
            {T.buttons.primary}
          </Button>
          <Button variant="ghost">{T.buttons.ghost}</Button>
          <Button variant="text">{T.buttons.text}</Button>
          <Button variant="danger">{T.buttons.danger}</Button>
          <Button disabled>{T.buttons.disabled}</Button>
        </div>
        {/* Cùng bộ nút trên nền canvas để thấy vòng tập trung trên nền xám. */}
        <div className="mt-6 flex flex-wrap items-center gap-4 rounded-lg bg-canvas p-4">
          <Button>{T.buttons.primary}</Button>
          <Button variant="ghost">{T.buttons.ghost}</Button>
          <Button variant="text">{T.buttons.text}</Button>
        </div>
      </Section>

      <Section title={T.sections.tags}>
        <div className="flex flex-wrap items-center gap-3">
          <Tag>{T.tags.mint}</Tag>
          {VEHICLE_STATUSES.map((s) => (
            <StatusChip key={s} status={s}>
              {VEHICLE_STATUS_TEXT[s]}
            </StatusChip>
          ))}
          <StatusChip tone="overdue">{T.tags.overdue}</StatusChip>
          <span className="relative inline-flex size-11 items-center justify-center rounded-full bg-mist">
            <Icon name="bell" />
            <BadgeCount
              count={3}
              label={T.tags.badgeLabel}
              className="absolute -top-0.5 -right-0.5"
            />
          </span>
          <span className="relative inline-flex size-11 items-center justify-center rounded-full bg-mist">
            <Icon name="bell" />
            <BadgeCount
              count={120}
              label={T.tags.badgeLabel}
              className="absolute -top-0.5 -right-2"
            />
          </span>
        </div>
      </Section>

      <Section title={T.sections.filters}>
        <div className="flex flex-col gap-6">
          <FilterChips
            label={T.filterLabel}
            value={filter}
            onValueChange={setFilter}
            options={[
              { value: "all", label: T.all, count: total },
              ...VEHICLE_TYPES.map((t) => ({
                value: t,
                label: VEHICLE_TYPE_TEXT[t],
                count: COUNTS[t],
              })),
            ]}
          />
          <div className="rounded-lg bg-canvas p-4">
            <SegmentedToggle
              label={T.segmentLabel}
              value={range}
              onValueChange={setRange}
              options={T.segments.map((s) => ({ value: s, label: s }))}
            />
          </div>
        </div>
      </Section>

      <Section title={T.sections.money}>
        <MoneyFigure
          label={T.moneyLabel}
          amount={10_500}
          breakdown={formatFareBreakdown({
            unlockFee: 2000,
            minuteFee: 6000,
            minutes: 12,
            distanceFee: 2500,
            meters: 2500,
          })}
        />
      </Section>

      <Section title={T.sections.dots}>
        <div className="grid gap-6 lg:grid-cols-3 [&>*]:min-w-0">
          <div>
            <p className="mb-3 text-body-sm text-ink-secondary">{T.sections.dotsAdmin}</p>
            <DotGrid mode="admin" onCard={false} />
          </div>
          <div>
            <p className="mb-3 text-body-sm text-ink-secondary">{T.sections.dotsAdminCard}</p>
            <DotGrid mode="admin" onCard />
          </div>
          <div>
            <p className="mb-3 text-body-sm text-ink-secondary">{T.sections.dotsRenter}</p>
            <DotGrid mode="renter" onCard={false} />
          </div>
        </div>
      </Section>

      <OverlaySections />
    </DevShell>
  );
}
