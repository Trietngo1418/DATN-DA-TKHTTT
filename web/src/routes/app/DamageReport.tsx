// Màn Báo hỏng xe (NT-22, story 7.1): chọn loại lỗi, chụp 1–3 ảnh, mô tả thêm (không bắt buộc) rồi
// gửi. Mở từ thẻ xe, Chuyến đang chạy hoặc Chuyến vừa trả (`?chuyen=`). Màn chụp ảnh dùng chung khung
// với Ảnh trả xe, có lối quay lại form. Thiếu loại lỗi hay ảnh thì báo ngay dưới ô. Gửi xong sang
// mục đó trong "Khiếu nại và báo hỏng" với dòng "đã gửi".
import { useQueryClient } from "@tanstack/react-query";
import { type FormEvent, useEffect, useId, useRef, useState } from "react";
import { useNavigate, useParams, useSearchParams } from "react-router";
import { ApiError } from "@/api/client";
import { usePublicVehicle } from "@/api/renter";
import { type DamageCategory, useSubmitDamage } from "@/api/support";
import { useCurrentTrip } from "@/api/trips";
import { Button } from "@/components/Button";
import { Icon } from "@/components/Icon";
import { DAMAGE_CATEGORIES, DAMAGE_CATEGORY_TEXT } from "@/copy/damage";
import { errorText } from "@/copy/errors";
import { DAMAGE_REPORT_TEXT as T } from "@/copy/support";
import { caseSlug } from "@/lib/cases";
import { addPhotos, DAMAGE_NOTE_MAX, DAMAGE_PHOTO_MAX, damageProblems } from "@/lib/damage";
import { formatNumber } from "@/lib/format";
import { normalizeVehicleCode } from "@/lib/unlock";
import { cn } from "@/lib/utils";
import { AppPage } from "./AppPage";
import { PhotoShot } from "./PhotoShot";
import { APP_PATHS, casePath } from "./paths";
import { StationChips } from "./StationChips";

type Photo = { id: number; file: File; url: string };

const CATEGORY_OPTIONS = DAMAGE_CATEGORIES.map((c) => ({ id: c, name: DAMAGE_CATEGORY_TEXT[c] }));

export default function DamageReport() {
  const raw = useParams().code ?? "";
  const code = normalizeVehicleCode(raw) ?? raw.toUpperCase();
  const tripId = useSearchParams()[0].get("chuyen");
  const vehicle = usePublicVehicle(code);
  const trip = useCurrentTrip().data ?? null;

  // Lối về theo nơi mở màn: đang đi đúng xe này thì về màn chuyến, có `?chuyen=` thì về chi tiết
  // chuyến vừa trả, còn lại về bản đồ xe.
  const back =
    trip?.vehicle_code === code
      ? { to: APP_PATHS.trip, label: T.backTrip }
      : tripId
        ? { to: APP_PATHS.tripDetail(tripId), label: T.backDetail }
        : { to: APP_PATHS.map, label: T.backMap };

  const err = vehicle.error instanceof ApiError ? vehicle.error : null;
  if (!vehicle.data) {
    const missing = err?.status === 404 || err?.status === 422;
    return (
      <AppPage documentTitle={T.documentTitle(code)} headline={T.headline(code)} back={back}>
        {vehicle.isPending ? (
          <p role="status" className="m-0 text-body-lg text-ink-secondary">
            {T.loading}
          </p>
        ) : (
          <div role="alert" className="flex flex-col items-start gap-3">
            <p className="m-0 text-body-lg text-ink">{missing ? T.missing(code) : T.error}</p>
            {missing ? null : (
              <Button variant="ghost" size="md" onClick={() => vehicle.refetch()}>
                {T.retry}
              </Button>
            )}
          </div>
        )}
      </AppPage>
    );
  }
  return <Form code={vehicle.data.code} tripId={tripId} back={back} />;
}

