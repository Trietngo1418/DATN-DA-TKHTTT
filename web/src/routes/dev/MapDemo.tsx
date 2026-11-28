import { useEffect, useState } from "react";
import { SegmentedToggle } from "@/components/SegmentedToggle";
import { DEV_TEXT as T } from "@/copy/dev";
import type { DotMode } from "@/lib/vehicleDot";
import { MapView } from "@/map/MapView";
import { SAMPLE_STATIONS, SAMPLE_VEHICLES } from "@/map/sample";
import { DevShell } from "./DevShell";

export default function MapDemo() {
  // ?che-do=quan-tri mở thẳng chế độ quản trị (dùng khi chụp ảnh review).
  const [mode, setMode] = useState<DotMode>(() =>
    new URLSearchParams(window.location.search).get("che-do") === "quan-tri" ? "admin" : "renter",
  );
  // ?chon=N-02 mở sẵn một xe đang chọn (dùng khi chụp ảnh review).
  const [selected, setSelected] = useState<string | null>(() =>
    new URLSearchParams(window.location.search).get("chon"),
  );
  const vehicle = SAMPLE_VEHICLES.find((v) => v.id === selected);
  // Rời trang thì xóa dấu sẵn sàng, để lần mở sau không báo sớm.
  useEffect(() => () => document.documentElement.removeAttribute("data-map-idle"), []);
  return (
    <DevShell title={T.map.title}>
      <div className="mb-4 flex flex-wrap items-center justify-between gap-4">
        <SegmentedToggle
          label={T.map.modeLabel}
          value={mode}
          onValueChange={(v) => {
            setMode(v as DotMode);
            setSelected(null);
          }}
          options={[
            { value: "renter", label: T.map.modes.renter },
            { value: "admin", label: T.map.modes.admin },
          ]}
        />
        <p className="text-body-sm text-ink-secondary" aria-live="polite">
          {vehicle ? T.map.selected(vehicle.code) : T.map.none}
        </p>
      </div>
      <MapView
        className="h-[70dvh] min-h-[420px]"
        label={T.map.region}
        zoomInLabel={T.map.zoomIn}
        zoomOutLabel={T.map.zoomOut}
        mode={mode}
        vehicles={SAMPLE_VEHICLES}
        stations={SAMPLE_STATIONS}
        selectedVehicleId={selected}
        onSelectVehicle={setSelected}
        onReady={() => {
          // Dấu cho script chụp ảnh biết bản đồ đã vẽ xong cùng dữ liệu xe.
          document.documentElement.setAttribute("data-map-idle", "1");
        }}
      />
    </DevShell>
  );
}
