"use client";

// Phố xá quanh văn phòng: đường, ngã tư có đèn, xe cộ, người đi bộ, cây và nhà
import { RoundedBox } from "@react-three/drei";
import { useFrame } from "@react-three/fiber";
import { useMemo, useRef } from "react";
import type { Group, MeshStandardMaterial } from "three";
import { type Area, Forest, Mountains } from "./nature";
import { Pagoda } from "./pagoda";
import { Mall, Park, Pickleball } from "./places";
import { Playground } from "./playground";

const GROUND = -0.5; // đáy sàn văn phòng
const ROAD = 2.8;
const ROAD_AT = 3.4; // từ mép văn phòng tới tim đường
const REACH = 32; // xe chạy hết đoạn này thì quay lại đầu
const STOP = ROAD / 2 + 0.5;

type Vec = [number, number, number];

function Box({ args, position, color, glow, radius = 0.05 }: { args: Vec; position: Vec; color: string; glow?: string; radius?: number }) {
  return (
    <RoundedBox args={args} radius={radius} smoothness={2} position={position} castShadow receiveShadow>
      <meshStandardMaterial color={color} roughness={0.8} emissive={glow ?? "#000000"} emissiveIntensity={glow ? 0.9 : 0} />
    </RoundedBox>
  );
}

function Flat({ size, position, color }: { size: [number, number]; position: Vec; color: string }) {
  return (
    <mesh position={position} rotation={[-Math.PI / 2, 0, 0]} receiveShadow>
      <planeGeometry args={size} />
      <meshStandardMaterial color={color} roughness={0.95} />
    </mesh>
  );
}

function Tree({ position, pine, scale = 1 }: { position: Vec; pine: boolean; scale?: number }) {
  const crown = useRef<Group>(null);
  useFrame(({ clock }) => {
    if (crown.current) crown.current.rotation.z = Math.sin(clock.elapsedTime * 1.2 + position[0] + position[2]) * 0.04; // gió thổi
  });
  return (
    <group position={position} scale={scale}>
      <mesh position={[0, 0.35, 0]} castShadow>
        <cylinderGeometry args={[0.09, 0.13, 0.7, 8]} />
        <meshStandardMaterial color="#8a5a3b" />
      </mesh>
      <group ref={crown} position={[0, 0.7, 0]}>
        {(pine ? [[0.55, 0.25], [0.44, 0.65], [0.31, 1.02]] : [[0.55, 0.35]]).map(([r, y]) => (
          <mesh key={y} position={[0, y, 0]} castShadow>
            {pine ? <coneGeometry args={[r, 0.65, 8]} /> : <icosahedronGeometry args={[r, 1]} />}
            <meshStandardMaterial color={pine ? "#2f9e6e" : "#63c174"} flatShading roughness={0.9} />
          </mesh>
        ))}
        {!pine && (
          <mesh position={[0.28, 0.72, 0.1]} castShadow>
            <icosahedronGeometry args={[0.32, 1]} />
            <meshStandardMaterial color="#86d58b" flatShading />
          </mesh>
        )}
      </group>
    </group>
  );
}

function Lamp({ position, night }: { position: Vec; night: boolean }) {
  return (
    <group position={position}>
      <mesh position={[0, 0.9, 0]} castShadow>
        <cylinderGeometry args={[0.04, 0.06, 1.8, 8]} />
        <meshStandardMaterial color="#475569" />
      </mesh>
      <mesh position={[0, 1.86, 0]}>
        <sphereGeometry args={[0.13, 16, 16]} />
        <meshStandardMaterial color="#fff7d6" emissive="#ffd36b" emissiveIntensity={night ? 1.6 : 0.1} />
      </mesh>
      {night && (
        <mesh position={[0, 0.03, 0]} rotation={[-Math.PI / 2, 0, 0]}>
          <circleGeometry args={[1, 24]} />
          <meshBasicMaterial color="#ffd36b" transparent opacity={0.14} depthWrite={false} />
        </mesh>
      )}
    </group>
  );
}

