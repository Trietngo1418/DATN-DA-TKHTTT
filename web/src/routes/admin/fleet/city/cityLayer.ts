// Lớp three.js của bản đồ 3D toàn vùng, vẽ chung bộ đệm độ sâu với MapLibre (custom layer): sương xa trên
// mặt đất, nhà khối từng ô (mái và tường lấy màu ảnh vệ tinh), bóng nhà, mô hình Cơ sở N và ký túc xá,
// và mô hình Xe khi nhìn gần. Dựng lưới và ghép ảnh chạy trong worker; ở đây chỉ còn đưa lên GPU.
import type { CustomLayerInterface, CustomRenderMethodInput, Map as MapLibre } from "maplibre-gl";
import {
  BackSide,
  BufferAttribute,
  BufferGeometry,
  Color,
  DirectionalLight,
  DoubleSide,
  Frustum,
  Group,
  HemisphereLight,
  LinearFilter,
  LinearMipmapLinearFilter,
  Matrix4,
  Mesh,
  NoToneMapping,
  NotEqualStencilFunc,
  type Object3D,
  PerspectiveCamera,
  PlaneGeometry,
  PMREMGenerator,
  ReplaceStencilOp,
  Scene,
  ShaderMaterial,
  Sphere,
  SphereGeometry,
  Texture,
  Vector2,
  Vector3,
  WebGLRenderer,
} from "three";
import { TILE_BOUNDS, TILES_PATH } from "@/map/style";
import type { CityReply, CityRequest } from "./city.worker";
import { type CityPalette, GRADE, type Ground, metersPerPixel } from "./cityStyle";
import { lngLatToMerc, sceneToWorldMatrix, tileFrame, worldToMercMatrix } from "./frame";
import { eyeOf, photoLevel, SUN, shadowSlide } from "./view";

export const CITY_LAYER_ID = "city-3d";
/** Mức ô sâu nhất của tệp nền: mọi mặt bằng nhà nằm ở mức này. */
const Z = 15;
const GROW_MS = 900;
const FADE_MS = 500;

const VERT = /* glsl */ `
attribute vec4 info;
uniform float uGrow;
varying vec2 vUv;
varying vec3 vN;
varying vec4 vInfo;
varying vec3 vP;
void main() {
  vec3 p = position;
  p.y *= uGrow;
  vUv = uv;
  vN = normal;
  vInfo = info;
  vec4 w = modelMatrix * vec4(p, 1.0);
  vP = w.xyz;
  gl_Position = projectionMatrix * viewMatrix * w;
}`;

const FRAG = /* glsl */ `
uniform sampler2D uMap;
uniform float uPhoto;
uniform vec3 uGrade;
uniform vec3 uRoof;
uniform vec3 uWall;
uniform vec3 uGlass;
uniform vec3 uHaze;
uniform vec2 uFog;
uniform vec3 uEye;
uniform vec3 uSun;
varying vec2 vUv;
varying vec3 vN;
varying vec4 vInfo;
varying vec3 vP;
float band(float x, float lo, float hi, float w) {
  return smoothstep(lo - w, lo + w, x) * (1.0 - smoothstep(hi - w, hi + w, x));
}
void main() {
  vec3 photo = texture2D(uMap, vUv).rgb;
  // Cùng phép chỉnh màu với lớp ảnh của MapLibre để mái không lệch tông với mặt đất.
  photo += (photo.r + photo.g + photo.b) / 3.0 * uGrade.x - photo * uGrade.x;
  photo = (photo - 0.5) * uGrade.y + 0.5;
  photo = mix(vec3(uGrade.z), vec3(1.0), photo);
  vec3 col;
  float seed = vInfo.w;
  if (vN.y > 0.5) {
    col = mix(uRoof * (0.965 + 0.035 * seed), photo, uPhoto);
  } else {
    // Tường: pha màu mái với màu sơn sáng, nhà nào ra nhà nấy theo hạt giống.
    vec3 paint = uWall * (0.92 + 0.1 * seed);
    // Nhìn xa thì tường về hẳn màu ảnh, không để nghìn mặt tường trắng làm nhiễu thành phố.
    float close = 1.0 - smoothstep(1800.0, 5500.0, distance(vP, uEye));
    vec3 wall = mix(paint, mix(photo * 1.08 + 0.03, paint, 0.5 * close), uPhoto);
    float y = vInfo.y;
    float fw = fwidth(y);
    float along = vInfo.x + seed * 7.0;
    float fa = fwidth(along);
    // Dải cửa sổ mỗi tầng; nhìn xa thì tan vào màu tường.
    float near = 1.0 - smoothstep(0.35, 1.3, max(fw, fa * 0.6));
    float floorY = fract(y / 3.3);
    float bay = fract(along / 2.7);
    float win = band(floorY, 0.32, 0.8, fw / 3.3 + 0.01) * band(bay, 0.2, 0.8, fa / 2.7 + 0.01);
    win *= step(y, vInfo.z - 0.9);
    vec3 glass = mix(uGlass, wall * 0.55, 0.45);
    col = mix(wall * mix(0.93, 1.0, near), glass, win * near * mix(0.4, 0.7, uPhoto));
    float ndl = max(dot(vN, uSun), 0.0);
    col *= mix(0.8, 0.7, uPhoto) + 0.34 * ndl;
    col *= mix(0.78, 1.0, smoothstep(0.0, 7.0, y));
  }
  float d = distance(vP.xz, uEye.xz);
  float f = smoothstep(uFog.x, uFog.y, d);
  gl_FragColor = vec4(mix(col, uHaze, f), 1.0);
}`;

