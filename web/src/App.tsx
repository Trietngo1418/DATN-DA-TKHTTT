// Trang trống tạm cho ba khu. Story 1.6 thay bằng ba cây route React Router tải lười.

type Area = { title: string; note: string };

const AREAS: Record<"landing" | "app" | "admin", Area> = {
  landing: { title: "Xe hai bánh UEH", note: "Trang mở đầu đang được dựng." },
  app: { title: "App người thuê", note: "Bản đồ xe đang được dựng." },
  admin: { title: "Web quản trị", note: "Bản đồ đội xe đang được dựng." },
};

export function areaOf(rawPath: string): keyof typeof AREAS {
  const pathname = rawPath.toLowerCase();
  if (pathname === "/app" || pathname.startsWith("/app/")) return "app";
  if (pathname === "/admin" || pathname.startsWith("/admin/")) return "admin";
  return "landing";
}

export function App() {
  const area = AREAS[areaOf(window.location.pathname)];
  return (
    <main style={{ fontFamily: "system-ui, sans-serif", padding: 32, color: "#0d0d0c" }}>
      <h1>{area.title}</h1>
      <p>{area.note}</p>
    </main>
  );
}
