// QT-20 Vùng hoạt động và cấm đỗ (story 6.2, FR-30): mỗi Loại xe một Vùng hoạt động (vẽ lại được,
// không xóa), Vùng cấm đỗ thêm, sửa, xóa. Vẽ bằng cách bấm từng đỉnh trên bản đồ, bấm lại đỉnh đầu để
// khép vùng; đa giác chưa khép hay tự cắt thì backend báo và màn báo tại ô vẽ. Nhân viên vận hành chỉ xem.
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import type { Map as MapLibre } from "maplibre-gl";
import { type FormEvent, useEffect, useMemo, useState } from "react";
import { api, unwrap } from "@/api/client";
import { Button } from "@/components/Button";
import { InlineConfirm } from "@/components/InlineConfirm";
import { VehicleDot } from "@/components/VehicleDot";
import { FLEET_TEXT, SHELL_TEXT, ZONE_TEXT as T } from "@/copy/admin";
import { VEHICLE_TYPE_TEXT } from "@/copy/vehicle";
import { cn } from "@/lib/utils";
import { type CampusKey, campusBounds } from "@/map/campuses";
import { MapView } from "@/map/MapView";
import { cssTokenColor } from "@/map/style";
import { CampusSelect } from "../fleet/FleetMap";
import { adminErrorText, fieldErrorTypes } from "../forms";
import { snacks } from "../jobs/queries";
import { AdminToolbar, usePerms } from "../shell";
import { Card, CardTitle, Field, inputClass } from "../ui";
import { CatalogTabs } from "./CatalogTabs";
import { ensureOverlay, setOverlay, useMapClick, usePickCursor } from "./mapOverlay";
import {
  addPoint,
  EMPTY_SKETCH,
  isNear,
  reachesCampuses,
  type Sketch,
  sketchFeatures,
  sketchRing,
  splitZones,
  undoPoint,
  type ZoneRow,
  zoneBounds,
  zoneFeatures,
  zoneFieldText,
} from "./placesData";

const zonesKey = ["staff", "zones"] as const;
const SRC = "zones";
const SRC_SKETCH = "zone-sketch";

type Mode = { kind: "list" } | { kind: "new" } | { kind: "edit"; zone: ZoneRow };

/** Vùng hoạt động gọi theo loại xe: mỗi loại đúng một vùng, tên vùng chỉ lặp lại loại xe. */
function zoneTitle(z: ZoneRow): string {
  return z.kind === "operating" && z.vehicle_type ? VEHICLE_TYPE_TEXT[z.vehicle_type] : z.name;
}

function zoneMeta(z: ZoneRow): string | null {
  return z.kind !== "operating" ? null : reachesCampuses(z) ? T.between : T.inside;
}

