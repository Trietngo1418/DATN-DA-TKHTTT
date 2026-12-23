// Biên Vùng hoạt động trong màn lái: dải vàng thấp dựng theo biên, chỉ hiện khi xe tới gần, để người thuê
// thấy mình sắp ra ngoài trước khi bị nhắc.
import { useFrame } from "@react-three/fiber";
import { type RefObject, useEffect, useMemo, useRef } from "react";
import {
  AdditiveBlending,
  BufferGeometry,
  Color,
  DoubleSide,
  Float32BufferAttribute,
  type Mesh,
  ShaderMaterial,
  Vector2,
} from "three";
import type { Live } from "./controls";
import type { Zone } from "./zone";

/** Dải cao bao nhiêu so với mặt đường dưới xe, ăn xuống đất bao nhiêu (m). */
const TOP = 0.9;
const DOWN = 1.2;
/** Xe cách biên quá chừng này (m) thì không thấy dải. */
const NEAR = 16;

function wall(zone: Zone): BufferGeometry {
  const pos: number[] = [];
  const index: number[] = [];
  for (const r of zone)
    for (let i = 0; i + 3 < r.length; i += 2) {
      const at = pos.length / 3;
      for (const [x, z] of [
        [r[i], r[i + 1]],
        [r[i + 2], r[i + 3]],
      ])
        pos.push(x, -DOWN, z, x, TOP, z);
      index.push(at, at + 1, at + 2, at + 1, at + 3, at + 2);
    }
  const g = new BufferGeometry();
  g.setAttribute("position", new Float32BufferAttribute(pos, 3));
  g.setIndex(index);
  return g;
}

export function ZoneEdge({ zone, live }: { zone: Zone; live: RefObject<Live> }) {
  const mesh = useRef<Mesh>(null);
  const geometry = useMemo(() => wall(zone), [zone]);
  const material = useMemo(
    () =>
      new ShaderMaterial({
        transparent: true,
        depthWrite: false,
        side: DoubleSide,
        blending: AdditiveBlending,
        uniforms: {
          car: { value: new Vector2() },
          tint: { value: new Color("#ffc21a") },
        },
        vertexShader: `
          varying vec3 at;
          varying float up;
          void main() {
            vec4 w = modelMatrix * vec4(position, 1.0);
            at = w.xyz;
            up = clamp(position.y / ${TOP.toFixed(2)}, 0.0, 1.0);
            gl_Position = projectionMatrix * viewMatrix * w;
          }`,
        fragmentShader: `
          uniform vec2 car;
          uniform vec3 tint;
          varying vec3 at;
          varying float up;
          void main() {
            float near = 1.0 - smoothstep(4.0, ${NEAR.toFixed(1)}, distance(at.xz, car));
            float line = smoothstep(0.93, 0.97, up);
            gl_FragColor = vec4(tint, near * (0.55 * (1.0 - up) * (1.0 - up) + 0.9 * line));
          }`,
      }),
    [],
  );
  useEffect(() => () => geometry.dispose(), [geometry]);
  useEffect(() => () => material.dispose(), [material]);
  useFrame(() => {
    const s = live.current.state;
    material.uniforms.car.value.set(s.x, s.z);
    if (mesh.current) mesh.current.position.y = live.current.y ?? 0;
  });
  return (
    <mesh
      ref={mesh}
      name="life_edge"
      geometry={geometry}
      material={material}
      frustumCulled={false}
      renderOrder={3}
    />
  );
}
