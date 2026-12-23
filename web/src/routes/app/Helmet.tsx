// Màn chụp Ảnh đội mũ (NT-08, story 9.4): sau khi kiểm điều kiện mở khóa đạt, xe đạp điện bắt
// buộc chụp (có nút đóng để hủy), xe đạp thường hiện bước này nhưng bỏ qua được; scooter điện
// không qua màn này. Máy ảnh trước, khung bầu dục. AI chấm ≤ 10 giây: đạt thì gửi lệnh mở khóa
// kèm `helmet_check_id` và sang màn Đang mở khóa; chưa thấy mũ hay AI lỗi thì mời chụp lại.
import { useState } from "react";
import { Navigate, useNavigate, useParams, useSearchParams } from "react-router";
import { ApiError } from "@/api/client";
import { usePublicVehicle } from "@/api/renter";
import { useHelmetCheck, useStartUnlock } from "@/api/trips";
import { Button } from "@/components/Button";
import { errorText } from "@/copy/errors";
import { PHOTO_TEXT, HELMET_TEXT as T } from "@/copy/trip";
import { normalizeVehicleCode } from "@/lib/unlock";
import { PhotoShot } from "./PhotoShot";
import { homePath, pickPath, unlockingPath } from "./paths";

export default function Helmet() {
  const navigate = useNavigate();
  const code = normalizeVehicleCode(useParams().code ?? "") ?? "";
  const destination = useSearchParams()[0].get("den") ?? "";
  const vehicle = usePublicVehicle(code);
  const helmet = useHelmetCheck();
  const start = useStartUnlock();
  const [message, setMessage] = useState<string | null>(null);
  const [tries, setTries] = useState(0);
  const optional = vehicle.data?.vehicle_type === "bike";

  const unlock = (helmetCheckId: string | null) =>
    start.mutate(
      {
        vehicle_code: code,
        ...(helmetCheckId ? { helmet_check_id: helmetCheckId } : {}),
        destination_station_id: destination,
      },
      {
        onSuccess: (cmd) => navigate(unlockingPath(cmd.command_id, destination), { replace: true }),
        onError: (err) => setMessage(errorText(err instanceof ApiError ? err.code : null)),
      },
    );

  const shot = (file: File) => {
    setMessage(null);
    helmet.mutate(
      { code, file },
      {
        onSuccess: (r) => {
          setTries((n) => n + 1);
          if (r.passed) unlock(r.id);
          else setMessage(r.status === "error" ? T.error : T.fail);
        },
        onError: (err) => setMessage(errorText(err instanceof ApiError ? err.code : null)),
      },
    );
  };

  const busy = helmet.isPending || start.isPending;
  // Vào thẳng bằng link cũ, chưa có nơi đến: hỏi nơi đến trước.
  if (!destination) return <Navigate to={homePath({ xe: code })} replace />;
  return (
    <PhotoShot
      documentTitle={T.documentTitle}
      title={T.title}
      facing="user"
      frame="helmet"
      hint={T.hint}
      leave={{
        label: T.close,
        icon: "x",
        onClick: () => navigate(pickPath(destination, { xe: code })),
      }}
      chip={code ? T.forCode(code) : null}
      busy={busy}
      busyText={start.isPending ? T.unlocking : PHOTO_TEXT.checking}
      message={message ?? (vehicle.data ? (optional ? T.optional : T.required) : null)}
      shotLabel={tries > 0 ? PHOTO_TEXT.reshoot : PHOTO_TEXT.shoot}
      fileName="doi-mu.jpg"
      onShot={shot}
      secondary={
        optional ? (
          <Button
            variant="ghost"
            className="w-full max-w-[420px] border-card text-card hover:border-card hover:bg-card/10 hover:text-card"
            disabled={busy}
            onClick={() => unlock(null)}
          >
            {T.skip}
          </Button>
        ) : null
      }
    />
  );
}
