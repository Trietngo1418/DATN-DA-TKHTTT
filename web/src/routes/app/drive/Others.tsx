// Những người khác đang lái trong cùng cảnh: xe, nhân vật đất nặn, nhãn mã xe. Vị trí do `Crowd` nội suy.
import { useFrame } from "@react-three/fiber";
import { useEffect, useRef, useState, useSyncExternalStore } from "react";
import { type Group, MathUtils, type Mesh, type Object3D, type Sprite, Vector3 } from "three";
import { loadModel } from "@/three/models";
import { lookOf, Rider } from "@/three/nhanvat/rider";
import type { Crowd } from "./crowd";
import { codeTag, dropTag, sizeTag } from "./tag";

type HeightAt = (x: number, z: number) => number | null;
const eye = new Vector3();
/** Dò lại mặt đất dưới xe người khác mỗi bấy nhiêu giây. */
const FEEL_S = 0.12;
const TAG_UP = 1.75;

export function Others({ crowd, heightAt }: { crowd: Crowd; heightAt: HeightAt }) {
  const codes = useSyncExternalStore(crowd.watch, crowd.codes);
  return (
    <>
      {codes.map((c) => (
        <Other key={c} code={c} crowd={crowd} heightAt={heightAt} />
      ))}
    </>
  );
}

type Kit = { car: Group; wheels: Object3D[]; rider: Rider; tag: Sprite };

/** Xe và người, dùng chung hình học với xe của mình; chỉ vật liệu của người là riêng. */
async function build(code: string): Promise<Kit> {
  const [gltf, rider] = await Promise.all([
    loadModel("/models/scooter-n05.glb"),
    Rider.create(lookOf(code)),
  ]);
  const car = gltf.scene.clone(true);
  car.traverse((o) => {
    const m = o as Mesh;
    if (m.isMesh) m.castShadow = true;
  });
  const wheels = ["wheel_front", "wheel_rear"]
    .map((n) => car.getObjectByName(n))
    .filter((o): o is Object3D => !!o);
  return { car, wheels, rider, tag: codeTag(code) };
}

function Other({ code, crowd, heightAt }: { code: string; crowd: Crowd; heightAt: HeightAt }) {
  const [kit, setKit] = useState<Kit | null>(null);
  const bike = useRef<Group>(null);
  const seat = useRef<Group>(null);
  const feet = useRef<Group>(null);
  const ground = useRef({ y: null as number | null, foot: 0, due: 0 });
  const last = useRef({ v: 0, waves: crowd.wavesOf(code) });

  useEffect(() => {
    let alive = true;
    let made: Kit | null = null;
    build(code)
      .then((k) => {
        made = k;
        if (alive) setKit(k);
        else drop(k);
      })
      .catch((e: unknown) => console.error("Không dựng được người lái cùng", e));
    const drop = (k: Kit) => {
      k.rider.dispose();
      dropTag(k.tag);
    };
    return () => {
      alive = false;
      if (made) drop(made);
    };
  }, [code]);

  useFrame(({ camera }, delta) => {
    const b = bike.current;
    const f = feet.current;
    if (!kit || !b || !f) return;
    const dt = Math.min(delta, 0.05);
    const p = crowd.pose(code);
    b.visible = p !== null;
    f.visible = p !== null;
    kit.tag.visible = p !== null && !p.away;
    if (!p) return;
    kit.rider.root.visible = !p.away;

    const g = ground.current;
    g.due -= dt;
    if (g.due <= 0 || g.y === null) {
      g.due = FEEL_S;
      const y = heightAt(p.x, p.z);
      if (y !== null) g.y = g.y === null || Math.abs(y - g.y) > 2 ? y : g.y + (y - g.y) * 0.6;
      if (p.walker) g.foot = heightAt(p.walker.x, p.walker.z) ?? g.y ?? 0;
    }
    const y = g.y ?? 0;
    const tilt = MathUtils.degToRad(p.tilt);
    b.position.set(p.x, y + Math.abs(Math.sin(tilt)) * 0.22, p.z);
    b.rotation.set(-tilt, p.yaw, 0, "YXZ");
    for (const w of kit.wheels) w.rotation.z -= (p.v * dt) / 0.1;

    const waves = crowd.wavesOf(code);
    if (waves > last.current.waves) kit.rider.wave();
    last.current.waves = waves;
    const ax = (p.v - last.current.v) / Math.max(dt, 1e-3);
    last.current.v = p.v;
    // Lên xe thì người gắn vào xe, xuống xe thì đứng trên mặt đất.
    const home = p.walker ? f : seat.current;
    if (home && kit.rider.root.parent !== home) home.add(kit.rider.root);
    if (p.walker) {
      f.position.set(p.walker.x, g.foot, p.walker.z);
      f.rotation.y = p.walker.yaw;
      kit.rider.update(dt, { kind: "walk", speed: p.walker.v });
    } else {
      const steer = MathUtils.clamp(p.turn / 1.2, -1, 1);
      kit.rider.update(dt, { kind: "ride", steer, speed: p.v, ax, fallen: p.tilt > 60 });
    }
    const at = p.walker ?? p;
    kit.tag.position.set(at.x, (p.walker ? g.foot : y) + TAG_UP, at.z);
    camera.getWorldPosition(eye);
    sizeTag(kit.tag, eye.distanceTo(kit.tag.position));
  });

  if (!kit) return null;
  return (
    <>
      <group ref={bike}>
        <primitive object={kit.car} />
        <group ref={seat} />
      </group>
      <group ref={feet} />
      <primitive object={kit.tag} />
    </>
  );
}
