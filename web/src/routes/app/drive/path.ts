// Tìm đường xe đi được từ A tới B cho vạch chỉ đường của màn lái: hàm thuần, có test. Tuyến của máy chủ
// là tuyến trên bản đồ, đi thẳng qua bậc thang và bồn cây, nên cảnh 3D tự tìm trên mặt đất thật.
// A* trên lưới vuông, ô chỉ dò khi cần tới; xong thì kéo thẳng những đoạn nhìn thông nhau rồi bo góc.
import { finish, type Work } from "./slices";

export type Spot = { x: number; z: number };
/** Mặt đất tại một điểm: cao độ và mức ngại đi (1 là đường, cao hơn là cỏ hay sát tường); null là không đi được. */
export type Cell = { y: number; cost: number } | null;

/** Cạnh ô lưới (m), độ dốc nhiều nhất giữa hai ô kề (m trên m), số ô mở nhiều nhất. */
const GRID = 1;
const SLOPE = 0.18;
const MAX_OPEN = 40_000;
/** Đoạn kéo thẳng dò dày bao nhiêu (m). */
const SIGHT_STEP = 0.5;

const NEXT = [
  [1, 0],
  [-1, 0],
  [0, 1],
  [0, -1],
  [1, 1],
  [1, -1],
  [-1, 1],
  [-1, -1],
] as const;

/** Hàng đợi ưu tiên nhỏ nhất ra trước (đống nhị phân). */
class Heap {
  private readonly key: number[] = [];
  private readonly val: number[] = [];
  get size() {
    return this.val.length;
  }
  push(key: number, val: number): void {
    let i = this.val.length;
    this.key.push(key);
    this.val.push(val);
    while (i > 0) {
      const up = (i - 1) >> 1;
      if (this.key[up] <= this.key[i]) break;
      this.swap(i, up);
      i = up;
    }
  }
  pop(): number {
    const top = this.val[0];
    const k = this.key.pop() as number;
    const v = this.val.pop() as number;
    if (this.val.length) {
      this.key[0] = k;
      this.val[0] = v;
      for (let i = 0; ; ) {
        const l = i * 2 + 1;
        const r = l + 1;
        let m = i;
        if (l < this.key.length && this.key[l] < this.key[m]) m = l;
        if (r < this.key.length && this.key[r] < this.key[m]) m = r;
        if (m === i) break;
        this.swap(i, m);
        i = m;
      }
    }
    return top;
  }
  private swap(a: number, b: number): void {
    [this.key[a], this.key[b]] = [this.key[b], this.key[a]];
    [this.val[a], this.val[b]] = [this.val[b], this.val[a]];
  }
}

/** Nhớ kết quả dò ở các điểm mét chẵn: dò mặt đất và vật cản chiếm gần hết thời gian tìm đường, mà cảnh thì đứng
 * yên. Lần tìm đầu mất cả giây, tìm lại giữa đường chỉ còn vài chục mili giây. */
export function remember(
  cellAt: (x: number, z: number) => Cell,
  open: (a: Spot, b: Spot) => boolean,
): { cellAt: typeof cellAt; open: typeof open } {
  const whole = (p: Spot) => Number.isInteger(p.x) && Number.isInteger(p.z);
  const cells = new Map<string, Cell>();
  const ways = new Map<string, boolean>();
  return {
    cellAt: (x, z) => {
      if (!whole({ x, z })) return cellAt(x, z);
      const k = `${x},${z}`;
      let c = cells.get(k);
      if (c === undefined) {
        c = cellAt(x, z);
        cells.set(k, c);
      }
      return c;
    },
    open: (a, b) => {
      if (!whole(a) || !whole(b)) return open(a, b);
      const k = `${a.x},${a.z},${b.x},${b.z}`;
      let o = ways.get(k);
      if (o === undefined) {
        o = open(a, b);
        ways.set(k, o);
      }
      return o;
    },
  };
}

/** Quanh `from` có thông ra ngoài không: loang tới khi đủ `want` ô. Hụt nghĩa là hốc kín (sân trong, gầm
 * ban công) hay chỗ không đứng được, và biết sau vài chục ô thay vì để A* lục hết khuôn viên. */