/** Bóng nhà: đạp dẹt cả khối xuống mặt đất theo hướng nắng; stencil giữ một lớp mực dù chồng nhiều nhà. */
const SHADOW_VERT = /* glsl */ `
uniform float uGrow;
uniform vec2 uSlide;
void main() {
  vec3 p = position;
  p.xz += uSlide * p.y * uGrow;
  p.y = 0.0;
  gl_Position = projectionMatrix * viewMatrix * modelMatrix * vec4(p, 1.0);
}`;
const SHADOW_FRAG = /* glsl */ `
uniform float uInk;
void main() { gl_FragColor = vec4(0.03, 0.04, 0.08, uInk); }`;

const HAZE_VERT = /* glsl */ `
varying vec3 vP;
void main() {
  vec4 w = modelMatrix * vec4(position, 1.0);
  vP = w.xyz;
  gl_Position = projectionMatrix * viewMatrix * w;
}`;
const HAZE_FRAG = /* glsl */ `
uniform vec3 uHaze;
uniform vec2 uFog;
uniform vec3 uEye;
varying vec3 vP;
void main() {
  float f = smoothstep(uFog.x, uFog.y, distance(vP.xz, uEye.xz));
  gl_FragColor = vec4(uHaze, f);
}`;

type Tile = {
  key: string;
  x: number;
  y: number;
  cx: number;
  cz: number;
  size: number;
  mesh: Mesh | null;
  shadow: Mesh | null;
  born: number;
  /** Mức ảnh đang dùng (0: chưa có) và mức đang chờ. */
  level: number;
  pending: number;
  photoAt: number;
};

type Pending = (r: CityReply) => void;

function lonLatTiles(): { x: number; y: number }[] {
  const n = 2 ** Z;
  const a = lngLatToMerc(TILE_BOUNDS[0][0], TILE_BOUNDS[1][1]);
  const b = lngLatToMerc(TILE_BOUNDS[1][0], TILE_BOUNDS[0][1]);
  const out: { x: number; y: number }[] = [];
  for (let x = Math.floor(a.x * n); x <= Math.floor(b.x * n); x++)
    for (let y = Math.floor(a.y * n); y <= Math.floor(b.y * n); y++) out.push({ x, y });
  return out;
}

export class CityLayer implements CustomLayerInterface {
  readonly id = CITY_LAYER_ID;
  readonly type = "custom" as const;
  readonly renderingMode = "3d" as const;

  readonly scene = new Scene();
  /** Bóng nhà rồi sương trên mặt đất: vẽ trước mọi khối, vì three.js luôn vẽ vật trong suốt sau cùng. */
  private readonly groundScene = new Scene();
  readonly camera = new PerspectiveCamera();
  /** Vị trí mắt trong hệ của lớp (m), cập nhật mỗi khung. */
  readonly eye = new Vector3();
  /** Nhóm đặt theo hệ `three/geo.ts` (mô hình cơ sở, Xe). */
  readonly campus = new Group();
  onFrame: ((now: number, layer: CityLayer) => boolean) | null = null;

