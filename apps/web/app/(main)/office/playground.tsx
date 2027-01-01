"use client";

// Khu vui chơi trẻ em bên kia đường: cầu trượt, xích đu, bập bênh, đu quay, hố cát
import { useFrame } from "@react-three/fiber";
import { useMemo, useRef } from "react";
import type { Group } from "three";

type Vec = [number, number, number];

export function Block({ args, position, color, rotation }: { args: Vec; position: Vec; color: string; rotation?: Vec }) {
  return (
    <mesh position={position} rotation={rotation} castShadow receiveShadow>
      <boxGeometry args={args} />
      <meshStandardMaterial color={color} roughness={0.8} />
    </mesh>
  );
}

export function Pole({ position, height, r = 0.05, color, rotation }: { position: Vec; height: number; r?: number; color: string; rotation?: Vec }) {
  return (
    <mesh position={position} rotation={rotation} castShadow>
      <cylinderGeometry args={[r, r, height, 12]} />
      <meshStandardMaterial color={color} />
    </mesh>
  );
}

export function Kid({ color, position = [0, 0, 0] }: { color: string; position?: Vec }) {
  return (
    <group position={position}>
      <mesh position={[0, 0.25, 0]} castShadow>
        <capsuleGeometry args={[0.13, 0.18, 4, 12]} />
        <meshStandardMaterial color={color} />
      </mesh>
      <mesh position={[0, 0.6, 0]} castShadow>
        <sphereGeometry args={[0.16, 16, 16]} />
        <meshStandardMaterial color="#ffd7b5" />
      </mesh>
    </group>
  );
}

// Chạy hàm theo thời gian lên một nhóm; đứng yên nếu máy bật giảm chuyển động
export function Moving({ move, position, children }: { move: (group: Group, t: number) => void; position?: Vec; children: React.ReactNode }) {
  const ref = useRef<Group>(null);
  const still = useMemo(() => window.matchMedia("(prefers-reduced-motion: reduce)").matches, []);
  useFrame(({ clock }) => {
    if (ref.current) move(ref.current, still ? 0 : clock.elapsedTime);
  });
  return (
    <group ref={ref} position={position}>
      {children}
    </group>
  );
}

function Slide({ kids }: { kids: boolean }) {
  return (
    <group>
      {[-0.4, 0.4].flatMap((x) => [-0.4, 0.4].map((z) => <Pole key={`${x}${z}`} position={[x, 0.8, z]} height={1.6} color="#2563eb" />))}
      <Block args={[1, 0.1, 1]} position={[0, 1.1, 0]} color="#facc15" />
      <mesh position={[0, 1.95, 0]} rotation={[0, Math.PI / 4, 0]} castShadow>
        <coneGeometry args={[0.85, 0.6, 4]} />
        <meshStandardMaterial color="#ef4444" flatShading />
      </mesh>
      {[0.25, 0.55, 0.85].map((y) => <Block key={y} args={[0.08, 0.06, 0.6]} position={[-0.55, y, 0]} color="#f97316" />)}
      {/* Máng trượt */}
      <Block args={[1.8, 0.07, 0.55]} position={[1.25, 0.65, 0]} rotation={[0, 0, -0.56]} color="#22c55e" />
      {[-0.3, 0.3].map((z) => <Block key={z} args={[1.8, 0.18, 0.06]} position={[1.25, 0.72, z]} rotation={[0, 0, -0.56]} color="#16a34a" />)}
      {kids && (
        <Moving move={(g, t) => { const k = (t % 3) / 3; g.position.set(0.4 + k * k * 1.6, 1.12 - k * k * 0.95, 0); }}>
          <Kid color="#ec4899" />
        </Moving>
      )}
    </group>
  );
}

function Swings({ kids }: { kids: boolean }) {
  return (
    <group>
      {[-1.1, 1.1].flatMap((x) => [-1, 1].map((side) => <Pole key={`${x}${side}`} position={[x, 0.9, side * 0.3]} height={1.9} rotation={[-side * 0.32, 0, 0]} color="#f97316" />))}
      <Pole position={[0, 1.8, 0]} height={2.3} rotation={[0, 0, Math.PI / 2]} color="#f97316" />
      {[-0.5, 0.5].map((x, i) => (
        <Moving key={x} position={[x, 1.8, 0]} move={(g, t) => { g.rotation.x = kids ? Math.sin(t * 2.2 + i * 1.7) * 0.6 : 0; }}>
          {[-0.22, 0.22].map((side) => <Pole key={side} position={[side, -0.65, 0]} height={1.3} r={0.012} color="#475569" />)}
          <Block args={[0.52, 0.07, 0.24]} position={[0, -1.3, 0]} color="#2563eb" />
          {kids && <Kid color={i ? "#14b8a6" : "#a855f7"} position={[0, -1.36, 0]} />}
        </Moving>
      ))}
    </group>
  );
}

