"use client";

// Rừng thông phủ các bãi trống và dãy núi phía chân trời
import { useLayoutEffect, useMemo, useRef } from "react";
import { type InstancedMesh, Object3D } from "three";

type Vec = [number, number, number];
export type Area = [x1: number, x2: number, z1: number, z2: number];

const noise = (i: number) => {
  const x = Math.sin(i * 127.1) * 43758.5453;
  return x - Math.floor(x);
};

// Hàng trăm cây vẽ bằng 3 lệnh (instancing) để máy yếu không giật
export function Forest({ clear, ground, night }: { clear: Area[]; ground: number; night: boolean }) {
  const key = JSON.stringify(clear);
  const trees = useMemo(() => {
    const areas: Area[] = JSON.parse(key);
    const list: { x: number; z: number; s: number }[] = [];
    let i = 0;
    for (let gx = -46; gx <= 44; gx += 2.3) {
      for (let gz = -40; gz <= 44; gz += 2.3) {
        i++;
        const x = gx + (noise(i) - 0.5) * 1.8;
        const z = gz + (noise(i + 500) - 0.5) * 1.8;
        if (noise(i + 900) < 0.25 || areas.some(([x1, x2, z1, z2]) => x > x1 && x < x2 && z > z1 && z < z2)) continue;
        list.push({ x, z, s: 0.75 + noise(i + 1300) * 0.6 });
      }
    }
    return list;
  }, [key]);

  const trunks = useRef<InstancedMesh>(null);
  const lower = useRef<InstancedMesh>(null);
  const upper = useRef<InstancedMesh>(null);
  useLayoutEffect(() => {
    const dummy = new Object3D();
    trees.forEach(({ x, z, s }, i) => {
      for (const [mesh, y] of [[trunks, 0.25], [lower, 0.85], [upper, 1.4]] as const) {
        dummy.position.set(x, ground + y * s, z);
        dummy.scale.setScalar(s);
        dummy.updateMatrix();
        mesh.current?.setMatrixAt(i, dummy.matrix);
      }
    });
    for (const mesh of [trunks, lower, upper]) if (mesh.current) mesh.current.instanceMatrix.needsUpdate = true;
  }, [trees, ground]);

  return (
    <>
      <instancedMesh key={`t${trees.length}`} ref={trunks} args={[undefined, undefined, trees.length]} frustumCulled={false}>
        <cylinderGeometry args={[0.1, 0.14, 0.5, 6]} />
        <meshStandardMaterial color="#7c5134" />
      </instancedMesh>
      <instancedMesh key={`l${trees.length}`} ref={lower} args={[undefined, undefined, trees.length]} frustumCulled={false}>
        <coneGeometry args={[0.7, 1, 7]} />
        <meshStandardMaterial color={night ? "#17503f" : "#2f8f63"} flatShading roughness={0.95} />
      </instancedMesh>
      <instancedMesh key={`u${trees.length}`} ref={upper} args={[undefined, undefined, trees.length]} frustumCulled={false}>
        <coneGeometry args={[0.48, 0.85, 7]} />
        <meshStandardMaterial color={night ? "#1d634c" : "#3aa673"} flatShading roughness={0.95} />
      </instancedMesh>
    </>
  );
}

function Peak({ position, r, h, color, night }: { position: Vec; r: number; h: number; color: string; night: boolean }) {
  const cap = 0.3; // tỉ lệ chỏm tuyết
  return (
    <group position={position} rotation={[0, r, 0]}>
      <mesh position={[0, h / 2, 0]}>
        <coneGeometry args={[r, h, 7]} />
        <meshStandardMaterial color={color} flatShading roughness={1} />
      </mesh>
      <mesh position={[0, h * (1 - cap / 2) + 0.02, 0]}>
        <coneGeometry args={[r * cap * 1.03, h * cap, 7]} />
        <meshStandardMaterial color={night ? "#a5b4cf" : "#ffffff"} flatShading />
      </mesh>
    </group>
  );
}

// Xếp thành vòng cung phía xa camera. along: trái → phải trên màn hình, back: càng lớn càng xa
export function Mountains({ ground, night }: { ground: number; night: boolean }) {
  return (
    <>
      {Array.from({ length: 19 }, (_, i) => {
        const along = -40 + i * 4.4;
        const back = 40 + (i % 2) * 3 + noise(i) * 2; // xa hơn dãy nhà phía sau (tới 30)
        const h = 3.2 + noise(i + 30) * 1.6 + (i % 2) * 0.8;
        const color = night ? ["#26354f", "#2f3f5c"][i % 2] : ["#6f8f9e", "#8aa5b5"][i % 2];
        return <Peak key={i} position={[(along - back) / 2, ground, (-along - back) / 2]} r={3 + noise(i + 60) * 1.4} h={h} color={color} night={night} />;
      })}
    </>
  );
}
