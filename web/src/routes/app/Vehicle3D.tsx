// Điểm nhấn 3D của app người thuê (story 13.7; UX-DR11, UX-DR24, UX-DR26): khung xám bo tròn có chiếc
// xe đúng Loại xe. Ảnh tĩnh chụp từ chính khung 3D hiện ngay; khung 3D nạp lười rồi hiện đè lên khi đã
// vẽ xong, nên màn không chờ three.js. Không có WebGL hay GLB tải hỏng thì giữ ảnh tĩnh. Trang trí
// thuần: tên và trạng thái xe đã có bằng chữ ở màn, nên cả khung ẩn với trình đọc màn hình.
import {
  Component,
  type ComponentType,
  lazy,
  type ReactNode,
  Suspense,
  useCallback,
  useEffect,
  useState,
} from "react";
import type { VehicleType } from "@/components/VehicleDot";
import { cn } from "@/lib/utils";
import { hasWebGL } from "@/lib/webgl";
import type { Vehicle3DProps } from "./Vehicle3DCanvas";
import { prefersReducedMotion, VEHICLE_STILL } from "./vehicleModel";

// Mất mạng lúc nạp phần 3D thì không vẽ gì, ảnh tĩnh ở lại.
const Vehicle3DCanvas = lazy<ComponentType<Vehicle3DProps>>(() =>
  import("./Vehicle3DCanvas").catch(() => ({ default: () => null })),
);

/**
 * Nạp sẵn phần 3D (three.js) lúc máy rảnh sau khi bản đồ mở, để chạm chấm xe thì khung 3D kịp thay
 * ảnh tĩnh. Máy không có WebGL hay người dùng bật tiết kiệm dữ liệu thì bỏ qua; GLB vẫn nạp khi mở thẻ.
 */
export function prefetchVehicle3D(): () => void {
  const saveData = (navigator as { connection?: { saveData?: boolean } }).connection?.saveData;
  if (saveData || !hasWebGL()) return () => {};
  const run = () => void import("./Vehicle3DCanvas").catch(() => {});
  // Safari chưa có requestIdleCallback: chờ 2 giây.
  if (typeof window.requestIdleCallback === "function") {
    const id = window.requestIdleCallback(run, { timeout: 4000 });
    return () => window.cancelIdleCallback(id);
  }
  const id = setTimeout(run, 2000);
  return () => clearTimeout(id);
}

/** Khung 3D lỗi khi dựng (mất ngữ cảnh WebGL, trình duyệt chặn) thì về ảnh tĩnh, không làm hỏng màn. */
class Guard extends Component<{ onError: () => void; children: ReactNode }, { failed: boolean }> {
  state = { failed: false };
  static getDerivedStateFromError() {
    return { failed: true };
  }
  componentDidCatch() {
    this.props.onError();
  }
  render() {
    return this.state.failed ? null : this.props.children;
  }
}

export function Vehicle3D({
  type,
  unlocked = false,
  className,
  children,
}: {
  type: VehicleType;
  /** Chốt khóa bánh nhấc và dải đèn bạc hà (màn Đang mở khóa khi xe đã mở). */
  unlocked?: boolean;
  /** Chiều cao khung đặt bằng lớp, ví dụ "h-24 md:h-32". */
  className?: string;
  /** Lớp phủ nhỏ trên khung, ví dụ vòng chờ ở góc. */
  children?: ReactNode;
}) {
  const [gl] = useState(hasWebGL);
  const [reduced, setReduced] = useState(prefersReducedMotion);
  const [ready, setReady] = useState(false);
  const [failed, setFailed] = useState(false);
  const onReady = useCallback(() => setReady(true), []);
  const onError = useCallback(() => setFailed(true), []);

  useEffect(() => {
    const mq = window.matchMedia?.("(prefers-reduced-motion: reduce)");
    if (!mq) return;
    const on = () => setReduced(mq.matches);
    mq.addEventListener("change", on);
    return () => mq.removeEventListener("change", on);
  }, []);

  // Đổi Loại xe (mở thẻ xe khác) thì chờ khung mới vẽ xong rồi mới bỏ ảnh tĩnh.
  // biome-ignore lint/correctness/useExhaustiveDependencies: chạy lại theo Loại xe.
  useEffect(() => {
    setReady(false);
    setFailed(false);
  }, [type]);

  const live = gl && !failed;
  return (
    <div
      aria-hidden
      data-vehicle3d={ready && live ? "3d" : "still"}
      className={cn(
        "relative isolate overflow-hidden rounded-2xl bg-mist",
        className,
      )}
    >
      {/* Bóng mềm dưới bánh xe, chung cho ảnh tĩnh và khung 3D. */}
      <span className="absolute bottom-[4%] left-1/2 h-[8%] w-[46%] -translate-x-1/2 rounded-[50%] bg-ink/12 blur-md" />
      <img
        src={VEHICLE_STILL[type]}
        alt=""
        draggable={false}
        className={cn(
          "absolute inset-0 size-full object-contain transition-opacity duration-300 motion-reduce:transition-none",
          ready && live && "opacity-0",
        )}
      />
      {live ? (
        <div
          className={cn(
            "absolute inset-0 transition-opacity duration-300 motion-reduce:transition-none",
            ready ? "opacity-100" : "opacity-0",
          )}
        >
          <Guard key={type} onError={onError}>
            <Suspense fallback={null}>
              <Vehicle3DCanvas
                key={type}
                type={type}
                unlocked={unlocked}
                reduced={reduced}
                onReady={onReady}
                onError={onError}
              />
            </Suspense>
          </Guard>
        </div>
      ) : null}
      {children}
    </div>
  );
}
