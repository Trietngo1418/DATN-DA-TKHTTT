// QT-19 Bãi xe (story 6.2, FR-29): bản đồ có vòng bán kính và ghim đỗ/sức chứa của từng bãi, danh sách
// bãi của Cơ sở đang chọn. Quản trị viên bấm bản đồ để đặt tâm bãi, nhập bán kính, sức chứa rồi lưu;
// bãi còn xe đỗ thì không xóa được, kèm lý do. Nhân viên vận hành chỉ xem.
import {
  type UseMutationResult,
  useMutation,
  useQuery,
  useQueryClient,
} from "@tanstack/react-query";
import type { Map as MapLibre } from "maplibre-gl";
import { type FormEvent, useEffect, useMemo, useState } from "react";
import { api, unwrap } from "@/api/client";
import { Button } from "@/components/Button";
import { Icon } from "@/components/Icon";
import { InlineConfirm } from "@/components/InlineConfirm";
import { FLEET_TEXT, SHELL_TEXT, STATION_TEXT as T, TOOLBAR_TEXT as TB } from "@/copy/admin";
import { cn } from "@/lib/utils";
import type { CampusKey, LngLat } from "@/map/campuses";
import { MapView } from "@/map/MapView";
import { cssTokenColor } from "@/map/style";
import type { MapStation } from "@/map/types";
import { CampusSelect } from "../fleet/FleetMap";
import { adminErrorText, fieldErrorTypes } from "../forms";
import { snacks } from "../jobs/queries";
import { useFleet } from "../queries";
import { AdminToolbar, usePerms } from "../shell";
import { Card, CardTitle, Field, inputClass } from "../ui";
import { CatalogTabs } from "./CatalogTabs";
import { ensureOverlay, setOverlay, useMapClick, usePickCursor } from "./mapOverlay";
import {
  checkStation,
  type StationDraft,
  type StationPayload,
  type StationRow,
  stationCircles,
  stationDraftOf,
  stationFieldText,
} from "./placesData";

export const stationsKey = ["staff", "stations"] as const;
const SRC = "station-areas";
const SRC_DRAFT = "station-draft";

/** Màn này đặt bãi: xe đang đỗ chỉ làm rối bản đồ, số xe đã có ở danh sách. */
const NO_VEHICLES: never[] = [];

type Mode = { kind: "list" } | { kind: "new" } | { kind: "edit"; station: StationRow };