export function Zones() {
  const canEdit = usePerms().has("catalog.manage");
  const qc = useQueryClient();
  const zones = useQuery({
    queryKey: zonesKey,
    queryFn: () => unwrap(api.GET("/api/v1/staff/zones")),
  });
  const [campus, setCampus] = useState<CampusKey>("N");
  const [mode, setMode] = useState<Mode>({ kind: "list" });
  const [selected, setSelected] = useState<string | null>(null);
  const [sketch, setSketch] = useState<Sketch>(EMPTY_SKETCH);
  const [deleting, setDeleting] = useState<string | null>(null);
  const [map, setMap] = useState<MapLibre | null>(null);

  const all = zones.data ?? [];
  const { operating, noParking } = useMemo(() => splitZones(all), [all]);
  // Mặc định hiện Vùng hoạt động của scooter điện (loại bị giới hạn chặt nhất).
  const shownId = mode.kind === "edit" ? mode.zone.id : (selected ?? operating[0]?.id ?? null);
  const drawing = mode.kind !== "list";

  useEffect(() => {
    if (!map) return;
    ensureOverlay(map, SRC, [
      {
        id: "zone-fill",
        type: "fill",
        source: SRC,
        paint: {
          "fill-color": [
            "case",
            ["==", ["get", "kind"], "no_parking"],
            cssTokenColor("danger"),
            cssTokenColor("vehicle-teal"),
          ],
          "fill-opacity": ["case", ["==", ["get", "kind"], "no_parking"], 0.28, 0.1],
        },
      },
      {
        id: "zone-line",
        type: "line",
        source: SRC,
        paint: {
          "line-color": [
            "case",
            ["==", ["get", "kind"], "no_parking"],
            cssTokenColor("danger-strong"),
            cssTokenColor("vehicle-teal"),
          ],
          "line-width": ["case", ["get", "selected"], 2.5, 1.5],
        },
      },
    ]);
    ensureOverlay(map, SRC_SKETCH, [
      {
        id: "sketch-fill",
        type: "fill",
        source: SRC_SKETCH,
        filter: ["==", ["get", "role"], "area"],
        paint: { "fill-color": cssTokenColor("ink"), "fill-opacity": 0.14 },
      },
      {
        id: "sketch-edge",
        type: "line",
        source: SRC_SKETCH,
        filter: ["==", ["get", "role"], "edge"],
        paint: { "line-color": cssTokenColor("ink"), "line-width": 2, "line-dasharray": [3, 2] },
      },
      {
        id: "sketch-vertex",
        type: "circle",
        source: SRC_SKETCH,
        filter: ["in", ["get", "role"], ["literal", ["first", "vertex"]]],
        paint: {
          "circle-radius": ["case", ["==", ["get", "role"], "first"], 7, 4.5],
          "circle-color": cssTokenColor("card"),
          "circle-stroke-color": cssTokenColor("ink"),
          "circle-stroke-width": 2,
        },
      },
    ]);
  }, [map]);

  useEffect(() => {
    if (map) setOverlay(map, SRC, zoneFeatures(all, shownId));
  }, [map, all, shownId]);

  useEffect(() => {
    if (map) setOverlay(map, SRC_SKETCH, sketchFeatures(sketch));
  }, [map, sketch]);

  usePickCursor(map, drawing);
  useMapClick(map, (e) => {
    if (!map) return;
    if (drawing) {
      const first = sketch.points[0];
      const nearFirst = first ? isNear(map.project(first), e.point) : false;
      setSketch((s) => addPoint(s, [e.lngLat.lng, e.lngLat.lat], nearFirst));
      return;
    }
    const hit = map.queryRenderedFeatures(e.point, { layers: ["zone-fill"] })[0];
    if (hit) setSelected(String(hit.properties?.id));
  });

  const [mapIdle, setMapIdle] = useState(false);
  useEffect(() => {
    if (!mapIdle || !zones.data) return;
    document.documentElement.setAttribute("data-map-idle", "1");
    return () => document.documentElement.removeAttribute("data-map-idle");
  }, [mapIdle, zones.data]);

  const flyTo = (b: ReturnType<typeof zoneBounds>) => {
    if (!map || !b) return;
    const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    map.fitBounds(b, { padding: 64, maxZoom: 18, duration: reduce ? 0 : 600 });
  };

  const open = (next: Mode) => {
    setDeleting(null);
    setSketch(EMPTY_SKETCH);
    setMode(next);
    if (next.kind === "edit") setSelected(next.zone.id);
    // Đang xem vùng nối các cơ sở thì bản đồ nhìn cả thành phố: về lại cơ sở để vẽ được.
    if (next.kind === "new") {
      setSelected(null);
      flyTo(campusBounds(campus));
    }
  };

  const remove = useMutation({
    mutationFn: (id: string) =>
      unwrap(api.DELETE("/api/v1/staff/zones/{zone_id}", { params: { path: { zone_id: id } } })),
    onSuccess: async () => {
      setDeleting(null);
      setSelected(null);
      snacks.show({ title: T.draw.deleted });
      await qc.invalidateQueries({ queryKey: zonesKey });
    },
  });

  const row = (z: ZoneRow) => (
    <ZoneItem
      key={z.id}
      zone={z}
      title={zoneTitle(z)}
      selected={shownId === z.id}
      canEdit={canEdit}
      deleting={deleting === z.id}
      busy={remove.isPending}
      deleteError={remove.isError ? adminErrorText(remove.error) : null}
      onSelect={() => {
        setSelected(z.id);
        flyTo(zoneBounds(z));
      }}
      onEdit={() => open({ kind: "edit", zone: z })}
      onDelete={() => {
        remove.reset();
        setDeleting(z.id);
      }}
      onCancelDelete={() => setDeleting(null)}
      onConfirmDelete={() => remove.mutate(z.id)}
    />
  );

  return (
    <>
      <title>{SHELL_TEXT.title(T.screen)}</title>
      <AdminToolbar title={T.screen}>
        <CatalogTabs />
        <CampusSelect value={campus} onChange={setCampus} />
      </AdminToolbar>
      {/* R11.5: bản đồ 8 cột, thẻ danh sách hoặc biểu mẫu 4 cột cao bằng bản đồ. */}
      <div className="grid min-h-0 flex-1 grid-cols-12 gap-4">
        <MapView
          vehicles={[]}
          stations={[]}
          mode="admin"
          label={T.region(campus)}
          zoomInLabel={FLEET_TEXT.zoomIn}
          zoomOutLabel={FLEET_TEXT.zoomOut}
          fitCampus={campus}
          className="col-span-8 h-full min-h-[360px]"
          onReady={(m) => {
            setMap(m);
            setMapIdle(true);
          }}
        />
        <Card className="col-span-4 flex min-h-0 flex-col overflow-y-auto">
          {mode.kind === "list" ? (
            <>
              {!canEdit ? (
                <p className="mb-3 text-body-md text-ink-secondary">{T.viewOnly}</p>
              ) : null}
              {zones.isPending ? (
                <p className="text-body-md text-ink-secondary">{T.loading}</p>
              ) : zones.isError ? (
                <p className="text-body-md text-danger-strong">{T.loadError}</p>
              ) : (
                <>
                  <SubHead>{T.operating}</SubHead>
                  <ul className="m-0 mb-7 flex list-none flex-col p-0">{operating.map(row)}</ul>
                  <SubHead>{T.noParking}</SubHead>
                  {noParking.length === 0 ? (
                    <p className="text-body-md text-ink-secondary">{T.noNoParking}</p>
                  ) : (
                    <ul className="m-0 flex list-none flex-col p-0">{noParking.map(row)}</ul>
                  )}
                  {canEdit ? (
                    <div className="pt-5">
                      <Button size="md" onClick={() => open({ kind: "new" })}>
                        {T.addNoParking}
                      </Button>
                    </div>
                  ) : null}
                </>
              )}
            </>
          ) : (
            <ZoneForm
              key={mode.kind === "edit" ? mode.zone.id : "new"}
              editing={mode.kind === "edit" ? mode.zone : null}
              sketch={sketch}
              setSketch={setSketch}
              onDone={(text, id) => {
                setMode({ kind: "list" });
                setSketch(EMPTY_SKETCH);
                snacks.show({ title: text });
                setSelected(id);
              }}
              onCancel={() => {
                setMode({ kind: "list" });
                setSketch(EMPTY_SKETCH);
              }}
            />
          )}
        </Card>
      </div>
    </>
  );
}