function Building({ position, size, color, night }: { position: Vec; size: Vec; color: string; night: boolean }) {
  const [w, h, d] = size;
  return (
    <group position={position}>
      <Box args={size} position={[0, h / 2, 0]} color={color} radius={0.15} />
      <Box args={[w * 0.6, 0.15, d * 0.6]} position={[0, h + 0.07, 0]} color="#cbd5e1" />
      {Array.from({ length: Math.floor(h / 0.8) }, (_, floor) =>
        [-1, 1].map((side) => (
          <group key={`${floor}${side}`}>
            <Box args={[w * 0.28, 0.38, 0.06]} position={[side * w * 0.22, 0.55 + floor * 0.75, d / 2]} color="#bfe3ff" glow={night && (floor + side) % 2 === 0 ? "#ffd98a" : undefined} />
            <Box args={[0.06, 0.38, d * 0.28]} position={[w / 2, 0.55 + floor * 0.75, side * d * 0.22]} color="#bfe3ff" glow={night && floor % 2 === 0 ? "#ffd98a" : undefined} />
          </group>
        )),
      )}
    </group>
  );
}

function Car({ color, bus, night }: { color: string; bus: boolean; night: boolean }) {
  const length = bus ? 2.3 : 1.35;
  return (
    <group>
      <Box args={[length, bus ? 0.75 : 0.36, 0.74]} position={[0, bus ? 0.62 : 0.4, 0]} color={color} radius={0.14} />
      {bus ? (
        <Box args={[length - 0.3, 0.26, 0.76]} position={[-0.02, 0.75, 0]} color="#c7e8ff" />
      ) : (
        <>
          <Box args={[0.7, 0.3, 0.66]} position={[-0.1, 0.7, 0]} color={color} radius={0.12} />
          <Box args={[0.5, 0.18, 0.68]} position={[-0.1, 0.72, 0]} color="#c7e8ff" />
        </>
      )}
      {[-1, 1].flatMap((x) =>
        [-1, 1].map((z) => (
          <mesh key={`${x}${z}`} position={[x * length * 0.3, 0.19, z * 0.37]} rotation={[Math.PI / 2, 0, 0]} castShadow>
            <cylinderGeometry args={[0.19, 0.19, 0.12, 16]} />
            <meshStandardMaterial color="#1f2937" />
          </mesh>
        )),
      )}
      {[-0.24, 0.24].map((z) => (
        <group key={z}>
          <Box args={[0.05, 0.1, 0.14]} position={[length / 2, 0.4, z]} color="#fff7c2" glow={night ? "#ffe58a" : undefined} radius={0.02} />
          <Box args={[0.05, 0.08, 0.14]} position={[-length / 2, 0.4, z]} color="#ef4444" glow={night ? "#ef4444" : undefined} radius={0.02} />
        </group>
      ))}
    </group>
  );
}

type Vehicle = { lane: number; s: number; speed: number; color: string; bus: boolean };