  private map: MapLibre | null = null;
  private renderer: WebGLRenderer | null = null;
  private readonly toMerc = new Matrix4().fromArray(worldToMercMatrix());
  private readonly pv = new Matrix4();
  private readonly frustum = new Frustum();
  private readonly tiles: Tile[] = [];
  private readonly haze: Mesh<PlaneGeometry, ShaderMaterial>;
  private readonly shared: Record<string, { value: unknown }>;
  private readonly blank = new Texture();
  private ground: Ground;
  private photoMix: number;
  private meshWorker: Worker | null = null;
  private photoWorker: Worker | null = null;
  private readonly waiting = new Map<number, Pending>();
  private seq = 0;
  private photosBusy = 0;
  private lastPlan = 0;
  private lastFrame = 0;
  private bakeShadow = false;
  private readonly sun = new DirectionalLight(0xffffff, 3);

  constructor(
    palette: CityPalette & { glass: string },
    ground: Ground,
    private readonly reduced: boolean,
  ) {
    this.ground = ground;
    this.photoMix = ground === "satellite" ? 1 : 0;
    const rgb = (hex: string) => {
      // Giữ nguyên trị sRGB: ảnh vệ tinh và khung MapLibre đều không đổi sang tuyến tính.
      const c = new Color();
      c.setStyle(hex);
      c.convertLinearToSRGB();
      return new Vector3(c.r, c.g, c.b);
    };
    this.shared = {
      uRoof: { value: rgb(palette.roof) },
      uWall: { value: rgb(palette.wall) },
      uGlass: { value: rgb(palette.glass) },
      uHaze: { value: rgb(palette.haze) },
      uFog: { value: new Vector2(3000, 12000) },
      uEye: { value: this.eye },
      uSun: { value: new Vector3(...SUN) },
      uInk: { value: 0.2 },
      // Hệ số như trong shader raster của MapLibre.
      uGrade: {
        value: new Vector3(
          GRADE.saturation > 0 ? 1 - 1 / (1.001 - GRADE.saturation) : -GRADE.saturation,
          GRADE.contrast > 0 ? 1 / (1 - GRADE.contrast) : 1 + GRADE.contrast,
          GRADE.lift,
        ),
      },
    };
    this.haze = new Mesh(
      new PlaneGeometry(2, 2).rotateX(-Math.PI / 2),
      new ShaderMaterial({
        vertexShader: HAZE_VERT,
        fragmentShader: HAZE_FRAG,
        uniforms: this.shared as ShaderMaterial["uniforms"],
        transparent: true,
        depthTest: false,
        depthWrite: false,
        toneMapped: false,
      }),
    );
    this.haze.renderOrder = 10;
    this.haze.frustumCulled = false;
    this.haze.scale.setScalar(90_000);
    this.groundScene.add(this.haze);

    this.campus.matrixAutoUpdate = false;
    this.campus.matrix.fromArray(sceneToWorldMatrix());
    this.scene.add(this.campus);
    this.scene.add(new HemisphereLight(0xeaf2ff, 0xb9b3a4, 1.5));
    this.scene.environmentIntensity = 0.75;
    this.sun.position.set(SUN[0] * 400, SUN[1] * 400, SUN[2] * 400 + 100);
    this.sun.target.position.set(20, 0, 100);
    this.sun.castShadow = true;
    this.sun.shadow.mapSize.set(4096, 4096);
    Object.assign(this.sun.shadow.camera, {
      left: -260,
      right: 260,
      top: 260,
      bottom: -260,
      near: 50,
      far: 900,
    });
    this.sun.shadow.bias = -0.0004;
    this.sun.shadow.normalBias = 0.25;
    this.scene.add(this.sun, this.sun.target);
    this.scene.matrixWorldAutoUpdate = true;
  }

  onAdd(map: MapLibre, gl: WebGL2RenderingContext): void {
    this.map = map;
    const r = new WebGLRenderer({ canvas: map.getCanvas(), context: gl, antialias: true });
    r.autoClear = false;
    r.toneMapping = NoToneMapping;
    r.shadowMap.enabled = true;
    r.shadowMap.autoUpdate = false;
    this.renderer = r;
    this.meshWorker = this.spawn();
    this.photoWorker = this.spawn();
    void this.loadTiles();
  }

