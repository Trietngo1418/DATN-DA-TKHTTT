// Màn chụp Ảnh trả xe (NT-13, story 9.5): mở sau "Kết thúc chuyến" khi Xe đã trong bãi. Khung
// bốn góc, nhãn lượt chụp chỉ hiện từ lần 2 ("Lần 2/3"), lối quay lại chuyến. AI chấm xe đỗ ngay ngắn: chưa đạt thì chụp lại;
// server trả `proceed` (đạt, hoặc hết 3 lần) thì gửi lệnh kết thúc và sang màn Đang khóa xe.
// Người thuê không thấy Cờ vi phạm. Xe đã ra khỏi bãi thì hộp thoại NT-11; "Chỉ đường tới <bãi>"
// về màn chuyến và vẽ đường tới bãi đó, không đổi điểm đến.
import { useEffect, useState } from "react";
import { useNavigate } from "react-router";
import { ApiError } from "@/api/client";
import { useCurrentTrip, useEndTrip, useReturnPhoto } from "@/api/trips";
import { errorText } from "@/copy/errors";
import { PHOTO_TEXT, RETURN_PHOTO_TEXT as T } from "@/copy/trip";
import { guideStationId, notHereOf } from "@/lib/trip";
import { NotHereDialog, type Stop } from "./NotHereDialog";
import { PhotoShot } from "./PhotoShot";
import { APP_PATHS, lockingPath } from "./paths";
import type { GuideTo } from "./Trip";

const ATTEMPT_KEY = (tripId: string) => `ueh:anh-tra-xe:${tripId}`;

export default function ReturnPhoto() {
  const navigate = useNavigate();
  const trip = useCurrentTrip().data;
  const photo = useReturnPhoto();
  const end = useEndTrip();
  // Lượt chụp kế tiếp nhớ theo Chuyến trong tab (tải lại trang vẫn đúng "Lần 2/3").
  const [attempt, setAttemptState] = useState(1);
  const tripId = trip?.id;
  useEffect(() => {
    if (tripId) setAttemptState(Number(sessionStorage.getItem(ATTEMPT_KEY(tripId))) || 1);
  }, [tripId]);
  const setAttempt = (n: number) => {
    setAttemptState(n);
    if (tripId) sessionStorage.setItem(ATTEMPT_KEY(tripId), String(n));
  };
  const [max, setMax] = useState(3);
  const [message, setMessage] = useState<string | null>(null);
  const [stop, setStop] = useState<Stop | null>(null);

  // Không còn Chuyến thì về màn chuyến (màn đó báo); đang có lệnh khóa thì sang màn Đang khóa xe.
  const endCommand = trip?.end_command_id;
  useEffect(() => {
    if (trip === null) navigate(APP_PATHS.trip, { replace: true });
    else if (endCommand) navigate(lockingPath(endCommand), { replace: true });
  }, [trip, endCommand, navigate]);

  const stopFor = (err: ApiError): boolean => {
    const here = notHereOf(err.code, err.details);
    if (here) setStop({ ...here, stationId: guideStationId(err.code, err.details) });
    else if (err.code === "LOCATION_STALE") setStop({ kind: "stale" });
    else return false;
    return true;
  };

  const lock = () =>
    end.mutate(undefined, {
      onSuccess: (cmd) => navigate(lockingPath(cmd.command_id), { replace: true }),
      onError: (err) => {
        if (err instanceof ApiError && stopFor(err)) return;
        setMessage(errorText(err instanceof ApiError ? err.code : null));
      },
    });

  const shot = (file: File) => {
    setMessage(null);
    photo.mutate(
      { file },
      {
        onSuccess: (r) => {
          setMax(r.max_attempts);
          if (r.proceed) {
            lock();
            return;
          }
          setAttempt(r.attempt + 1);
          setMessage(T.retry);
        },
        onError: (err) => {
          if (err instanceof ApiError && err.code === "RETURN_PHOTO_LIMIT") {
            lock();
            return;
          }
          if (err instanceof ApiError && stopFor(err)) return;
          setMessage(errorText(err instanceof ApiError ? err.code : null));
        },
      },
    );
  };

  const station = trip?.station?.inside ? trip.station.station_name : null;
  return (
    <>
      <PhotoShot
        documentTitle={T.documentTitle}
        title={T.title}
        facing="environment"
        frame="vehicle"
        hint={T.hint}
        leave={{ label: T.back, icon: "back", onClick: () => navigate(APP_PATHS.trip) }}
        chip={station ? T.inStation(station) : null}
        attempt={attempt > 1 ? T.attempt(Math.min(attempt, max), max) : null}
        busy={photo.isPending || end.isPending}
        busyText={end.isPending ? T.locking : PHOTO_TEXT.checking}
        message={message}
        shotLabel={attempt > 1 ? PHOTO_TEXT.reshoot : PHOTO_TEXT.shoot}
        fileName="tra-xe.jpg"
        onShot={shot}
      />
      <NotHereDialog
        stop={stop}
        busy={end.isPending}
        onClose={() => navigate(APP_PATHS.trip)}
        onGuide={(id, name) =>
          navigate(APP_PATHS.trip, { state: { guide: { id, name: name ?? "" } satisfies GuideTo } })
        }
        onRetry={() => {
          setStop(null);
          lock();
        }}
      />
    </>
  );
}