export function Stations() {
  const canEdit = usePerms().has("catalog.manage");
  const qc = useQueryClient();
  const stations = useQuery({
    queryKey: stationsKey,
    queryFn: () => unwrap(api.GET("/api/v1/staff/stations")),
  });
  const fleet = useFleet();
  const [campus, setCampus] = useState<CampusKey>("N");
  const [mode, setMode] = useState<Mode>({ kind: "list" });
  const [selected, setSelected] = useState<string | null>(null);
  const [draft, setDraft] = useState<StationDraft>(() => stationDraftOf(null));
  const [map, setMap] = useState<MapLibre | null>(null);

  const parked = useMemo(() => {
    const m = new Map<string, number>();
    for (const s of fleet.data?.stations ?? []) m.set(s.id, s.parked);
    return m;
  }, [fleet.data]);
  const inCampus = useMemo(
    () => (stations.data ?? []).filter((s) => s.campus === campus),
    [stations.data, campus],
  );
  const pins = useMemo<MapStation[]>(
    () =>
      inCampus.map((s) => ({
        id: s.id,
        name: s.name,
        position: [s.lon, s.lat],
        available: parked.get(s.id) ?? 0,
        parked: parked.get(s.id) ?? 0,
        capacity: s.capacity,
        radiusM: s.radius_m,
      })),
    [inCampus, parked],
  );

  const editingId = mode.kind === "edit" ? mode.station.id : null;
  const picking = mode.kind !== "list";

  // Vòng bán kính các bãi (bãi đang sửa ẩn vòng cũ, hiện vòng nháp).
  useEffect(() => {
    if (!map) return;
    ensureOverlay(map, SRC, [
      {
        id: "station-area-fill",
        type: "fill",
        source: SRC,
        paint: {
          "fill-color": cssTokenColor("vehicle-teal"),
          "fill-opacity": ["case", ["get", "selected"], 0.22, 0.1],
        },
      },
      {
        id: "station-area-line",
        type: "line",
        source: SRC,
        paint: {
          "line-color": cssTokenColor("vehicle-teal"),
          "line-width": ["case", ["get", "selected"], 2.5, 1.2],
        },
      },
    ]);
    ensureOverlay(map, SRC_DRAFT, [
      {
        id: "station-draft-fill",
        type: "fill",
        source: SRC_DRAFT,
        filter: ["==", ["geometry-type"], "Polygon"],
        paint: { "fill-color": cssTokenColor("ink"), "fill-opacity": 0.12 },
      },
      {
        id: "station-draft-line",
        type: "line",
        source: SRC_DRAFT,
        filter: ["==", ["geometry-type"], "Polygon"],
        paint: { "line-color": cssTokenColor("ink"), "line-width": 2, "line-dasharray": [3, 2] },
      },
      {
        id: "station-draft-center",
        type: "circle",
        source: SRC_DRAFT,
        filter: ["==", ["geometry-type"], "Point"],
        paint: {
          "circle-radius": 6,
          "circle-color": cssTokenColor("card"),
          "circle-stroke-color": cssTokenColor("ink"),
          "circle-stroke-width": 2.5,
        },
      },
    ]);
  }, [map]);

  useEffect(() => {
    if (!map) return;
    const shown = inCampus
      .filter((s) => s.id !== editingId)
      .map((s) => ({ id: s.id, position: [s.lon, s.lat] as LngLat, radiusM: s.radius_m }));
    setOverlay(map, SRC, stationCircles(shown, selected));
  }, [map, inCampus, editingId, selected]);

  useEffect(() => {
    if (!map) return;
    const radius = Number(draft.radius);
    const features =
      picking && draft.position
        ? [
            ...(radius > 0
              ? stationCircles([{ id: "draft", position: draft.position, radiusM: radius }], null)
                  .features
              : []),
            {
              type: "Feature" as const,
              properties: {},
              geometry: { type: "Point" as const, coordinates: draft.position },
            },
          ]
        : [];
    setOverlay(map, SRC_DRAFT, { type: "FeatureCollection", features });
  }, [map, picking, draft.position, draft.radius]);

  const remove = useMutation({
    mutationFn: (id: string) =>
      unwrap(
        api.DELETE("/api/v1/staff/stations/{station_id}", {
          params: { path: { station_id: id } },
        }),
      ),
    onSuccess: async () => {
      setMode({ kind: "list" });
      setSelected(null);
      snacks.show({ title: T.form.deleted });
      await qc.invalidateQueries({ queryKey: stationsKey });
    },
  });

  const open = (next: Mode) => {
    remove.reset();
    setMode(next);
    setDraft(stationDraftOf(next.kind === "edit" ? next.station : null));
    if (next.kind === "edit") setSelected(next.station.id);
  };

  usePickCursor(map, picking);
  useMapClick(map, (e) => {
    if (picking) {
      setDraft((d) => ({ ...d, position: [e.lngLat.lng, e.lngLat.lat] }));
      return;
    }
    const hit = map?.queryRenderedFeatures(e.point, { layers: ["station-area-fill"] })[0];
    const station = inCampus.find((x) => x.id === String(hit?.properties?.id));
    if (!station) return;
    if (canEdit) open({ kind: "edit", station });
    else setSelected(station.id);
  });

  const [mapIdle, setMapIdle] = useState(false);
  useEffect(() => {
    if (!mapIdle || !stations.data) return;
    document.documentElement.setAttribute("data-map-idle", "1");
    return () => document.documentElement.removeAttribute("data-map-idle");
  }, [mapIdle, stations.data]);

  return (
    <>
      <title>{SHELL_TEXT.title(T.screen)}</title>
      <AdminToolbar title={T.screen}>
        <CatalogTabs />
        <CampusSelect
          value={campus}
          onChange={(c) => {
            setCampus(c);
            setSelected(null);
            if (mode.kind === "edit") setMode({ kind: "list" });
          }}
        />
      </AdminToolbar>
      {/* R11.5: bản đồ 8 cột, thẻ danh sách hoặc biểu mẫu 4 cột cao bằng bản đồ. */}
      <div className="grid min-h-0 flex-1 grid-cols-12 gap-4">
        <MapView
          vehicles={NO_VEHICLES}
          stations={pins}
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
              <CardTitle aside={stations.data ? String(inCampus.length) : undefined}>
                {T.list}
              </CardTitle>
              {!canEdit ? (
                <p className="mb-3 text-body-md text-ink-secondary">{T.viewOnly}</p>
              ) : null}
              {stations.isPending ? (
                <p className="text-body-md text-ink-secondary">{T.loading}</p>
              ) : stations.isError ? (
                <p className="text-body-md text-danger-strong">{T.loadError}</p>
              ) : inCampus.length === 0 ? (
                <p className="text-body-md text-ink-secondary">{T.empty}</p>
              ) : (
                <ul className="m-0 flex list-none flex-col p-0">
                  {inCampus.map((s) => (
                    <StationItem
                      key={s.id}
                      station={s}
                      parked={parked.get(s.id) ?? 0}
                      selected={selected === s.id}
                      canEdit={canEdit}
                      onOpen={() =>
                        canEdit ? open({ kind: "edit", station: s }) : setSelected(s.id)
                      }
                    />
                  ))}
                </ul>
              )}
              {canEdit ? (
                <div className="pt-5">
                  <Button size="md" onClick={() => open({ kind: "new" })}>
                    {T.add}
                  </Button>
                </div>
              ) : null}
            </>
          ) : (
            <StationForm
              key={editingId ?? "new"}
              campus={mode.kind === "edit" ? (mode.station.campus as CampusKey) : campus}
              editing={mode.kind === "edit" ? mode.station : null}
              draft={draft}
              setDraft={setDraft}
              parked={mode.kind === "edit" ? (parked.get(mode.station.id) ?? 0) : 0}
              remove={remove}
              onDone={(text, id) => {
                setMode({ kind: "list" });
                snacks.show({ title: text });
                setSelected(id);
              }}
              onCancel={() => setMode({ kind: "list" })}
            />
          )}
        </Card>
      </div>
    </>
  );
}