  onRemove(): void {
    this.meshWorker?.terminate();
    this.photoWorker?.terminate();
    this.meshWorker = null;
    this.photoWorker = null;
    this.waiting.clear();
    for (const t of this.tiles) {
      t.mesh?.geometry.dispose();
      const m = t.mesh?.material as ShaderMaterial | undefined;
      (m?.uniforms.uMap.value as Texture | undefined)?.dispose();
      m?.dispose();
      (t.shadow?.material as ShaderMaterial | undefined)?.dispose();
    }
    this.tiles.length = 0;
    this.haze.geometry.dispose();
    this.haze.material.dispose();
    this.sun.shadow.map?.dispose();
    this.scene.environment?.dispose();
    this.renderer?.dispose();
    this.renderer = null;
    this.map = null;
  }

  setGround(ground: Ground, palette: CityPalette): void {
    this.ground = ground;
    const c = new Color().setStyle(palette.haze).convertLinearToSRGB();
    (this.shared.uHaze.value as Vector3).set(c.r, c.g, c.b);
    this.map?.triggerRepaint();
  }

  /** Thêm mô hình vào hệ Cơ sở N rồi nướng lại bóng đổ một lần. */
  addCampusModel(root: Object3D): void {
    this.campus.add(root);
    this.bakeShadow = true;
    this.map?.triggerRepaint();
  }

  private spawn(): Worker {
    const w = new Worker(new URL("./city.worker.ts", import.meta.url), { type: "module" });
    w.onmessage = (e: MessageEvent<CityReply>) => {
      const done = this.waiting.get(e.data.seq);
      this.waiting.delete(e.data.seq);
      done?.(e.data);
    };
    return w;
  }

  private ask(
    w: Worker | null,
    r: CityRequest extends infer R ? (R extends CityRequest ? Omit<R, "seq"> : never) : never,
  ): Promise<CityReply> {
    const seq = ++this.seq;
    return new Promise((resolve) => {
      if (!w) return;
      this.waiting.set(seq, resolve);
      w.postMessage({ ...r, seq });
    });
  }

  private async loadTiles(): Promise<void> {
    const c = this.map?.getCenter();
    if (!c) return;
    const at = lngLatToMerc(c.lng, c.lat);
    const n = 2 ** Z;
    const list = lonLatTiles().sort(
      (a, b) =>
        Math.hypot(a.x + 0.5 - at.x * n, a.y + 0.5 - at.y * n) -
        Math.hypot(b.x + 0.5 - at.x * n, b.y + 0.5 - at.y * n),
    );
    for (const { x, y } of list) {
      const f = tileFrame(Z, x, y);
      const r = await this.ask(this.meshWorker, {
        kind: "tile",
        tiles: `${window.location.origin}${TILES_PATH}`,
        z: Z,
        x,
        y,
        sizeM: f.size,
      });
      if (!this.map || r.kind !== "tile") return;
      if (!r.mesh?.count) continue;
      const g = new BufferGeometry();
      g.setAttribute("position", new BufferAttribute(r.mesh.position, 3));
      g.setAttribute("normal", new BufferAttribute(r.mesh.normal, 4, true));
      g.setAttribute("uv", new BufferAttribute(r.mesh.uv, 2));
      g.setAttribute("info", new BufferAttribute(r.mesh.info, 4));
      g.setIndex(new BufferAttribute(r.mesh.index, 1));
      const h = r.mesh.maxHeight;
      g.boundingSphere = new Sphere(
        new Vector3(f.size / 2, h / 2, f.size / 2),
        Math.hypot(f.size * 0.75, h / 2),
      );
      const uniforms = {
        ...this.shared,
        uGrow: { value: this.reduced ? 1 : 0.02 },
        uMap: { value: this.blank },
        uPhoto: { value: 0 },
        uSlide: { value: shadowSlide() },
      };
      const mesh = new Mesh(
        g,
        new ShaderMaterial({
          vertexShader: VERT,
          fragmentShader: FRAG,
          uniforms,
          side: DoubleSide,
          toneMapped: false,
        }),
      );
      const shadow = new Mesh(
        g,
        new ShaderMaterial({
          vertexShader: SHADOW_VERT,
          fragmentShader: SHADOW_FRAG,
          uniforms,
          side: DoubleSide,
          transparent: true,
          depthTest: false,
          depthWrite: false,
          toneMapped: false,
          stencilWrite: true,
          stencilFunc: NotEqualStencilFunc,
          stencilRef: 1,
          stencilZPass: ReplaceStencilOp,
        }),
      );
      for (const m of [mesh, shadow]) {
        m.position.set(f.x, 0, f.z);
        m.updateMatrixWorld(true);
        m.matrixAutoUpdate = false;
      }
      this.scene.add(mesh);
      this.groundScene.add(shadow);
      this.tiles.push({
        key: `${x}/${y}`,
        x,
        y,
        cx: f.x + f.size / 2,
        cz: f.z + f.size / 2,
        size: f.size,
        mesh,
        shadow,
        born: performance.now(),
        level: 0,
        pending: 0,
        photoAt: 0,
      });
      this.map.triggerRepaint();
    }
    document.documentElement.setAttribute("data-city-buildings", String(this.tiles.length));
  }