function SubHead({ children }: { children: string }) {
  return <h2 className="m-0 mb-2 font-semibold text-ink text-title-dialog">{children}</h2>;
}

/** Bấm dòng nào thì bản đồ hiện vùng đó; nút sửa chỉ hiện ở dòng đang xem. */
function ZoneItem({
  zone: z,
  title,
  selected,
  canEdit,
  deleting,
  busy,
  deleteError,
  onSelect,
  onEdit,
  onDelete,
  onCancelDelete,
  onConfirmDelete,
}: {
  zone: ZoneRow;
  title: string;
  selected: boolean;
  canEdit: boolean;
  deleting: boolean;
  busy: boolean;
  deleteError: string | null;
  onSelect: () => void;
  onEdit: () => void;
  onDelete: () => void;
  onCancelDelete: () => void;
  onConfirmDelete: () => void;
}) {
  const operating = z.kind === "operating";
  const meta = zoneMeta(z);
  return (
    <li className={cn("-mx-3 rounded-sm px-3", selected ? "bg-mist" : "hover:bg-mist")}>
      <div className="flex min-h-[60px] items-center gap-3 border-line border-t">
        <button
          type="button"
          aria-pressed={selected}
          aria-label={T.show(title)}
          onClick={onSelect}
          className="flex min-w-0 flex-1 cursor-pointer items-center gap-3 self-stretch py-2 text-left"
        >
          {z.vehicle_type ? (
            <VehicleDot vehicleType={z.vehicle_type} status="available" size={16} />
          ) : (
            <span
              aria-hidden
              className="size-3.5 shrink-0 rounded-[3px] border-2 border-danger-strong bg-danger/30"
            />
          )}
          <span className="flex min-w-0 flex-col">
            <span className="truncate font-semibold text-body-lg text-ink">{title}</span>
            {meta ? <span className="truncate text-body-md text-ink-secondary">{meta}</span> : null}
          </span>
        </button>
        {canEdit && selected ? (
          <span className="flex shrink-0 gap-2">
            {operating ? null : (
              <Button
                variant="ghost"
                size="md"
                aria-label={T.deleteLabel(title)}
                onClick={onDelete}
              >
                {T.delete}
              </Button>
            )}
            <Button
              variant="ghost"
              size="md"
              aria-label={operating ? T.redrawLabel(title) : T.editLabel(title)}
              onClick={onEdit}
            >
              {operating ? T.redraw : T.edit}
            </Button>
          </span>
        ) : null}
      </div>
      {deleting ? (
        <InlineConfirm
          className="mb-3"
          question={T.confirm.question(title)}
          consequence={
            deleteError ? (
              <span className="text-danger-strong">{deleteError}</span>
            ) : (
              T.confirm.consequence
            )
          }
          confirmLabel={T.confirm.action}
          busy={busy}
          onConfirm={onConfirmDelete}
          onCancel={onCancelDelete}
        />
      ) : null}
    </li>
  );
}