/** Một bãi một dòng: tên, đang đỗ bao nhiêu trên sức chứa; bấm cả dòng để sửa. */
function StationItem({
  station: s,
  parked,
  selected,
  canEdit,
  onOpen,
}: {
  station: StationRow;
  parked: number;
  selected: boolean;
  canEdit: boolean;
  onOpen: () => void;
}) {
  return (
    <li className="border-line border-t">
      <button
        type="button"
        aria-label={canEdit ? T.editLabel(s.name) : s.name}
        aria-current={selected || undefined}
        onClick={onOpen}
        className={cn(
          "-mx-3 flex min-h-[60px] w-[calc(100%+24px)] cursor-pointer items-center gap-3 rounded-sm px-3 text-left hover:bg-mist",
          selected && "bg-mist",
        )}
      >
        <span className="min-w-0 flex-1 py-1 font-semibold text-body-lg text-ink">{s.name}</span>
        <span
          role="img"
          aria-label={T.parked(parked, s.capacity)}
          className="flex shrink-0 items-center gap-3"
        >
          <span className="hidden h-2.5 w-20 overflow-hidden rounded-xs bg-line min-[1300px]:block">
            <span
              className="block h-full bg-vehicle-teal"
              style={{ width: `${Math.min(100, (parked / s.capacity) * 100)}%` }}
            />
          </span>
          <span className="w-11 text-right font-semibold text-body-md text-ink num">
            {parked}/{s.capacity}
          </span>
        </span>
        {canEdit ? <Icon name="chev" size={16} className="shrink-0 text-ink-secondary" /> : null}
      </button>
    </li>
  );
}

