import { useEffect, useState } from "react";
import { ApiError } from "@/api/client";
import { useHealth } from "@/api/queries";
import { DisplayText } from "@/components/DisplayText";
import { ICON_NAMES, Icon } from "@/components/Icon";
import { DEV_TEXT as T } from "@/copy/dev";
import { errorText } from "@/copy/errors";
import {
  formatDistance,
  formatFareBreakdown,
  formatMoney,
  formatMoneyShort,
  formatPercent,
  formatRatio,
  formatTime,
  formatWait,
  formatWalkDistance,
} from "@/lib/format";
import { DevShell, Section } from "./DevShell";

const ICON_TEXT: Record<(typeof ICON_NAMES)[number], string> = {
  bell: "chuông",
  flash: "đèn pin",
  x: "đóng",
  back: "quay lại",
  chev: "mũi tên phải",
  down: "mũi tên xuống",
  star: "sao",
  check: "dấu kiểm",
  locate: "định vị",
  plus: "cộng",
  minus: "trừ",
  rotate: "xoay",
  alert: "cảnh báo",
  lock: "khóa",
  search: "tìm",
  pin: "ghim",
  clock: "đồng hồ",
  wallet: "ví",
  user: "người",
  scan: "quét mã",
};

const SWATCHES = [
  "canvas",
  "card",
  "mist",
  "ink",
  "ink-secondary",
  "ink-tertiary",
  "line",
  "map-base",
  "mint",
  "yellow",
  "vehicle-teal",
  "danger",
  "danger-strong",
  "danger-surface",
  "warning",
  "chart-1",
  "chart-2",
  "chart-3",
  "chart-4",
  "chart-grid",
] as const;

function ServerStatus() {
  const health = useHealth();
  const text = health.isPending
    ? T.server.checking
    : health.isError
      ? errorText(health.error instanceof ApiError ? health.error.code : "NETWORK_ERROR")
      : T.server.ok;
  return (
    <p className="font-mono text-label-mono text-ink-secondary">
      <span
        aria-hidden
        className={`mr-2 inline-block size-2 rounded-full ${health.isSuccess ? "bg-status-available" : "bg-warning"}`}
      />
      {T.server.label}: {text}
    </p>
  );
}

function useNow(): Date {
  const [now, setNow] = useState(() => new Date());
  useEffect(() => {
    const id = setInterval(() => setNow(new Date()), 1000);
    return () => clearInterval(id);
  }, []);
  return now;
}

export default function Typography() {
  const now = useNow();
  const seconds = now.getSeconds();
  const fare = 2000 + 500 * (12 + (seconds % 5)) + 2500;
  return (
    <DevShell title={T.typographyTitle}>
      <header className="mb-10 flex flex-wrap items-end justify-between gap-4">
        <DisplayText as="h1" text={T.typographyTitle} size="md" uppercase />
        <ServerStatus />
      </header>

      <Section title={T.sections.display}>
        <div className="flex flex-col gap-8 overflow-hidden">
          <DisplayText
            text={T.samples.displayXl}
            size="sm"
            uppercase
            className="lg:text-display-xl"
          />
          <DisplayText text={T.samples.displayLg} size="sm" className="lg:text-display-lg" />
          <DisplayText text={T.samples.displayMd} size="md" uppercase className="num" />
          <DisplayText text={T.samples.displaySm} size="sm" />
          <DisplayText text={T.samples.displayXs} size="xs" className="num" />
        </div>
      </Section>

      <div className="grid gap-6 lg:grid-cols-2">
        <Section title={T.sections.body} className="mb-0">
          <div className="flex flex-col gap-4">
            <p className="text-title-dialog font-semibold">{T.samples.dialog}</p>
            <p className="text-body-lg">{T.samples.bodyLg}</p>
            <p className="text-body-md">
              {T.samples.bodyMd(formatPercent(82), formatWalkDistance(120))}
            </p>
            <p className="text-body-sm text-ink-secondary">{T.samples.bodySm}</p>
            <p className="text-help text-ink-tertiary">{T.samples.help}</p>
            <p className="font-mono text-label-mono uppercase text-ink-tertiary">
              {T.samples.labelMono}
            </p>
            <p className="font-mono text-label-mono-sm text-ink-tertiary">
              {T.samples.labelMonoSm}
            </p>
          </div>
        </Section>
        <Section title={T.sections.numbers} className="mb-0">
          <p className="font-mono text-label-mono uppercase text-ink-tertiary">
            {T.samples.clockLabel}
          </p>
          <p className="mt-2 font-display-type text-display-sm num">{formatTime(now)}</p>
          <p className="mt-8 font-mono text-label-mono uppercase text-ink-tertiary">
            {T.samples.fareLabel}
          </p>
          <DisplayText as="p" text={formatMoney(fare)} size="sm" className="mt-2 num" />
        </Section>
      </div>

      <Section title={T.sections.formats} className="mt-6">
        <dl className="grid grid-cols-1 gap-x-8 gap-y-3 font-mono text-label-mono sm:grid-cols-2">
          {[
            ["formatMoney(3500)", formatMoney(3500)],
            ["formatDistance(500)", formatDistance(500)],
            ["formatMoneyShort(9200000)", formatMoneyShort(9_200_000)],
            ["formatRatio(33, 37)", formatRatio(33, 37)],
            ["formatWait(130)", formatWait(130)],
            [
              "formatFareBreakdown",
              formatFareBreakdown({
                unlockFee: 2000,
                minuteFee: 6000,
                minutes: 12,
                distanceFee: 2500,
                meters: 2500,
              }),
            ],
          ].map(([k, v]) => (
            <div key={k} className="flex flex-col gap-1 border-b border-line pb-3">
              <dt className="text-ink-tertiary">{k}</dt>
              <dd className="m-0 text-body-md text-ink">{v}</dd>
            </div>
          ))}
        </dl>
      </Section>

      <Section title={T.sections.colors}>
        <ul className="grid grid-cols-2 gap-3 sm:grid-cols-4 lg:grid-cols-5">
          {SWATCHES.map((name) => (
            <li key={name} className="flex items-center gap-3">
              <span
                aria-hidden
                className="size-10 shrink-0 rounded-md border border-line"
                style={{ background: `var(--color-${name})` }}
              />
              <span className="font-mono text-label-mono-sm text-ink-secondary">{name}</span>
            </li>
          ))}
        </ul>
      </Section>

      <Section title={T.sections.icons}>
        <ul className="grid grid-cols-3 gap-4 sm:grid-cols-5">
          {ICON_NAMES.map((name) => (
            <li key={name} className="flex flex-col items-center gap-2 rounded-md bg-mist py-4">
              <Icon name={name} size={24} />
              <span className="font-mono text-label-mono-sm text-ink-tertiary">
                {ICON_TEXT[name]}
              </span>
            </li>
          ))}
        </ul>
      </Section>
    </DevShell>
  );
}
