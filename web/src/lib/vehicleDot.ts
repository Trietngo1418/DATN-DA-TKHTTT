// Hình học chấm xe, nguồn DUY NHẤT cho cả linh kiện React (`VehicleDot`) lẫn ảnh chấm trên
// bản đồ MapLibre (DESIGN.md "Sáu trạng thái xe"; hình lấy từ mockups/admin-desktop.html).
// Hình của chấm mã hóa Loại xe: tròn (scooter điện), tam giác (xe đạp điện), vuông (xe đạp).
// Chế độ quản trị: màu và dấu bên trong mã hóa Trạng thái xe. Chế độ người thuê: màu theo Loại xe.
// Màu ghi bằng tên token (không phải mã màu) để React dùng `var(--color-…)`, còn bản đồ đổi ra
// mã màu thật lúc vẽ ảnh.

export type VehicleType = "e_scooter" | "e_bike" | "bike";
export type VehicleStatus =
  | "available"
  | "reserved"
  | "in_trip"
  | "low_battery"
  | "maintenance"
  | "offline";
export type DotMode = "admin" | "renter";

export const VEHICLE_TYPES: readonly VehicleType[] = ["e_scooter", "e_bike", "bike"];
export const VEHICLE_STATUSES: readonly VehicleStatus[] = [
  "available",
  "reserved",
  "in_trip",
  "low_battery",
  "maintenance",
  "offline",
];

/** Mọi token màu chấm xe dùng; test đối chiếu với tokens.css. */
export const DOT_COLOR_TOKENS = [
  "card",
  "ink",
  "ink-tertiary",
  "vehicle-teal",
  "status-available",
  "status-reserved",
  "status-in-use",
  "status-low-battery",
  "status-maintenance",
  "status-offline",
] as const;

/** Tên token màu trong tokens.css (bỏ tiền tố `--color-`). */
export type ColorToken =
  | "card"
  | "ink"
  | "ink-tertiary"
  | "vehicle-teal"
  | "status-available"
  | "status-reserved"
  | "status-in-use"
  | "status-low-battery"
  | "status-maintenance"
  | "status-offline";

export type DotNode =
  | { tag: "circle"; cx: number; cy: number; r: number }
  | { tag: "path"; d: string }
  | { tag: "rect"; x: number; y: number; width: number; height: number; rx: number };

export type DotPart = DotNode & {
  fill: ColorToken | "none";
  stroke?: ColorToken;
  strokeWidth?: number;
  dash?: string;
  /** Độ dài quy ước để nét đứt chia đều trên mọi hình. */
  pathLength?: number;
  linecap?: "round";
};

export type DotOptions = {
  vehicleType: VehicleType;
  status?: VehicleStatus;
  mode?: DotMode;
  /** Chấm nằm trên thẻ trắng ngà thay vì nền bản đồ. */
  onCard?: boolean;
};

const STATUS_FILL: Record<Exclude<VehicleStatus, "offline">, ColorToken> = {
  available: "status-available",
  reserved: "status-reserved",
  in_trip: "status-in-use",
  low_battery: "status-low-battery",
  maintenance: "status-maintenance",
};

const TYPE_FILL: Record<VehicleType, ColorToken> = {
  e_scooter: "vehicle-teal",
  e_bike: "ink",
  bike: "ink-tertiary",
};

function shape(type: VehicleType): DotNode {
  if (type === "e_scooter") return { tag: "circle", cx: 12, cy: 12, r: 8.5 };
  if (type === "e_bike") return { tag: "path", d: "M12 3 L21 19.5 H3 Z" };
  return { tag: "rect", x: 4, y: 4, width: 16, height: 16, rx: 3 };
}

function mark(status: VehicleStatus, type: VehicleType): DotPart | null {
  // Trọng tâm tam giác thấp hơn tâm khung; tam giác hẹp ở trên nên dấu nhỏ hơn để không chạm quầng.
  const tri = type === "e_bike";
  const cy = tri ? 14 : 12;
  if (status === "reserved") return { tag: "circle", cx: 12, cy, r: 2.8, fill: "card" };
  if (status === "low_battery") {
    return tri
      ? { tag: "rect", x: 9, y: cy, width: 6, height: 2.5, rx: 1, fill: "card" }
      : { tag: "rect", x: 8, y: cy - 1.5, width: 8, height: 3, rx: 1, fill: "card" };
  }
  if (status === "maintenance") {
    return {
      tag: "path",
      d: tri ? `M10 ${cy + 3} L13.6 ${cy - 2}` : `M9.2 ${cy + 3} L14.8 ${cy - 3}`,
      fill: "none",
      stroke: "card",
      strokeWidth: tri ? 2 : 2.4,
      linecap: "round",
    };
  }
  return null;
}

/** Các phần của chấm, vẽ theo thứ tự (khung 24 × 24). */
export function dotParts({
  vehicleType,
  status = "available",
  mode = "admin",
  onCard = false,
}: DotOptions): DotPart[] {
  const base = shape(vehicleType);
  if (mode === "renter") {
    return [{ ...base, fill: TYPE_FILL[vehicleType], stroke: "card", strokeWidth: 2.6 }];
  }
  if (status === "offline") {
    return [
      {
        ...base,
        fill: "card",
        stroke: "status-offline",
        strokeWidth: 2.6,
        dash: "2.4 1.6",
        pathLength: 24,
      },
    ];
  }
  // Pin yếu và bảo trì trên thẻ trắng: viền mực mảnh để đạt tương phản 3:1 cho đồ họa.
  const inkEdge = onCard && (status === "low_battery" || status === "maintenance");
  const parts: DotPart[] = [
    {
      ...base,
      fill: STATUS_FILL[status],
      stroke: inkEdge ? "ink" : "card",
      strokeWidth: inkEdge ? 1.4 : 2.6,
    },
  ];
  const m = mark(status, vehicleType);
  if (m) parts.push(m);
  return parts;
}

function geometryAttrs(p: DotNode): string {
  if (p.tag === "circle") return `cx="${p.cx}" cy="${p.cy}" r="${p.r}"`;
  if (p.tag === "path") return `d="${p.d}"`;
  return `x="${p.x}" y="${p.y}" width="${p.width}" height="${p.height}" rx="${p.rx}"`;
}

/** Chuỗi SVG của chấm, với màu đã đổi ra giá trị thật (dùng cho ảnh trên bản đồ). */
export function dotSvg(options: DotOptions, color: (t: ColorToken) => string, size = 24): string {
  const body = dotParts(options)
    .map((p) => {
      const attrs = [
        geometryAttrs(p),
        `fill="${p.fill === "none" ? "none" : color(p.fill)}"`,
        p.stroke ? `stroke="${color(p.stroke)}" stroke-width="${p.strokeWidth}"` : "",
        p.dash ? `stroke-dasharray="${p.dash}"` : "",
        p.pathLength ? `pathLength="${p.pathLength}"` : "",
        p.linecap ? `stroke-linecap="${p.linecap}"` : "",
        'stroke-linejoin="round"',
      ]
        .filter(Boolean)
        .join(" ");
      return `<${p.tag} ${attrs}/>`;
    })
    .join("");
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" width="${size}" height="${size}">${body}</svg>`;
}

/** Tên ảnh chấm trên bản đồ, duy nhất cho mỗi tổ hợp. */
export function dotImageId({
  vehicleType,
  status = "available",
  mode = "admin",
}: DotOptions): string {
  return mode === "renter" ? `dot-renter-${vehicleType}` : `dot-${vehicleType}-${status}`;
}