function StationForm({
  campus,
  editing,
  draft,
  setDraft,
  parked,
  remove,
  onDone,
  onCancel,
}: {
  campus: CampusKey;
  editing: StationRow | null;
  draft: StationDraft;
  setDraft: (fn: (d: StationDraft) => StationDraft) => void;
  /** Bãi còn xe đỗ thì chưa xóa được. */
  parked: number;
  remove: UseMutationResult<unknown, Error, string>;
  onDone: (notice: string, id: string) => void;
  onCancel: () => void;
}) {
  const qc = useQueryClient();
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [formError, setFormError] = useState<string | null>(null);
  const [asking, setAsking] = useState(false);

  // Đặt lại tâm bãi trên bản đồ thì bỏ lỗi của ô tâm bãi.
  // biome-ignore lint/correctness/useExhaustiveDependencies: chỉ chạy khi tâm bãi đổi
  useEffect(() => {
    setErrors(({ location: _, ...rest }) => rest);
  }, [draft.position]);

  const save = useMutation({
    mutationFn: async (p: StationPayload) =>
      editing
        ? unwrap(
            api.PATCH("/api/v1/staff/stations/{station_id}", {
              params: { path: { station_id: editing.id } },
              body: p,
            }),
          )
        : unwrap(api.POST("/api/v1/staff/stations", { body: { ...p, campus } })),
    onSuccess: async (row) => {
      await qc.invalidateQueries({ queryKey: stationsKey });
      onDone(editing ? T.form.saved : T.form.added, row.id);
    },
    onError: (err) => {
      const fields = fieldErrorTypes(err);
      setErrors(fields);
      setFormError(Object.keys(fields).length > 0 ? null : adminErrorText(err));
    },
  });

  const set = (key: "name" | "radius" | "capacity", value: string) => {
    setDraft((d) => ({ ...d, [key]: value }));
    const apiKey = key === "radius" ? "radius_m" : key;
    setErrors(({ [apiKey]: _, ...rest }) => rest);
  };

  const submit = (e: FormEvent) => {
    e.preventDefault();
    setFormError(null);
    const out = checkStation(draft);
    if ("errors" in out) {
      setErrors(out.errors);
      return;
    }
    setErrors({});
    save.mutate(out.payload);
  };

  const err = (field: string) => (errors[field] ? stationFieldText(field, errors[field]) : null);
  const pos = draft.position;

  return (
    <form noValidate onSubmit={submit} className="flex flex-1 flex-col gap-4">
      <CardTitle aside={TB.campusName(campus)}>
        {editing ? T.form.edit(editing.name) : T.form.add}
      </CardTitle>
      <Field label={T.form.name} error={err("name")}>
        {(p) => (
          <input
            {...p}
            className={inputClass}
            autoComplete="off"
            value={draft.name}
            onChange={(e) => set("name", e.target.value)}
          />
        )}
      </Field>
      <div className="flex flex-col gap-1">
        <span className="font-medium text-body-md text-ink">{T.form.location}</span>
        <p
          aria-live="polite"
          className={cn(
            "flex min-h-11 items-center rounded-sm bg-mist px-3 text-body-md num",
            err("location") ? "text-danger-strong" : pos ? "text-ink" : "text-ink-tertiary",
          )}
        >
          {err("location") ??
            (pos ? T.form.picked(pos[1].toFixed(6), pos[0].toFixed(6)) : T.form.pickHint)}
        </p>
        {pos ? <p className="m-0 text-body-md text-ink-secondary">{T.form.pickHint}</p> : null}
      </div>
      <div className="grid grid-cols-2 gap-3">
        <Field label={T.form.radius} hint={T.form.radiusHint} error={err("radius_m")}>
          {(p) => (
            <div className="relative">
              <input
                {...p}
                inputMode="numeric"
                className={cn(inputClass, "pr-9 text-right")}
                value={draft.radius}
                onChange={(e) => set("radius", e.target.value)}
              />
              <span
                aria-hidden
                className="pointer-events-none absolute top-1/2 right-3 -translate-y-1/2 text-ink-tertiary"
              >
                {T.form.radiusUnit}
              </span>
            </div>
          )}
        </Field>
        <Field label={T.form.capacity} hint={T.form.capacityHint} error={err("capacity")}>
          {(p) => (
            <div className="relative">
              <input
                {...p}
                inputMode="numeric"
                className={cn(inputClass, "pr-10 text-right")}
                value={draft.capacity}
                onChange={(e) => set("capacity", e.target.value)}
              />
              <span
                aria-hidden
                className="pointer-events-none absolute top-1/2 right-3 -translate-y-1/2 text-ink-tertiary"
              >
                {T.form.capacityUnit}
              </span>
            </div>
          )}
        </Field>
      </div>
      {formError ? (
        <p role="alert" className="text-body-md text-danger-strong">
          {formError}
        </p>
      ) : null}
      <div className="flex gap-3">
        <Button type="submit" size="md" className="flex-1" disabled={save.isPending}>
          {save.isPending ? T.form.saving : T.form.save}
        </Button>
        <Button variant="ghost" size="md" onClick={onCancel} disabled={save.isPending}>
          {T.form.cancel}
        </Button>
      </div>
      {!editing ? null : !asking ? (
        <button
          type="button"
          onClick={() => setAsking(true)}
          className="-mx-2 mt-auto min-h-10 cursor-pointer self-start rounded-xs px-2 text-body-md text-danger-strong hover:bg-mist"
        >
          {T.confirm.action}
        </button>
      ) : parked > 0 ? (
        <p role="alert" className="m-0 mt-auto rounded-md bg-mist p-4 text-body-md text-ink">
          {T.confirm.blocked(parked)}
        </p>
      ) : (
        <InlineConfirm
          className="mt-auto"
          question={T.confirm.question(editing.name)}
          consequence={
            remove.isError ? (
              <span className="text-danger-strong">{adminErrorText(remove.error)}</span>
            ) : (
              T.confirm.consequence
            )
          }
          confirmLabel={T.confirm.action}
          busy={remove.isPending}
          onConfirm={() => remove.mutate(editing.id)}
          onCancel={() => setAsking(false)}
        />
      )}
    </form>
  );
}