// Lane: trục chạy, chiều, lệch khỏi tim đường. s tăng theo chiều chạy
function Traffic({ hw, hd, night }: { hw: number; hd: number; night: boolean }) {
  const lanes = useMemo(
    () => [
      { axis: "x", dir: 1, at: hd + ROAD_AT + 0.65 },
      { axis: "x", dir: -1, at: hd + ROAD_AT - 0.65 },
      { axis: "z", dir: 1, at: hw + ROAD_AT - 0.65 },
      { axis: "z", dir: -1, at: hw + ROAD_AT + 0.65 },
    ],
    [hw, hd],
  );
  const cars = useMemo<Vehicle[]>(() => {
    const colors = ["#f87171", "#60a5fa", "#fbbf24", "#a78bfa", "#34d399", "#f472b6", "#f8fafc", "#fb923c"];
    return Array.from({ length: 12 }, (_, i) => ({
      lane: i % 4,
      s: -REACH + Math.floor(i / 4) * 19 + (i % 4) * 6,
      speed: 3 + (i % 3) * 0.5,
      color: colors[i % colors.length],
      bus: i === 4 || i === 11,
    }));
  }, []);
  const refs = useRef<(Group | null)[]>([]);
  const lights = useRef<(MeshStandardMaterial | null)[]>([]);
  const still = useMemo(() => window.matchMedia("(prefers-reduced-motion: reduce)").matches, []);

  useFrame(({ clock }, delta) => {
    // Chu kỳ 15s: đường trước xanh, cả hai đỏ, đường bên xanh, cả hai đỏ
    const phase = clock.elapsedTime % 15;
    const green = phase < 6 ? "x" : phase >= 7.5 && phase < 13.5 ? "z" : "";
    lights.current.forEach((light, i) => {
      const color = green === (i === 0 ? "x" : "z") ? "#22c55e" : "#ef4444";
      light?.color.set(color);
      light?.emissive.set(color);
    });

    cars.forEach((car, i) => {
      const lane = lanes[car.lane];
      let step = still ? 0 : car.speed * Math.min(delta, 0.1);
      // Đèn đỏ: dừng trước vạch nếu chưa vượt qua
      const line = lane.dir * (lane.axis === "x" ? hw + ROAD_AT : hd + ROAD_AT) - STOP - (car.bus ? 1.15 : 0.7);
      if (green !== lane.axis && car.s <= line + 0.01) step = Math.min(step, line - car.s);
      // Không đâm vào xe phía trước cùng làn
      for (const other of cars) {
        if (other === car || other.lane !== car.lane) continue;
        const ahead = (other.s - car.s + 2 * REACH) % (2 * REACH);
        const room = ahead - (car.bus ? 1.15 : 0.7) - (other.bus ? 1.15 : 0.7) - 0.4;
        if (ahead < REACH) step = Math.min(step, Math.max(room, 0));
      }
      car.s += Math.max(step, 0);
      if (car.s > REACH) car.s -= 2 * REACH;

      const group = refs.current[i];
      if (!group) return;
      const along = car.s * lane.dir;
      group.position.set(lane.axis === "x" ? along : lane.at, GROUND, lane.axis === "x" ? lane.at : along);
      group.rotation.y = lane.axis === "x" ? (lane.dir > 0 ? 0 : Math.PI) : lane.dir > 0 ? -Math.PI / 2 : Math.PI / 2;
    });
  });

  return (
    <>
      {cars.map((car, i) => (
        <group key={i} ref={(g) => { refs.current[i] = g; }}>
          <Car color={car.color} bus={car.bus} night={night} />
        </group>
      ))}
      {/* Đèn giao thông ở góc ngã tư: đèn 0 cho đường trước, đèn 1 cho đường bên */}
      {[[hw + ROAD_AT - STOP - 0.2, hd + ROAD_AT + STOP], [hw + ROAD_AT + STOP, hd + ROAD_AT - STOP - 0.2]].map(([x, z], i) => (
        <group key={i} position={[x, GROUND, z]}>
          <mesh position={[0, 0.7, 0]} castShadow>
            <cylinderGeometry args={[0.05, 0.05, 1.4, 8]} />
            <meshStandardMaterial color="#334155" />
          </mesh>
          <Box args={[0.26, 0.4, 0.26]} position={[0, 1.55, 0]} color="#1e293b" />
          <mesh position={[0, 1.86, 0]}>
            <sphereGeometry args={[0.11, 16, 16]} />
            <meshStandardMaterial ref={(m) => { lights.current[i] = m; }} emissiveIntensity={1.2} />
          </mesh>
        </group>
      ))}
    </>
  );
}

// Người đi bộ tới lui trên vỉa hè trước văn phòng
function Walker({ from, to, z, speed, color }: { from: number; to: number; z: number; speed: number; color: string }) {
  const body = useRef<Group>(null);
  useFrame(({ clock }) => {
    if (!body.current) return;
    const span = to - from;
    const t = (clock.elapsedTime * speed) % (2 * span);
    body.current.position.set(from + (t < span ? t : 2 * span - t), GROUND + Math.abs(Math.sin(clock.elapsedTime * 7)) * 0.05, z);
  });
  return (
    <group ref={body}>
      <mesh position={[0, 0.35, 0]} castShadow>
        <capsuleGeometry args={[0.14, 0.3, 4, 12]} />
        <meshStandardMaterial color={color} />
      </mesh>
      <mesh position={[0, 0.78, 0]} castShadow>
        <sphereGeometry args={[0.15, 16, 16]} />
        <meshStandardMaterial color="#ffd7b5" />
      </mesh>
    </group>
  );
}