function Form({
  code,
  tripId,
  back,
}: {
  code: string;
  tripId: string | null;
  back: { to: string; label: string };
}) {
  const navigate = useNavigate();
  const qc = useQueryClient();
  const submit = useSubmitDamage(qc);
  const [category, setCategory] = useState<DamageCategory | null>(null);
  const [photos, setPhotos] = useState<Photo[]>([]);
  const [note, setNote] = useState("");
  const [shooting, setShooting] = useState(false);
  const [tried, setTried] = useState(false);
  const nextId = useRef(1);
  const noteId = useId();
  const noteHelpId = useId();
  const photosHelpId = useId();

  // Ảnh xem trước dùng URL tạm của trình duyệt; bỏ ảnh hay rời màn thì trả lại bộ nhớ.
  const urls = useRef(new Set<string>());
  useEffect(() => {
    const all = urls.current;
    return () => {
      for (const u of all) URL.revokeObjectURL(u);
    };
  }, []);
  const add = (file: File) => {
    const url = URL.createObjectURL(file);
    urls.current.add(url);
    setPhotos((p) => addPhotos(p, [{ id: nextId.current++, file, url }]));
  };
  const remove = (photo: Photo) => {
    URL.revokeObjectURL(photo.url);
    urls.current.delete(photo.url);
    setPhotos((p) => p.filter((x) => x.id !== photo.id));
  };

  const problems = damageProblems(category, photos.length, note);
  const shown = tried ? problems : {};

  if (shooting) {
    const n = photos.length + 1;
    return (
      <PhotoShot
        documentTitle={T.documentTitle(code)}
        title={T.camera.title(code)}
        facing="environment"
        frame="vehicle"
        hint={T.camera.hint}
        leave={{ label: T.camera.leave, icon: "back", onClick: () => setShooting(false) }}
        chip={T.camera.chip(code)}
        attempt={T.camera.attempt(n)}
        busy={false}
        busyText={T.camera.busy}
        fileName={`bao-hong-${code}-${n}.jpg`}
        onShot={(file) => {
          add(file);
          setShooting(false);
        }}
      />
    );
  }

  const send = (e: FormEvent) => {
    e.preventDefault();
    setTried(true);
    if (!category || problems.photos || problems.note) return;
    submit.mutate(
      {
        vehicle_code: code,
        category,
        description: note.trim(),
        photos: photos.map((p) => p.file),
        trip_id: tripId,
      },
      {
        onSuccess: (r) =>
          navigate(casePath(caseSlug("damage"), r.id), { replace: true, state: { sent: true } }),
      },
    );
  };

  const serverError =
    submit.error instanceof ApiError
      ? errorText(submit.error.code)
      : submit.error
        ? errorText(null)
        : null;
  const full = photos.length >= DAMAGE_PHOTO_MAX;

  return (
    <AppPage
      documentTitle={T.documentTitle(code)}
      headline={T.headline(code)}
      lede={T.lede}
      back={back}
    >
      <form noValidate onSubmit={send} className="flex flex-col gap-7">
        <div className="flex flex-col gap-2">
          <StationChips
            legend={T.category}
            options={CATEGORY_OPTIONS}
            value={category}
            onChange={(id) => setCategory(id as DamageCategory)}
            disabled={submit.isPending}
          />
          {shown.category ? (
            <p role="alert" className="m-0 text-help text-danger-strong">
              {T.problem.category}
            </p>
          ) : null}
        </div>

        <fieldset className="m-0 flex flex-col gap-3 border-0 p-0" aria-describedby={photosHelpId}>
          <legend className="mb-3 flex w-full items-baseline justify-between gap-4 p-0 text-body-md font-semibold text-ink">
            <span>{T.photos}</span>
            <span className="font-mono text-label-mono font-normal text-ink-tertiary num">
              {T.photoCount(photos.length)}
            </span>
          </legend>
          {photos.length > 0 ? (
            <ul className="m-0 grid list-none grid-cols-3 gap-2 p-0">
              {photos.map((p, i) => (
                <li
                  key={p.id}
                  className="relative aspect-square overflow-hidden rounded-lg bg-mist"
                >
                  <img src={p.url} alt={T.photoAlt(i + 1)} className="size-full object-cover" />
                  <button
                    type="button"
                    aria-label={T.removePhoto(i + 1)}
                    disabled={submit.isPending}
                    onClick={() => remove(p)}
                    className="absolute top-1 right-1 inline-flex size-touch cursor-pointer items-center justify-center rounded-full bg-ink/70 text-card hover:bg-ink"
                  >
                    <Icon name="x" size={18} />
                  </button>
                </li>
              ))}
            </ul>
          ) : null}
          {full ? null : (
            <Button
              type="button"
              variant="ghost"
              className="self-start"
              disabled={submit.isPending}
              onClick={() => setShooting(true)}
            >
              <Icon name="plus" size={18} />
              {photos.length === 0 ? T.addPhoto : T.addMore}
            </Button>
          )}
          <p
            id={photosHelpId}
            className={cn(
              "m-0 text-help",
              shown.photos ? "text-danger-strong" : "text-ink-tertiary",
            )}
            role={shown.photos ? "alert" : undefined}
          >
            {shown.photos ? T.problem.photos : T.photosHint}
          </p>
        </fieldset>

        <div className="flex flex-col gap-1.5">
          <label htmlFor={noteId} className="text-body-md font-semibold text-ink">
            {T.note}
          </label>
          <textarea
            id={noteId}
            aria-invalid={shown.note ? true : undefined}
            aria-describedby={noteHelpId}
            rows={4}
            maxLength={DAMAGE_NOTE_MAX}
            value={note}
            disabled={submit.isPending}
            onChange={(e) => setNote(e.target.value)}
            className={cn(
              "w-full resize-y rounded-md border-[1.5px] bg-card px-4 py-3 text-body-lg text-ink",
              shown.note
                ? "border-danger-strong"
                : "border-line hover:border-ink-tertiary focus-visible:border-ink",
            )}
          />
          <p
            id={noteHelpId}
            className={cn(
              "m-0 flex justify-between gap-4 text-help",
              shown.note ? "text-danger-strong" : "text-ink-tertiary",
            )}
          >
            <span>{shown.note ? T.problem.note : T.noteHint}</span>
            <span className="shrink-0 num">{T.counter(formatNumber(note.trim().length))}</span>
          </p>
        </div>

        {serverError ? (
          <p role="alert" className="m-0 text-pretty text-body-md text-danger-strong">
            {serverError}
          </p>
        ) : null}
        <Button type="submit" size="lg" className="w-full" disabled={submit.isPending}>
          {submit.isPending ? T.sending : T.submit}
        </Button>
      </form>
    </AppPage>
  );
}