  /** Chọn mức ảnh cho từng ô theo khoảng cách tới mắt; ô gần xin trước, mỗi lúc hai ô. */
  private planPhotos(now: number): void {
    if (this.ground !== "satellite" || now - this.lastPlan < 250) return;
    this.lastPlan = now;
    const want = this.tiles
      .map((t) => {
        const d = Math.hypot(
          Math.max(0, Math.abs(t.cx - this.eye.x) - t.size / 2),
          Math.max(0, Math.abs(t.cz - this.eye.z) - t.size / 2),
          this.eye.y,
        );
        return { t, d, level: photoLevel(d, t.level) };
      })
      .filter(
        ({ t, level }) =>
          t.pending === 0 &&
          level !== t.level &&
          (t.level === 0 || level < t.level || (t.mesh && this.frustum.intersectsObject(t.mesh))),
      )
      .sort((a, b) => a.d - b.d);
    for (const { t, level } of want) {
      if (this.photosBusy >= 2) break;
      this.photosBusy++;
      t.pending = level;
      void this.ask(this.photoWorker, { kind: "photo", z: Z, x: t.x, y: t.y, level }).then((r) => {
        this.photosBusy--;
        t.pending = 0;
        if (r.kind !== "photo" || !this.map || !t.mesh) return;
        if (!r.image) {
          // Ảnh lỗi: thử lại sau một nhịp dài, nhà vẫn vẽ bằng màu tường.
          t.pending = -1;
          window.setTimeout(() => {
            t.pending = 0;
          }, 15_000);
          return;
        }
        const tex = new Texture(r.image);
        tex.flipY = false;
        tex.generateMipmaps = true;
        tex.minFilter = LinearMipmapLinearFilter;
        tex.magFilter = LinearFilter;
        tex.anisotropy = 8;
        tex.needsUpdate = true;
        const u = (t.mesh.material as ShaderMaterial).uniforms;
        const old = u.uMap.value as Texture;
        u.uMap.value = tex;
        if (old !== this.blank) {
          (old.image as ImageBitmap | undefined)?.close?.();
          old.dispose();
        }
        if (t.level === 0) t.photoAt = performance.now();
        t.level = level;
        this.map.triggerRepaint();
      });
    }
  }