function Seesaw({ kids }: { kids: boolean }) {
  return (
    <group>
      <mesh position={[0, 0.2, 0]} rotation={[Math.PI / 2, 0, 0]} castShadow>
        <cylinderGeometry args={[0.2, 0.2, 0.45, 16]} />
        <meshStandardMaterial color="#64748b" />
      </mesh>
      <Moving position={[0, 0.44, 0]} move={(g, t) => { g.rotation.z = kids ? Math.sin(t * 2) * 0.22 : 0.22; }}>
        <Block args={[2.3, 0.09, 0.32]} position={[0, 0, 0]} color="#ef4444" />
        {kids && [-1, 1].map((side) => <Kid key={side} color={side < 0 ? "#facc15" : "#3b82f6"} position={[side * 0.98, 0.02, 0]} />)}
      </Moving>
    </group>
  );
}

function Carousel({ kids }: { kids: boolean }) {
  return (
    <Moving move={(g, t) => { g.rotation.y = kids ? t * 0.9 : 0; }}>
      <Pole position={[0, 0.16, 0]} height={0.14} r={0.95} color="#a855f7" />
      <Pole position={[0, 0.7, 0]} height={1} color="#64748b" />
      <Pole position={[0, 1.2, 0]} height={0.06} r={0.18} color="#facc15" />
      {[0, 1, 2, 3].map((i) => {
        const angle = (i * Math.PI) / 2;
        const at: Vec = [Math.cos(angle) * 0.72, 0.23, Math.sin(angle) * 0.72];
        return (
          <group key={i}>
            <Pole position={[at[0], 0.5, at[2]]} height={0.55} r={0.03} color="#ffffff" />
            {kids && i % 2 === 0 && <Kid color={i ? "#f97316" : "#22c55e"} position={at} />}
          </group>
        );
      })}
    </Moving>
  );
}

// Nhóm bé đuổi nhau vòng quanh khu chơi
function Runners() {
  return (
    <>
      {["#ef4444", "#3b82f6", "#eab308"].map((color, i) => (
        <Moving key={color} move={(g, t) => {
          const a = t * 0.55 + i * 0.5;
          g.position.set(Math.cos(a) * 1.3 + 0.2, Math.abs(Math.sin(t * 8 + i)) * 0.12, Math.sin(a) * 0.9 + 0.2);
        }}>
          <Kid color={color} />
        </Moving>
      ))}
    </>
  );
}

// kids=false khi trời tối hoặc mưa: các bé đã về nhà
export function Playground({ position, kids, night }: { position: Vec; kids: boolean; night: boolean }) {
  const [w, d] = [10, 6.4];
  return (
    <group position={position} scale={1.2}>
      <Block args={[w, 0.06, d]} position={[0, 0.03, 0]} color={night ? "#6b3f57" : "#f9a8a8"} />
      <Block args={[w - 0.7, 0.02, d - 0.7]} position={[0, 0.07, 0]} color={night ? "#2f5d6b" : "#a5e4f3"} />
      {/* Hàng rào, chừa cổng quay về phía đường */}
      {Array.from({ length: 21 }, (_, i) => -w / 2 + (i * w) / 20).map((x) => (
        <group key={x}>
          <Pole position={[x, 0.25, d / 2]} height={0.5} r={0.04} color={["#ef4444", "#facc15", "#3b82f6"][Math.round((x + w / 2) * 2) % 3]} />
          {Math.abs(x) > 0.9 && <Pole position={[x, 0.25, -d / 2]} height={0.5} r={0.04} color="#22c55e" />}
        </group>
      ))}
      {Array.from({ length: 12 }, (_, i) => -d / 2 + ((i + 0.5) * d) / 12).flatMap((z) =>
        [-w / 2, w / 2].map((x) => <Pole key={`${x}${z}`} position={[x, 0.25, z]} height={0.5} r={0.04} color="#f97316" />),
      )}
      <group position={[-3.6, 0, -1.5]}>
        <Slide kids={kids} />
      </group>
      <group position={[2.9, 0, -1.8]}>
        <Swings kids={kids} />
      </group>
      <group position={[3, 0, 1.5]}>
        <Seesaw kids={kids} />
      </group>
      <group position={[-3.2, 0, 1.6]}>
        <Carousel kids={kids} />
      </group>
      {/* Hố cát và lâu đài cát */}
      <group position={[0, 0, -1.9]}>
        <Block args={[1.7, 0.16, 1.2]} position={[0, 0.1, 0]} color="#b45309" />
        <Block args={[1.5, 0.18, 1]} position={[0, 0.11, 0]} color="#fde68a" />
        <mesh position={[0.4, 0.4, 0]} castShadow>
          <coneGeometry args={[0.24, 0.42, 8]} />
          <meshStandardMaterial color="#fbbf24" flatShading />
        </mesh>
        {kids && <Kid color="#0ea5e9" position={[-0.35, 0.05, 0.1]} />}
      </group>
      {kids && <Runners />}
    </group>
  );
}