export function Scenery({ width, depth, night, dry }: { width: number; depth: number; night: boolean; dry: boolean }) {
  const hw = width / 2;
  const hd = depth / 2;
  const roadX = hw + ROAD_AT;
  const roadZ = hd + ROAD_AT;
  const grass = night ? "#1e3a34" : "#b7e4a8";
  const asphalt = night ? "#242a3d" : "#6b7280";
  const pave = night ? "#3b405c" : "#e7e2d8";
  const line = night ? "#9ca3af" : "#ffffff";
  const dashes = Array.from({ length: 40 }, (_, i) => -REACH + i * 1.7);
  const clearOf = (v: number, road: number) => Math.abs(v - road) > STOP + 0.4;

  const buildings = [
    { x: -hw - 6, z: -hd + 2, size: [3, 3.4, 3] as Vec, color: "#fca5a5" },
    { x: -hw - 6.5, z: hd - 3, size: [2.6, 2.4, 3.4] as Vec, color: "#fde68a" },
    { x: -hw + 2, z: -hd - 6, size: [3.4, 4, 2.6] as Vec, color: "#a5b4fc" },
    { x: -4, z: -hd - 6.5, size: [3, 2.6, 2.8] as Vec, color: "#99f6e4" },
    { x: hw - 1.5, z: -hd - 6, size: [2.8, 3.6, 2.6] as Vec, color: "#f5d0fe" },
  ];
  // Chỗ đã có công trình thì không trồng rừng
  const clear: Area[] = [
    [-hw - 3.5, hw + 2, -hd - 3.5, hd + 2], // văn phòng và hàng cây sát tường
    [roadX - 4.5, roadX + 4.5, -99, 99], // hai con đường
    [-99, 99, roadZ - 4, roadZ + 4.5],
    [-9.5, 5.5, roadZ, roadZ + 13], // khu vui chơi
    [4, 17, roadZ, roadZ + 11.5], // sân pickleball
    [roadX, roadX + 13, -3, 10], // trung tâm thương mại
    [-hw - 16.5, -hw - 2.5, -8, 8], // công viên
    [-6, 5.5, -30.5, -20.5], // chùa
    ...buildings.map(({ x, z }): Area => [x - 2.8, x + 2.8, z - 2.8, z + 2.8]),
  ];

  return (
    <group>
      <Mountains ground={GROUND} night={night} />
      <Forest clear={clear} ground={GROUND} night={night} />
      <Flat size={[240, 240]} position={[0, GROUND - 0.03, 0]} color={grass} />
      {/* Vỉa hè quanh văn phòng */}
      <Flat size={[width + 2.4, depth + 2.4]} position={[0, GROUND - 0.015, 0]} color={pave} />
      <Flat size={[2 * REACH + 20, ROAD]} position={[0, GROUND - 0.005, roadZ]} color={asphalt} />
      <Flat size={[ROAD, 2 * REACH + 20]} position={[roadX, GROUND, 0]} color={asphalt} />
      {dashes.filter((x) => clearOf(x, roadX)).map((x) => (
        <Flat key={`x${x}`} size={[0.8, 0.08]} position={[x, GROUND + 0.005, roadZ]} color={line} />
      ))}
      {dashes.filter((z) => clearOf(z, roadZ)).map((z) => (
        <Flat key={`z${z}`} size={[0.08, 0.8]} position={[roadX, GROUND + 0.005, z]} color={line} />
      ))}
      {/* Vạch sang đường */}
      {[-1, -0.5, 0, 0.5, 1].map((i) => (
        <group key={i}>
          <Flat size={[0.9, 0.24]} position={[roadX - STOP - 0.9, GROUND + 0.006, roadZ + i]} color={line} />
          <Flat size={[0.24, 0.9]} position={[roadX + i, GROUND + 0.006, roadZ - STOP - 0.9]} color={line} />
        </group>
      ))}

      {/* Hàng cây: sau tường, dọc bên trái và bên kia đường */}
      {Array.from({ length: Math.floor(width / 2.2) + 3 }, (_, i) => (
        <Tree key={`back${i}`} position={[-hw - 1 + i * 2.2, GROUND, -hd - 1.9 - (i % 2) * 0.7]} pine={i % 3 === 0} scale={1.3 + (i % 3) * 0.2} />
      ))}
      {Array.from({ length: Math.floor(depth / 2.4) + 1 }, (_, i) => (
        <Tree key={`left${i}`} position={[-hw - 1.9 - (i % 2) * 0.6, GROUND, -hd + 1 + i * 2.4]} pine={i % 2 === 0} scale={1.25} />
      ))}
      {dashes.filter((x, i) => i % 2 === 0 && clearOf(x, roadX)).map((x, i) => (
        <Tree key={`front${x}`} position={[x, GROUND, roadZ + 2.4 + (i % 3) * 0.6]} pine={i % 4 === 1} scale={0.9 + (i % 3) * 0.15} />
      ))}
      {dashes.filter((z, i) => i % 2 === 1 && clearOf(z, roadZ)).map((z, i) => (
        <Tree key={`right${z}`} position={[roadX + 2.4 + (i % 3) * 0.6, GROUND, z]} pine={i % 3 === 1} scale={0.9 + (i % 2) * 0.2} />
      ))}

      {[-0.75, -0.25, 0.25, 0.75].map((k) => (
        <Lamp key={`lx${k}`} position={[k * width, GROUND, hd + 1.5]} night={night} />
      ))}
      {[-0.35, 0.2].map((k) => (
        <Lamp key={`lz${k}`} position={[hw + 1.5, GROUND, k * depth]} night={night} />
      ))}

      {buildings.map((b) => (
        <Building key={`${b.x}${b.z}`} position={[b.x, GROUND, b.z]} size={b.size} color={b.color} night={night} />
      ))}

      <Walker from={-hw} to={hw} z={hd + 0.75} speed={0.9} color="#6366f1" />
      <Walker from={-hw - 2} to={hw - 2} z={hd + 1.05} speed={0.65} color="#f97316" />
      <Walker from={-hw + 3} to={hw} z={hd + 0.85} speed={1.2} color="#14b8a6" />

      {/* Tối thì các bé về nhà, còn sân pickleball bật đèn đánh tiếp */}
      <Playground position={[-2, GROUND, roadZ + 7.4]} kids={dry && !night} night={night} />
      <Pickleball position={[10.5, GROUND, roadZ + 6.6]} play={dry} night={night} />
      <Mall position={[roadX + 7.8, GROUND, 2.5]} night={night} />
      <Park position={[-hw - 9.5, GROUND, 0]} people={dry && !night} night={night} />
      {[[-5, -5.4], [-2.6, -5], [2.6, -5.4], [5, -4.6], [-5, -2.2], [5, -2], [-5, 2], [5, 2.4], [-5, 5.4], [-2.4, 5.2], [2.4, 5.4], [5, 5]].map(([x, z], i) => (
        <Tree key={`park${i}`} position={[-hw - 9.5 + x, GROUND, z]} pine={i % 3 === 0} scale={1.1 + (i % 3) * 0.2} />
      ))}
      <Pagoda position={[-0.5, GROUND, -25]} night={night} />
      <Walker from={roadX + 4.8} to={roadX + 10.5} z={7.2} speed={0.8} color="#ec4899" />
      <Walker from={roadX + 5} to={roadX + 11} z={7.7} speed={0.55} color="#0ea5e9" />

      <Traffic hw={hw} hd={hd} night={night} />
    </group>
  );
}