  render(gl: WebGL2RenderingContext, args: CustomRenderMethodInput): void {
    const r = this.renderer;
    if (!r || !this.map) return;
    const now = performance.now();
    const dt = Math.min(100, now - this.lastFrame);
    this.lastFrame = now;
    let again = false;

    // Máy quay: tách vị trí mắt ra khỏi ma trận của MapLibre để ánh sáng và cắt khung tính đúng.
    this.pv
      .fromArray(args.defaultProjectionData.mainMatrix as unknown as number[])
      .multiply(this.toMerc);
    const { eye, target } = eyeOf(this.pv);
    this.eye.copy(eye);
    this.camera.position.copy(eye);
    this.camera.up.set(0, 1, 0);
    this.camera.lookAt(target);
    this.camera.updateMatrixWorld(true);
    this.camera.projectionMatrix.multiplyMatrices(this.pv, this.camera.matrixWorld);
    this.camera.projectionMatrixInverse.copy(this.camera.projectionMatrix).invert();
    this.frustum.setFromProjectionMatrix(this.pv);
    const fog = this.shared.uFog.value as Vector2;
    // Sương kín trước mép xa mà MapLibre còn vẽ, để đường chân trời tan vào nền trời.
    const reach = args.farZ * metersPerPixel(this.map.getZoom());
    const fogEnd = Math.min(11_000 + eye.y * 7, reach * 0.92);
    fog.set(Math.min(2400 + eye.y * 2.4, fogEnd * 0.5), fogEnd);
    this.haze.position.set(eye.x, 0, eye.z);

    const goal = this.ground === "satellite" ? 1 : 0;
    if (this.photoMix !== goal) {
      const step = this.reduced ? 1 : dt / FADE_MS;
      this.photoMix = goal ? Math.min(1, this.photoMix + step) : Math.max(0, this.photoMix - step);
      again = true;
    }
    // Ảnh vệ tinh đã có bóng thật: bóng dựng chỉ thêm rất nhẹ cho khối bám đất.
    this.shared.uInk.value = 0.2 - 0.08 * this.photoMix;
    for (const t of this.tiles) {
      const u = (t.mesh?.material as ShaderMaterial | undefined)?.uniforms;
      if (!u) continue;
      if (u.uGrow.value < 1) {
        const k = Math.min(1, (now - t.born) / GROW_MS);
        u.uGrow.value = Math.max(0.02, 1 - (1 - k) ** 3);
        again = true;
      }
      const fade = t.level ? Math.min(1, this.reduced ? 1 : (now - t.photoAt) / FADE_MS) : 0;
      if (t.level && fade < 1) again = true;
      u.uPhoto.value = fade * this.photoMix;
    }
    this.planPhotos(now);
    if (this.onFrame?.(now, this)) again = true;

    r.resetState();
    if (this.bakeShadow) {
      this.bakeShadow = false;
      this.bake(gl, r);
    }
    r.setViewport(0, 0, gl.drawingBufferWidth, gl.drawingBufferHeight);
    gl.clearStencil(0);
    gl.stencilMask(0xff);
    gl.clear(gl.STENCIL_BUFFER_BIT);
    r.render(this.groundScene, this.camera);
    r.render(this.scene, this.camera);
    r.resetState();
    if (again || this.photosBusy > 0) this.map.triggerRepaint();
  }

  /** Bóng đổ của mô hình đứng yên: vẽ một lần, ngoài khung độ sâu mà MapLibre đang giới hạn. */
  private bake(gl: WebGL2RenderingContext, r: WebGLRenderer): void {
    const range = gl.getParameter(gl.DEPTH_RANGE) as Float32Array;
    gl.depthRange(0, 1);
    r.shadowMap.needsUpdate = true;
    if (!this.scene.environment) {
      // Trời giản lược để kính và kim loại của mô hình có thứ mà phản chiếu.
      const sky = new Scene();
      const dome = new Mesh(
        new SphereGeometry(50, 24, 12),
        new ShaderMaterial({
          side: BackSide,
          depthWrite: false,
          vertexShader:
            "varying vec3 d; void main(){ d = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }",
          fragmentShader:
            "varying vec3 d; void main(){ float h = normalize(d).y; vec3 c = mix(vec3(0.9,0.93,0.96), vec3(0.42,0.6,0.88), smoothstep(0.0,0.7,h)); c = mix(vec3(0.34,0.36,0.3), c, smoothstep(-0.06,0.04,h)); gl_FragColor = vec4(c, 1.0); }",
        }),
      );
      sky.add(dome);
      const pmrem = new PMREMGenerator(r);
      this.scene.environment = pmrem.fromScene(sky, 0.02).texture;
      pmrem.dispose();
      dome.geometry.dispose();
      dome.material.dispose();
    }
    r.setScissorTest(true);
    r.setScissor(0, 0, 1, 1);
    r.render(this.scene, this.camera);
    r.setScissorTest(false);
    r.resetState();
    gl.depthRange(range[0], range[1]);
  }
}