export function* spreads(
  from: Spot,
  cellAt: (x: number, z: number) => Cell,
  open: (a: Spot, b: Spot) => boolean = () => true,
  want = 300,
): Work<boolean> {
  const first = cellAt(from.x, from.z);
  if (!first) return false;
  const ox = Math.round(from.x);
  const oz = Math.round(from.z);
  const seen = new Set(["0,0"]);
  const queue = [{ i: 0, k: 0, y: first.y }];
  for (let n = 0; n < queue.length; n++) {
    if (queue.length >= want) return true;
    yield;
    const { i, k, y } = queue[n];
    const p = { x: ox + i * GRID, z: oz + k * GRID };
    for (const [di, dk] of NEXT.slice(0, 4)) {
      const key = `${i + di},${k + dk}`;
      if (seen.has(key)) continue;
      const q = { x: p.x + di * GRID, z: p.z + dk * GRID };
      const c = cellAt(q.x, q.z);
      if (!c || Math.abs(c.y - y) > SLOPE * GRID || !open(p, q)) continue;
      seen.add(key);
      queue.push({ i: i + di, k: k + dk, y: c.y });
    }
  }
  return false;
}

export const opensOut = (...a: Parameters<typeof spreads>): boolean => finish(spreads(...a));
export const findPath = (...a: Parameters<typeof searchPath>): Spot[] | null =>
  finish(searchPath(...a));

/** Đường từ `from` tới `to`, tìm từng bước (`slices.ts`); null là không tới được. `near` là coi như tới khi còn cách đích bấy nhiêu (m). */
export function* searchPath(
  from: Spot,
  to: Spot,
  cellAt: (x: number, z: number) => Cell,
  /** Đoạn a → b không có vật cản (thân cây, cọc, tường) trong bề ngang xe. */
  open: (a: Spot, b: Spot) => boolean = () => true,
  near = 1.5,
): Work<Spot[] | null> {
  // Lưới neo ở mét chẵn để lần tìm sau gặp lại đúng những ô đã dò (`remember`); mã ô gói hai số nguyên vào một.
  const W = 4096;
  const ox = Math.round(from.x);
  const oz = Math.round(from.z);
  const id = (i: number, k: number) => (i + W / 2) * W + (k + W / 2);
  const at = (n: number): Spot => ({
    x: ox + (Math.floor(n / W) - W / 2) * GRID,
    z: oz + ((n % W) - W / 2) * GRID,
  });
  const cells = new Map<number, Cell>();
  const cell = (n: number): Cell => {
    let c = cells.get(n);
    if (c === undefined) {
      const p = at(n);
      c = cellAt(p.x, p.z);
      cells.set(n, c);
    }
    return c;
  };
  const first = id(0, 0);
  // Chỗ xuất phát luôn đi được: xe đang đứng ở đó.
  cells.set(first, cellAt(from.x, from.z) ?? { y: 0, cost: 1 });
  const g = new Map<number, number>([[first, 0]]);
  const prev = new Map<number, number>();
  const done = new Set<number>();
  const queue = new Heap();
  queue.push(Math.hypot(to.x - from.x, to.z - from.z), first);
  let last = -1;
  while (queue.size && done.size < MAX_OPEN) {
    const n = queue.pop();
    if (done.has(n)) continue;
    yield;
    done.add(n);
    const p = at(n);
    if (Math.hypot(p.x - to.x, p.z - to.z) <= near) {
      last = n;
      break;
    }
    const here = cell(n) as NonNullable<Cell>;
    for (const [di, dk] of NEXT) {
      const m = n + di * W + dk;
      if (done.has(m)) continue;
      const c = cell(m);
      if (!c) continue;
      const len = Math.hypot(di, dk) * GRID;
      if (Math.abs(c.y - here.y) > SLOPE * len) continue;
      // Đi chéo thì hai ô bên cạnh cũng phải trống, để không cắt góc tường.
      if (di && dk && !(cell(n + di * W) && cell(n + dk))) continue;
      const cost = (g.get(n) as number) + (len * (c.cost + here.cost)) / 2;
      if (cost >= (g.get(m) ?? Number.POSITIVE_INFINITY)) continue;
      const q = at(m);
      if (!open(p, q)) continue;
      g.set(m, cost);
      prev.set(m, n);
      queue.push(cost + Math.hypot(q.x - to.x, q.z - to.z), m);
    }
  }
  if (last < 0) return null;
  const path: Spot[] = [];
  for (let n: number | undefined = last; n !== undefined; n = prev.get(n)) path.push(at(n));
  path.reverse();
  path[0] = { ...from };
  if (cellAt(to.x, to.z)) path.push({ ...to });
  return yield* round(yield* straighten(path, cellAt, open), cellAt, open);
}