function ZoneForm({
  editing,
  sketch,
  setSketch,
  onDone,
  onCancel,
}: {
  editing: ZoneRow | null;
  sketch: Sketch;
  setSketch: (fn: (s: Sketch) => Sketch) => void;
  onDone: (notice: string, id: string) => void;
  onCancel: () => void;
}) {
  const qc = useQueryClient();
  const [name, setName] = useState(editing?.name ?? "");
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [formError, setFormError] = useState<string | null>(null);

  // Vẽ thêm đỉnh thì bỏ lỗi cũ của ô vẽ.
  // biome-ignore lint/correctness/useExhaustiveDependencies: chỉ chạy khi nét vẽ đổi
  useEffect(() => {
    setErrors(({ ring: _, ...rest }) => rest);
  }, [sketch]);

  const save = useMutation({
    mutationFn: async () => {
      const ring = sketch.points.length > 0 ? sketchRing(sketch) : null;
      if (!editing) {
        return unwrap(
          api.POST("/api/v1/staff/zones", {
            body: { name: name.trim(), kind: "no_parking", ring: ring ?? [] },
          }),
        );
      }
      return unwrap(
        api.PATCH("/api/v1/staff/zones/{zone_id}", {
          params: { path: { zone_id: editing.id } },
          body: {
            ...(name.trim() !== editing.name ? { name: name.trim() } : {}),
            ...(ring ? { ring } : {}),
          },
        }),
      );
    },
    onSuccess: async (row) => {
      await qc.invalidateQueries({ queryKey: zonesKey });
      onDone(editing ? T.draw.saved : T.draw.added, row.id);
    },
    onError: (err) => {
      const fields = fieldErrorTypes(err);
      // Vòng quá ngắn bị FastAPI chặn ở schema (`too_short`): cùng nghĩa với thiếu đỉnh.
      if (fields.ring === "too_short" || (fields.ring && /^\d+$/.test(fields.ring))) {
        fields.ring = "too_few_points";
      }
      setErrors(fields);
      setFormError(Object.keys(fields).length > 0 ? null : adminErrorText(err));
    },
  });

  const submit = (e: FormEvent) => {
    e.preventDefault();
    setFormError(null);
    const next: Record<string, string> = {};
    if (!name.trim()) next.name = "required";
    if (!editing || sketch.points.length > 0) {
      if (sketch.points.length < 3) next.ring = "too_few_points";
      else if (!sketch.closed) next.ring = "not_closed";
    }
    if (Object.keys(next).length > 0) {
      setErrors(next);
      return;
    }
    save.mutate();
  };

  const unchanged = !!editing && sketch.points.length === 0 && name.trim() === editing.name;
  const title = editing ? T.draw.editTitle(editing.name) : T.draw.newTitle;

  return (
    <form noValidate onSubmit={submit} className="flex flex-1 flex-col gap-4">
      <CardTitle>{title}</CardTitle>
      <div className="flex flex-col gap-2">
        <p className="text-body-md text-ink">{T.draw.hint}</p>
        {editing ? <p className="m-0 text-body-md text-ink-secondary">{T.draw.keepHint}</p> : null}
        <div
          className={cn(
            "flex flex-wrap items-center gap-x-4 gap-y-1 rounded-sm px-3 py-2",
            errors.ring ? "bg-danger-surface" : "bg-mist",
          )}
        >
          <span aria-live="polite" className="text-body-md text-ink num">
            {T.draw.count(sketch.points.length, sketch.closed)}
          </span>
          <span className="-ml-1 flex flex-wrap gap-x-3 min-[1300px]:ml-auto">
            <Button
              variant="text"
              size="md"
              disabled={sketch.points.length === 0}
              onClick={() => setSketch(undoPoint)}
            >
              {T.draw.undo}
            </Button>
            <Button
              variant="text"
              size="md"
              disabled={sketch.points.length === 0}
              onClick={() => setSketch(() => EMPTY_SKETCH)}
            >
              {T.draw.clear}
            </Button>
          </span>
        </div>
        {errors.ring ? (
          <p role="alert" className="m-0 text-body-md text-danger-strong">
            {zoneFieldText(errors.ring)}
          </p>
        ) : null}
      </div>
      <Field label={T.draw.name} error={errors.name ? zoneFieldText(errors.name) : null}>
        {(p) => (
          <input
            {...p}
            className={inputClass}
            autoComplete="off"
            value={name}
            onChange={(e) => {
              setName(e.target.value);
              setErrors(({ name: _, ...rest }) => rest);
            }}
          />
        )}
      </Field>
      {formError ? (
        <p role="alert" className="text-body-md text-danger-strong">
          {formError}
        </p>
      ) : null}
      <div className="flex gap-3">
        <Button type="submit" size="md" className="flex-1" disabled={save.isPending || unchanged}>
          {save.isPending ? T.draw.saving : T.draw.save}
        </Button>
        <Button variant="ghost" size="md" onClick={onCancel} disabled={save.isPending}>
          {T.draw.cancel}
        </Button>
      </div>
    </form>
  );
}