/** Bỏ bớt điểm giữa khi hai điểm nhìn thông nhau, không đắt hơn đi theo lưới. */
function* straighten(
  path: readonly Spot[],
  cellAt: (x: number, z: number) => Cell,
  open: (a: Spot, b: Spot) => boolean,
): Work<Spot[]> {
  const seen = new Map<string, Cell>();
  const cell = (x: number, z: number) => {
    const k = `${Math.round(x * 2)},${Math.round(z * 2)}`;
    let c = seen.get(k);
    if (c === undefined) {
      c = cellAt(x, z);
      seen.set(k, c);
    }
    return c;
  };
  const clear = (a: Spot, b: Spot) => {
    const len = Math.hypot(b.x - a.x, b.z - a.z);
    const n = Math.ceil(len / SIGHT_STEP);
    let was: Cell = null;
    for (let i = 0; i <= n; i++) {
      const t = n ? i / n : 0;
      const c = cell(a.x + (b.x - a.x) * t, a.z + (b.z - a.z) * t);
      if (!c || c.cost > 1) return false;
      if (was && Math.abs(c.y - was.y) > SLOPE * SIGHT_STEP + 0.09) return false;
      was = c;
    }
    return open(a, b);
  };
  const out = [path[0]];
  for (let i = 0; i < path.length - 1; ) {
    let j = i + 1;
    // Nhìn xa dần, tối đa 40 điểm: đủ cho một đoạn đường thẳng trong khuôn viên.
    for (let k = i + 2; k < Math.min(path.length, i + 40); k++) {
      if (clear(path[i], path[k])) j = k;
      yield;
    }
    out.push(path[j]);
    i = j;
  }
  return out;
}

/** Bo góc hai lượt, giữ hai đầu. Góc nào cắt qua chỗ không đi được (sát mép tường) thì để nguyên. */
function* round(
  path: Spot[],
  cellAt: (x: number, z: number) => Cell,
  open: (a: Spot, b: Spot) => boolean,
): Work<Spot[]> {
  const toward = (a: Spot, b: Spot, cut: number): Spot => {
    const len = Math.hypot(b.x - a.x, b.z - a.z) || 1;
    const k = Math.min(0.3, cut / len);
    return { x: a.x + (b.x - a.x) * k, z: a.z + (b.z - a.z) * k };
  };
  let p = path;
  for (const cut of [2, 0.7]) {
    const q = [p[0]];
    for (let i = 1; i + 1 < p.length; i++) {
      const a = toward(p[i], p[i - 1], cut);
      const b = toward(p[i], p[i + 1], cut);
      const free = [0, 0.25, 0.5, 0.75, 1].every(
        (t) => cellAt(a.x + (b.x - a.x) * t, a.z + (b.z - a.z) * t)?.cost === 1,
      );
      if (free && open(a, b)) q.push(a, b);
      else q.push(p[i]);
      yield;
    }
    if (p.length > 1) q.push(p[p.length - 1]);
    p = q;
  }
  return p;
}

/** Đoạn còn phải đi: khoảng cách tới đường, điểm trước mặt cách `ahead` mét, chiều dài còn lại. */
export function along(
  path: readonly Spot[],
  x: number,
  z: number,
  ahead: number,
): { off: number; next: Spot; left: number } {
  let off = Number.POSITIVE_INFINITY;
  let seg = 0;
  let foot: Spot = path[0];
  for (let i = 0; i + 1 < path.length; i++) {
    const a = path[i];
    const b = path[i + 1];
    const dx = b.x - a.x;
    const dz = b.z - a.z;
    const t = Math.max(
      0,
      Math.min(1, ((x - a.x) * dx + (z - a.z) * dz) / (dx * dx + dz * dz || 1)),
    );
    const p = { x: a.x + dx * t, z: a.z + dz * t };
    const d = Math.hypot(p.x - x, p.z - z);
    if (d < off) {
      off = d;
      seg = i;
      foot = p;
    }
  }
  let left = 0;
  let next: Spot | null = null;
  let p = foot;
  for (let i = seg + 1; i < path.length; i++) {
    const q = path[i];
    const len = Math.hypot(q.x - p.x, q.z - p.z);
    if (!next && left + len >= ahead) {
      const t = (ahead - left) / (len || 1);
      next = { x: p.x + (q.x - p.x) * t, z: p.z + (q.z - p.z) * t };
    }
    left += len;
    p = q;
  }
  return { off, next: next ?? path[path.length - 1], left };
}
