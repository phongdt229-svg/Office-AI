"use client";

// Văn phòng kiểu "mô hình đất sét": nhìn isometric, khối bo tròn, mỗi phòng ban một khu
import { OrbitControls, RoundedBox } from "@react-three/drei";
import { Canvas, useFrame, useThree } from "@react-three/fiber";
import { type ComponentRef, useEffect, useMemo, useRef, useState } from "react";
import { CanvasTexture, Color, DoubleSide, type Group, type Mesh, type OrthographicCamera, SRGBColorSpace, Vector3 } from "three";
import { useLoad } from "@/lib/hooks";
import { useMe } from "../layout";
import type { OfficeAgent } from "./page";
import { Effects } from "./effects";
import { Scenery } from "./scenery";
import { type Company, InfoBoard, LogoSign, NameBoard } from "./signs";
import type { Handoff } from "./use-office";
import { CITIES, EVENTS, useWorld, WEATHER } from "./world";

type Position = [number, number, number];
type Zone = { id: string; name: string; color: string; center: Position; agents: OfficeAgent[] };

const BUBBLE: Record<string, string> = { waiting_approval: "🟡 Chờ duyệt", error: "⚠️ Lỗi", budget_paused: "💤 Hết ngân sách" };
const RING: Record<string, string> = { working: "#22c55e", waiting_approval: "#f59e0b", error: "#ef4444", budget_paused: "#ef4444" };
const SKIN = ["#ffd7b5", "#f2c19c", "#e0a87e"];
const HAIR = ["#3b2a20", "#1f2430", "#8a4b2a", "#5b3a6e"];
const THEMES = {
  day: { bg: "#cfe9ff", slab: "#f6f1ea", wall: "#dfe4fb", window: "#a9dcff", wood: "#f3cfa4", ink: "#1e293b", sign: "#ffffff", sky: 1.7, sun: 1.3 },
  night: { bg: "#111531", slab: "#343a63", wall: "#2a2f55", window: "#ffd98a", wood: "#a87f64", ink: "#f8fafc", sign: "#1f2447", sky: 0.9, sun: 0.7 },
};
type Theme = (typeof THEMES)["day"];

const DESK_X = 1.9;
const DESK_Z = 2;
const ZONE_GAP = 0.9;
const ISO = new Vector3(18, 16, 18);
const LOUNGE = 3.4; // dải giải trí phía trước văn phòng

type Activity = "coffee" | "sofa" | "pingpong" | "dance" | "football";
type Spot = { x: number; z: number; face: number; activity: Activity };
const EMOJI: Record<Activity, string> = { coffee: "☕", sofa: "😌", pingpong: "🏓", dance: "🎵", football: "⚽" };

// Chỗ chơi, tính theo tâm khu giải trí; co lại khi văn phòng hẹp
function loungeSpots(width: number, z: number): Spot[] {
  const k = Math.min(1, width / 15);
  const at = (x: number, dz: number, face: number, activity: Activity): Spot => ({ x: x * k, z: z + dz, face, activity });
  return [
    at(-6, -0.35, Math.PI, "coffee"), at(-5.2, -0.1, Math.PI, "coffee"),
    at(-3.5, -0.45, 0, "sofa"), at(-2.8, -0.45, 0, "sofa"), at(-2.1, -0.45, 0, "sofa"),
    at(-0.7, 0.2, Math.PI / 2, "pingpong"), at(1.7, 0.2, -Math.PI / 2, "pingpong"),
    at(3.1, -0.3, 0.3, "dance"), at(3.9, 0.5, -0.4, "dance"),
    at(5.1, 0.2, Math.PI / 2, "football"), at(6.5, 0.2, -Math.PI / 2, "football"),
  ];
}

const mix = (a: string, b: string, t: number) => `#${new Color(a).lerp(new Color(b), t).getHexString()}`;

function layout(agents: OfficeAgent[]) {
  const groups = new Map<string, OfficeAgent[]>();
  for (const a of agents) groups.set(a.department_id, [...(groups.get(a.department_id) ?? []), a]);
  // Phòng của quản lý đứng đầu
  const list = [...groups.values()].sort((a, b) => Number(b.some((x) => x.pipeline_role === "manager")) - Number(a.some((x) => x.pipeline_role === "manager")));
  const cols = Math.max(1, Math.ceil(Math.sqrt(list.length * 1.5)));
  const rows = Math.max(1, Math.ceil(list.length / cols));
  const zoneW = 2 * DESK_X + 0.6;
  const zoneD = Math.max(1, ...list.map((g) => Math.ceil(g.length / 2))) * DESK_Z + 1.7;
  const width = cols * zoneW + (cols + 1) * ZONE_GAP;
  const depth = rows * zoneD + (rows + 1) * ZONE_GAP + LOUNGE;
  const loungeZ = depth / 2 - LOUNGE / 2;
  const aisles = Array.from({ length: cols + 1 }, (_, c) => -width / 2 + ZONE_GAP / 2 + c * (zoneW + ZONE_GAP));
  const desks = new Map<string, Position>();
  const zones: Zone[] = list.map((members, i) => {
    const x = -width / 2 + ZONE_GAP + zoneW / 2 + (i % cols) * (zoneW + ZONE_GAP);
    const z = -depth / 2 + ZONE_GAP + zoneD / 2 + Math.floor(i / cols) * (zoneD + ZONE_GAP);
    members.forEach((a, j) => {
      const alone = j === members.length - 1 && j % 2 === 0;
      desks.set(a.id, [x + (alone ? 0 : ((j % 2) - 0.5) * DESK_X), 0.12, z - zoneD / 2 + 0.7 + Math.floor(j / 2) * DESK_Z]);
    });
    return { id: members[0].department_id, name: members[0].department, color: members[0].color, center: [x, 0, z], agents: members };
  });
  return { zones, desks, width, depth, zoneW, zoneD, loungeZ, aisles };
}

// Chữ vẽ trên canvas rồi làm texture, không cần tải font
function useText(text: string, background: string, color: string) {
  const label = useMemo(() => {
    const canvas = document.createElement("canvas");
    const context = canvas.getContext("2d")!;
    const font = "700 44px system-ui, sans-serif";
    context.font = font;
    canvas.width = Math.ceil(context.measureText(text).width) + 56;
    canvas.height = 80;
    context.fillStyle = background;
    context.beginPath();
    context.roundRect(0, 0, canvas.width, canvas.height, 40);
    context.fill();
    context.font = font;
    context.fillStyle = color;
    context.textBaseline = "middle";
    context.fillText(text, 28, 43);
    const texture = new CanvasTexture(canvas);
    texture.colorSpace = SRGBColorSpace;
    texture.anisotropy = 8;
    return { texture, ratio: canvas.width / canvas.height };
  }, [text, background, color]);
  useEffect(() => () => label.texture.dispose(), [label]);
  return label;
}

function Clay({ args, color, radius = 0.06, glow, ...props }: { args: Position; color: string; radius?: number; glow?: string; position?: Position; rotation?: Position }) {
  return (
    <RoundedBox args={args} radius={radius} smoothness={3} castShadow receiveShadow {...props}>
      <meshStandardMaterial color={color} roughness={0.75} emissive={glow ?? "#000000"} emissiveIntensity={glow ? 0.7 : 0} />
    </RoundedBox>
  );
}

function Ball({ r, color, position, scale }: { r: number; color: string; position: Position; scale?: Position }) {
  return (
    <mesh position={position} scale={scale} castShadow>
      <sphereGeometry args={[r, 24, 24]} />
      <meshStandardMaterial color={color} roughness={0.7} />
    </mesh>
  );
}

function Pill({ r, length, color, position }: { r: number; length: number; color: string; position: Position }) {
  return (
    <mesh position={position} castShadow>
      <capsuleGeometry args={[r, length, 6, 16]} />
      <meshStandardMaterial color={color} roughness={0.7} />
    </mesh>
  );
}

function Plant({ position }: { position: Position }) {
  return (
    <group position={position}>
      <mesh position={[0, 0.22, 0]} castShadow>
        <cylinderGeometry args={[0.24, 0.18, 0.44, 20]} />
        <meshStandardMaterial color="#f2a27a" roughness={0.8} />
      </mesh>
      <Ball r={0.3} color="#5cc98b" position={[0, 0.68, 0]} />
      <Ball r={0.22} color="#78d9a0" position={[0.18, 0.9, 0.06]} />
      <Ball r={0.18} color="#4bb87c" position={[-0.16, 0.95, -0.04]} />
    </group>
  );
}

type Trip = { mode: "desk" | "going" | "playing" | "returning"; wait: number; path: Vector3[]; spot: number };

type WorkerProps = {
  agent: OfficeAgent;
  index: number;
  position: Position;
  theme: Theme;
  spots: Spot[];
  taken: Set<number>;
  aisles: number[];
  loungeZ: number;
  onSelect: () => void;
};

function Worker({ agent, index, position, theme, spots, taken, aisles, loungeZ, onSelect }: WorkerProps) {
  const actor = useRef<Group>(null);
  const body = useRef<Group>(null);
  const head = useRef<Group>(null);
  const left = useRef<Group>(null);
  const right = useRef<Group>(null);
  const leftLeg = useRef<Group>(null);
  const rightLeg = useRef<Group>(null);
  const trip = useRef<Trip>({ mode: "desk", wait: 1 + Math.random() * 12, path: [], spot: -1 });
  const [hover, setHover] = useState(false);
  const [activity, setActivity] = useState<Activity | null>(null);
  const still = useMemo(() => window.matchMedia("(prefers-reduced-motion: reduce)").matches, []);
  const working = agent.status === "working";
  const waiting = agent.status === "waiting_approval";
  const bubble = working ? agent.current_action : (BUBBLE[agent.status] ?? (activity && EMOJI[activity]));
  const name = useText(bubble ? `${agent.name} · ${bubble}` : agent.name, theme.sign, theme.ink);
  const ring = RING[agent.status];
  const boss = agent.pipeline_role === "manager";

  // Trả chỗ chơi khi nhân viên bị xoá hoặc tắt chế độ 3D
  useEffect(() => () => { taken.delete(trip.current.spot); }, [taken]);

  // Đường đi: lùi ra sau ghế, rẽ ra lối giữa các phòng rồi xuống khu giải trí
  function route(spot: Spot) {
    const [x, y, z] = position;
    const aisle = aisles.reduce((a, b) => (Math.abs(b - x) + Math.abs(b - spot.x) * 0.1 < Math.abs(a - x) + Math.abs(a - spot.x) * 0.1 ? b : a));
    const corridor = loungeZ - 1.35;
    return [
      new Vector3(x, y, z - 0.68),
      new Vector3(aisle, 0, z - 0.68),
      new Vector3(aisle, 0, corridor),
      new Vector3(spot.x, 0, corridor),
      new Vector3(spot.x, 0, spot.z),
    ];
  }

  useFrame(({ clock }, delta) => {
    const t = clock.elapsedTime + index * 0.7; // lệch pha để không ai cử động giống ai
    const me = actor.current;
    if (!me || !body.current || !head.current || !left.current || !right.current || !leftLeg.current || !rightLeg.current) return;
    const state = trip.current;
    const idle = agent.status === "idle" && !still;
    const step = Math.min(delta, 0.1);

    if (state.mode === "desk") {
      me.position.set(...position);
      me.rotation.y = 0;
      if (idle && (state.wait -= step) <= 0) {
        const free = spots.map((_, i) => i).filter((i) => !taken.has(i));
        if (free.length) {
          state.spot = free[Math.floor(Math.random() * free.length)];
          taken.add(state.spot);
          state.path = route(spots[state.spot]);
          state.mode = "going";
        } else state.wait = 3;
      }
    } else if (state.mode === "playing") {
      me.rotation.y = spots[state.spot].face;
      if (!idle || (state.wait -= step) <= 0) {
        // Đi ngược lại đúng đường đã tới, điểm cuối là bàn của mình
        state.path = [...route(spots[state.spot]).reverse().slice(1), new Vector3(...position)];
        taken.delete(state.spot);
        state.mode = "returning";
        setActivity(null);
      }
    } else {
      // Đang đi mà có việc thì quay đầu ngay
      if (state.mode === "going" && !idle) {
        const full = route(spots[state.spot]);
        state.path = [...full.slice(0, full.length - state.path.length).reverse(), new Vector3(...position)];
        taken.delete(state.spot);
        state.mode = "returning";
      }
      let left_ = step * (idle ? 1.5 : 4.5); // có việc thì chạy về
      while (left_ > 0 && state.path.length) {
        const next = state.path[0];
        const distance = me.position.distanceTo(next);
        if (distance > 0.001) me.rotation.y = Math.atan2(next.x - me.position.x, next.z - me.position.z);
        if (distance <= left_) {
          me.position.copy(next);
          state.path.shift();
        } else me.position.lerp(next, left_ / distance);
        left_ -= distance;
      }
      if (!state.path.length) {
        if (state.mode === "going") {
          state.mode = "playing";
          state.wait = 9 + Math.random() * 12;
          setActivity(spots[state.spot].activity);
        } else {
          state.mode = "desk";
          state.spot = -1;
          state.wait = 5 + Math.random() * 15;
        }
      }
    }

    // Tư thế
    const walking = state.mode === "going" || state.mode === "returning";
    const play = state.mode === "playing" ? spots[state.spot].activity : null;
    const seated = state.mode === "desk" || play === "sofa";
    const typing = state.mode === "desk" && working;
    const swing = walking ? Math.sin(t * (idle ? 9 : 18)) * 0.7 : 0;

    let lift = Math.abs(Math.sin(t * (typing ? 5 : 1.2))) * (typing ? 0.04 : 0.025);
    if (walking) lift = Math.abs(Math.sin(t * (idle ? 9 : 18))) * 0.06;
    if (play === "dance") lift = Math.abs(Math.sin(t * 6)) * 0.22;
    body.current.position.y = lift + (waiting && seated ? 0.2 : 0);
    body.current.rotation.y = play === "dance" ? Math.sin(t * 3) * 0.9 : 0;
    head.current.rotation.y = agent.status === "error" ? Math.sin(t * 8) * 0.35 : Math.sin(t * 0.6) * 0.18;
    head.current.rotation.x = agent.status === "budget_paused" ? 0.45 : 0;

    leftLeg.current.rotation.x = seated ? -1.45 : swing;
    rightLeg.current.rotation.x = seated ? -1.45 : play === "football" ? -Math.max(0, Math.sin(t * 3)) * 1.2 : -swing;
    left.current.rotation.x = typing ? -1.1 + Math.sin(t * 14) * 0.2 : walking ? -swing : -0.2;
    right.current.rotation.x = typing ? -1.1 + Math.cos(t * 14) * 0.2 : walking ? swing : -0.2;
    left.current.rotation.z = play === "dance" ? -2.3 - Math.sin(t * 6) * 0.4 : -0.12;
    right.current.rotation.z = (waiting && seated) || play === "dance" ? 2.5 + Math.sin(t * 6) * 0.35 : 0.15;
    if (play === "coffee") right.current.rotation.x = -1.2 - Math.max(0, Math.sin(t * 1.6)) * 0.8;
    if (play === "pingpong") right.current.rotation.x = -1.2 + Math.sin(t * 5) * 0.7;
  });

  const events = {
    onClick: (e: { stopPropagation: () => void }) => { e.stopPropagation(); onSelect(); },
    onPointerOver: (e: { stopPropagation: () => void }) => { e.stopPropagation(); setHover(true); document.body.style.cursor = "pointer"; },
    onPointerOut: () => { setHover(false); document.body.style.cursor = ""; },
  };
  const skin = SKIN[index % SKIN.length];

  return (
    <>
      <group position={position} {...events}>
        {(ring || hover) && (
          <mesh position={[0, 0.02, 0.1]} rotation={[-Math.PI / 2, 0, 0]}>
            <ringGeometry args={[0.62, 0.74, 40]} />
            <meshBasicMaterial color={ring ?? agent.color} />
          </mesh>
        )}
        {/* Ghế */}
        <Clay args={[0.55, 0.14, 0.5]} color={mix(agent.color, "#ffffff", 0.35)} position={[0, 0.34, -0.05]} />
        <Clay args={[0.55, 0.6, 0.13]} color={mix(agent.color, "#ffffff", 0.35)} position={[0, 0.66, -0.3]} />
        <Clay args={[0.12, 0.3, 0.12]} color="#64748b" position={[0, 0.15, -0.05]} />

        {/* Bàn và laptop */}
        <Clay args={[1.35, 0.1, 0.62]} color={theme.wood} radius={0.045} position={[0, 0.6, 0.58]} />
        <Clay args={[0.09, 0.55, 0.45]} color="#f8fafc" radius={0.04} position={[-0.56, 0.28, 0.58]} />
        <Clay args={[0.09, 0.55, 0.45]} color="#f8fafc" radius={0.04} position={[0.56, 0.28, 0.58]} />
        <Clay args={[0.46, 0.035, 0.3]} color="#cbd5e1" radius={0.015} position={[0, 0.67, 0.47]} />
        <Clay args={[0.46, 0.3, 0.035]} color="#cbd5e1" radius={0.015} position={[0, 0.81, 0.66]} rotation={[0.2, 0, 0]} glow={working ? "#38bdf8" : ring} />
        <mesh position={[0.44, 0.72, 0.55]} castShadow>
          <cylinderGeometry args={[0.07, 0.06, 0.14, 16]} />
          <meshStandardMaterial color={agent.color} />
        </mesh>
      </group>

      <group ref={actor} scale={hover ? 1.08 : 1} {...events}>
        {[{ ref: leftLeg, x: -0.12 }, { ref: rightLeg, x: 0.12 }].map(({ ref, x }) => (
          <group key={x} ref={ref} position={[x, 0.45, 0]}>
            <Pill r={0.09} length={0.2} color="#475569" position={[0, -0.2, 0]} />
          </group>
        ))}
        <group ref={body}>
          <Pill r={0.23} length={0.24} color={agent.color} position={[0, 0.7, 0]} />
          <group ref={head} position={[0, 1.22, 0]}>
            <Ball r={0.27} color={skin} position={[0, 0, 0]} />
            <Ball r={0.285} color={HAIR[index % HAIR.length]} position={[0, 0.08, -0.06]} scale={[1, 0.86, 0.96]} />
            <Ball r={0.035} color="#1f2430" position={[-0.09, -0.02, 0.255]} />
            <Ball r={0.035} color="#1f2430" position={[0.09, -0.02, 0.255]} />
            {boss && (
              <mesh position={[0, 0.36, -0.02]} castShadow>
                <cylinderGeometry args={[0.17, 0.12, 0.17, 5, 1, true]} />
                <meshStandardMaterial color="#fbbf24" emissive="#f59e0b" emissiveIntensity={0.3} side={DoubleSide} />
              </mesh>
            )}
          </group>
          {[{ ref: left, x: -0.27 }, { ref: right, x: 0.27 }].map(({ ref, x }) => (
            <group key={x} ref={ref} position={[x, 0.86, 0]}>
              <Pill r={0.075} length={0.24} color={agent.color} position={[0, -0.17, 0]} />
              <Ball r={0.075} color={skin} position={[0, -0.37, 0]} />
            </group>
          ))}
        </group>
        <sprite position={[0, 1.85, 0]} scale={[0.36 * name.ratio, 0.36, 1]} renderOrder={2}>
          <spriteMaterial map={name.texture} depthTest={false} />
        </sprite>
      </group>
    </>
  );
}

// Đồ đạc khu giải trí; bóng chỉ chạy khi đủ hai người chơi
function Lounge({ spots, taken, theme }: { spots: Spot[]; taken: Set<number>; theme: Theme }) {
  const pong = useRef<Mesh>(null);
  const ball = useRef<Mesh>(null);
  const of = (activity: Activity) => spots.map((s, i) => ({ ...s, i })).filter((s) => s.activity === activity);
  const [c1, c2] = of("coffee");
  const sofa = of("sofa");
  const [p1, p2] = of("pingpong");
  const [f1, f2] = of("football");
  const table = (p1.x + p2.x) / 2;
  useFrame(({ clock }) => {
    const t = clock.elapsedTime;
    if (!pong.current || !ball.current) return;
    const rally = taken.has(p1.i) && taken.has(p2.i);
    pong.current.visible = rally;
    pong.current.position.set(table + Math.sin(t * 5) * 0.75, 0.75 + Math.abs(Math.cos(t * 5)) * 0.35, p1.z);
    const playing = taken.has(f1.i) && taken.has(f2.i);
    const x = (f1.x + f2.x) / 2 + (playing ? Math.sin(t * 1.5) * (f2.x - f1.x) * 0.35 : 0);
    ball.current.position.x = x;
    ball.current.rotation.z = -x * 6;
  });

  return (
    <group>
      {/* Quầy cà phê */}
      <Clay args={[1.5, 0.75, 0.5]} color={theme.wood} position={[(c1.x + c2.x) / 2, 0.38, c1.z - 0.65]} />
      <Clay args={[0.42, 0.5, 0.3]} color="#ef6b6b" position={[c1.x, 1, c1.z - 0.65]} />
      <Ball r={0.09} color="#ffffff" position={[c2.x, 0.84, c2.z - 0.85]} />
      {/* Sofa */}
      <Clay args={[2.3, 0.3, 0.6]} color="#8b9cf7" radius={0.12} position={[sofa[1].x, 0.22, sofa[1].z]} />
      <Clay args={[2.3, 0.55, 0.22]} color="#7486ee" radius={0.1} position={[sofa[1].x, 0.62, sofa[1].z - 0.36]} />
      <Clay args={[0.2, 0.5, 0.75]} color="#7486ee" radius={0.09} position={[sofa[1].x - 1.2, 0.34, sofa[1].z - 0.05]} />
      <Clay args={[0.2, 0.5, 0.75]} color="#7486ee" radius={0.09} position={[sofa[1].x + 1.2, 0.34, sofa[1].z - 0.05]} />
      {/* Bàn bóng bàn */}
      <Clay args={[1.7, 0.08, 1]} color="#2fa37c" radius={0.035} position={[table, 0.62, p1.z]} />
      <Clay args={[0.04, 0.14, 1.05]} color="#ffffff" radius={0.015} position={[table, 0.73, p1.z]} />
      <Clay args={[0.12, 0.6, 0.8]} color="#64748b" position={[table - 0.6, 0.3, p1.z]} />
      <Clay args={[0.12, 0.6, 0.8]} color="#64748b" position={[table + 0.6, 0.3, p1.z]} />
      <mesh ref={pong}>
        <sphereGeometry args={[0.07, 16, 16]} />
        <meshStandardMaterial color="#ffffff" />
      </mesh>
      {/* Sàn nhảy và loa */}
      <mesh position={[(spots[7].x + spots[8].x) / 2, 0.012, (spots[7].z + spots[8].z) / 2]} rotation={[-Math.PI / 2, 0, 0]} receiveShadow>
        <circleGeometry args={[0.95, 40]} />
        <meshStandardMaterial color="#c4a7f5" />
      </mesh>
      <Clay args={[0.4, 0.6, 0.35]} color="#1f2937" position={[spots[7].x + 0.5, 0.3, spots[7].z - 0.6]} />
      {/* Quả bóng */}
      <mesh ref={ball} position={[(f1.x + f2.x) / 2, 0.17, f1.z]} castShadow>
        <icosahedronGeometry args={[0.17, 1]} />
        <meshStandardMaterial color="#ffffff" flatShading />
      </mesh>
    </group>
  );
}

function Department({ zone, width, depth, theme, night }: { zone: Zone; width: number; depth: number; theme: Theme; night: boolean }) {
  const sign = useText(zone.name, zone.color, "#ffffff");
  return (
    <group position={zone.center}>
      <Clay args={[width, 0.12, depth]} color={mix(zone.color, night ? "#20254a" : "#ffffff", night ? 0.62 : 0.72)} position={[0, 0.06, 0]} />
      <mesh position={[0, 0.135, depth / 2 - 0.4]} rotation={[-Math.PI / 2, 0, 0]}>
        <planeGeometry args={[Math.min(0.5 * sign.ratio, width - 0.2), 0.5]} />
        <meshBasicMaterial map={sign.texture} transparent color={night ? "#dddddd" : "#ffffff"} />
      </mesh>
    </group>
  );
}

// Gói việc bay theo hình vòng cung từ bàn người giao sang bàn người nhận
function Packet({ from, to }: { from: Position; to: Position }) {
  const ball = useRef<Group>(null);
  const started = useRef<number | null>(null);
  useFrame(({ clock }) => {
    started.current ??= clock.elapsedTime;
    const t = Math.min((clock.elapsedTime - started.current) / 1.6, 1);
    if (!ball.current) return;
    ball.current.position.set(from[0] + (to[0] - from[0]) * t, 1.5 + Math.sin(Math.PI * t) * 2, from[2] + (to[2] - from[2]) * t);
    ball.current.rotation.set(t * 6, t * 9, 0);
    ball.current.visible = t < 1;
  });
  return (
    <group ref={ball} position={from}>
      <Clay args={[0.34, 0.24, 0.06]} color="#ffffff" radius={0.025} glow="#38bdf8" />
    </group>
  );
}

// Camera isometric: tự co cho vừa khung, bay tới phòng ban đang chọn
function Rig({ focus, width, depth }: { focus: Zone | undefined; width: number; depth: number }) {
  const controls = useRef<ComponentRef<typeof OrbitControls>>(null);
  const { size } = useThree();
  const moving = useRef(true);
  const span = focus ? 8 : width + depth + 20;
  const zoom = Math.min(size.width / (span * 0.74), size.height / (span * 0.45 + 2.5));
  const target = useMemo(() => new Vector3(focus?.center[0] ?? -3.5, 0.4, focus?.center[2] ?? 0), [focus?.center[0], focus?.center[2]]);

  useEffect(() => { moving.current = true; }, [target, zoom]);
  useFrame(({ camera }, delta) => {
    const orbit = controls.current;
    if (!orbit || !moving.current) return;
    const view = camera as OrthographicCamera;
    const k = 1 - Math.exp(-6 * delta);
    orbit.target.lerp(target, k);
    view.position.lerp(target.clone().add(ISO), k);
    view.zoom += (zoom - view.zoom) * k;
    view.updateProjectionMatrix();
    orbit.update();
    if (orbit.target.distanceTo(target) < 0.02 && Math.abs(view.zoom - zoom) < 0.2) moving.current = false;
  });

  return (
    <OrbitControls
      ref={controls}
      enablePan={false}
      onStart={() => { moving.current = false; }}
      minZoom={12}
      maxZoom={160}
      minPolarAngle={0.6}
      maxPolarAngle={1.2}
      minAzimuthAngle={0}
      maxAzimuthAngle={Math.PI / 2}
    />
  );
}

export default function Scene({ agents, handoffs, onSelect }: { agents: OfficeAgent[]; handoffs: Handoff[]; onSelect: (a: OfficeAgent) => void }) {
  const { night, event, weather, temp, city, year, settings } = useWorld();
  const [panel, setPanel] = useState(false);
  // Trời xấu thì tối và xám hơn
  const dim = weather === "storm" ? 0.55 : weather === "rain" ? 0.7 : weather === "cloudy" || weather === "fog" || weather === "snow" ? 0.85 : 1;
  const [focusId, setFocus] = useState<string | null>(null);
  const [menu, setMenu] = useState(false);
  const theme = night ? THEMES.night : THEMES.day;
  const { zones, desks, width, depth, zoneW, zoneD, loungeZ, aisles } = layout(agents);
  const spots = useMemo(() => loungeSpots(width, loungeZ), [width, loungeZ]);
  const taken = useMemo(() => new Set<number>(), []);
  const lounge: Zone = { id: "lounge", name: "Khu giải trí", color: "#14b8a6", center: [0, 0, loungeZ], agents: [] };
  const focus = [...zones, lounge].find((z) => z.id === focusId);
  const count = (...status: string[]) => agents.filter((a) => status.includes(a.status)).length;
  const glass = `rounded-full border px-3 py-1.5 text-sm font-medium shadow-sm backdrop-blur-md ${night ? "border-white/15 bg-white/10 text-white" : "border-white/80 bg-white/60 text-slate-800"}`;

  const workspace = useMe().workspaces[0];
  const brand = useLoad<{ brand_name: string; tone_of_voice: string | null } | null>(`/workspaces/${workspace.id}/brand-kit`).data;
  const [about, setAbout] = useState(false);
  const managers = agents.filter((a) => a.pipeline_role === "manager").map((a) => a.name);
  const company: Company = {
    name: brand?.brand_name ?? workspace.name,
    tone: brand?.tone_of_voice ?? null,
    rows: [
      ["Không gian", workspace.name],
      ["Phòng ban", `${zones.length}`],
      ["Nhân viên AI", `${agents.length}`],
      ["Quản lý", managers.join(", ") || "Chưa có"],
      ["Hôm nay", new Date().toLocaleDateString("vi-VN")],
    ],
  };

  return (
    <div className="relative h-[65dvh] lg:h-[calc(100dvh-10rem)] overflow-hidden rounded-3xl" style={{ background: mix(theme.bg, "#64748b", (1 - dim) * 0.9) }}>
      <Canvas orthographic flat shadows="percentage" camera={{ position: ISO.toArray(), zoom: 40, near: 0.1, far: 200 }} dpr={[1, 2]}>
        <hemisphereLight args={["#ffffff", "#b9a9d6", theme.sky * (0.4 + 0.6 * dim)]} />
        <directionalLight
          position={[4, 12, 8]}
          intensity={theme.sun * dim}
          castShadow
          shadow-mapSize={[3072, 3072]}
          shadow-camera-left={-24}
          shadow-camera-right={24}
          shadow-camera-top={24}
          shadow-camera-bottom={-24}
          shadow-normalBias={0.03}
        />
        {/* Sàn nổi như một mô hình thu nhỏ, hai tường phía xa */}
        <Clay args={[width, 0.5, depth]} color={theme.slab} radius={0.2} position={[0, -0.25, 0]} />
        <Clay args={[width, 2.2, 0.25]} color={theme.wall} position={[0, 1.1, -depth / 2 + 0.12]} />
        <Clay args={[0.25, 2.2, depth]} color={theme.wall} position={[-width / 2 + 0.12, 1.1, 0]} />
        {Array.from({ length: Math.floor(width / 3) }, (_, i) => (
          <Clay key={i} args={[1.6, 1, 0.08]} color={theme.window} glow={night ? theme.window : undefined} position={[-width / 2 + 2 + i * 3, 1.25, -depth / 2 + 0.27]} />
        ))}
        <NameBoard position={[0, -0.5, depth / 2 + 1.6]} name={company.name} />
        <LogoSign position={[-width / 2 + 0.3, 1.5, -2.2]} />
        <InfoBoard position={[-width / 2 + 0.3, 1.5, 2.2]} company={company} onClick={() => setAbout(true)} />
        <Plant position={[-width / 2 + 0.55, 0, -depth / 2 + 0.55]} />
        <Plant position={[width / 2 - 0.45, 0, -depth / 2 + 0.55]} />
        <Plant position={[-width / 2 + 0.55, 0, depth / 2 - 0.45]} />

        {zones.map((zone) => (
          <Department key={zone.id} zone={zone} width={zoneW} depth={zoneD} theme={theme} night={night} />
        ))}
        {agents.map((agent, i) => (
          <Worker key={agent.id} agent={agent} index={i} theme={theme} onSelect={() => onSelect(agent)} position={desks.get(agent.id)!} spots={spots} taken={taken} aisles={aisles} loungeZ={loungeZ} />
        ))}
        <Lounge spots={spots} taken={taken} theme={theme} />
        {handoffs.map((h) => {
          const from = desks.get(h.from);
          const to = desks.get(h.to);
          return from && to ? <Packet key={h.id} from={from} to={to} /> : null;
        })}
        <Scenery width={width} depth={depth} night={night} dry={weather !== "rain" && weather !== "storm"} />
        <Effects event={event} weather={weather} width={width} depth={depth} year={year} />
        <Rig focus={focus} width={width} depth={depth} />
      </Canvas>

      <div className="pointer-events-none absolute inset-x-3 top-3 flex flex-wrap items-start justify-between gap-2">
        <div className="flex flex-wrap gap-2">
          <p className={glass}>🟢 {count("working")} đang làm · 🟡 {count("waiting_approval")} chờ duyệt · 🔴 {count("error", "budget_paused")} cần xem</p>
          {(event || weather) && (
            <p className={glass}>
              {event && `${EVENTS[event].emoji} ${EVENTS[event].label}`}
              {event && weather && " · "}
              {weather && `${WEATHER[weather][0]} ${WEATHER[weather][1]}${temp === null ? "" : ` ${temp}°C`}${city ? ` ở ${city}` : ""}`}
            </p>
          )}
        </div>
        <div className="ml-auto flex gap-2">
          <button type="button" onClick={() => settings.setTime(night ? "day" : "night")} className={`${glass} pointer-events-auto`}>
            {night ? "☀️ Ban ngày" : "🌙 Ban đêm"}
          </button>
          <button type="button" onClick={() => setAbout(!about)} aria-expanded={about} className={`${glass} pointer-events-auto`}>🏢 Công ty</button>
          <button type="button" onClick={() => setPanel(!panel)} aria-expanded={panel} className={`${glass} pointer-events-auto`}>🎛️ Khung cảnh</button>
        </div>
        {about && (
          <div className={`pointer-events-auto ml-auto w-80 basis-full !rounded-2xl sm:basis-auto ${glass}`}>
            <p className="text-base font-bold">{company.name}</p>
            <dl className="mt-1 grid grid-cols-[auto_1fr] gap-x-3 gap-y-1">
              {company.rows.map(([label, value]) => (
                <div key={label} className="contents">
                  <dt className="opacity-70">{label}</dt>
                  <dd>{value}</dd>
                </div>
              ))}
            </dl>
            {company.tone && <p className="mt-2 line-clamp-4 text-xs opacity-70">Giọng thương hiệu: {company.tone}</p>}
          </div>
        )}
        {panel && (
          <div className={`pointer-events-auto ml-auto flex w-80 basis-full flex-col gap-2 !rounded-2xl sm:basis-auto ${glass}`}>
            {[
              { label: "Giờ", value: settings.time, set: settings.setTime, options: [["auto", "Theo giờ thật"], ["day", "Ban ngày"], ["night", "Ban đêm"]] },
              { label: "Sự kiện", value: settings.season, set: settings.setSeason, options: [["auto", "Theo lịch"], ["none", "Không trang trí"], ...Object.entries(EVENTS).map(([id, e]) => [id, `${e.label} (${e.when})`])] },
              { label: "Thời tiết", value: settings.place, set: settings.setPlace, options: [["off", "Tắt"], ...Object.entries(CITIES).map(([id, c]) => [id, c[0]]), ["try-rain", "Xem thử: mưa"], ["try-storm", "Xem thử: giông"], ["try-fog", "Xem thử: sương mù"]] },
            ].map((field) => (
              <label key={field.label} className="flex items-center justify-between gap-2">
                {field.label}
                <select value={field.value} onChange={(e) => field.set(e.target.value)} className="w-56 rounded-lg border border-slate-200 bg-white px-2 py-1 text-slate-800">
                  {field.options.map(([id, text]) => <option key={id} value={id}>{text}</option>)}
                </select>
              </label>
            ))}
            {settings.place in CITIES && <p className="text-xs opacity-70">Dữ liệu thời tiết: Open-Meteo.com</p>}
          </div>
        )}
      </div>
      {/* Gom các khu vào một nút, bấm mới mở danh sách */}
      <div className="absolute bottom-3 left-3 flex max-h-[70%] max-w-[calc(100%-1.5rem)] flex-col items-start gap-2">
        {menu && (
          <div className={`grid w-96 max-w-full grid-cols-2 gap-1 overflow-y-auto !rounded-2xl !p-2 ${glass}`}>
            {[null, ...zones, lounge].map((z) => (
              <button key={z?.id ?? "all"} type="button" onClick={() => { setFocus(z?.id ?? null); setMenu(false); }} aria-pressed={focus?.id === z?.id} className={`flex items-center gap-2 rounded-lg px-2 py-1 text-left ${focus?.id === z?.id ? "bg-indigo-500 text-white" : "hover:bg-indigo-500/15"}`}>
                <span className="size-2.5 shrink-0 rounded-full" style={{ background: z?.color ?? "#94a3b8" }} />
                <span className="truncate">{z?.name ?? "Toàn cảnh"}</span>
              </button>
            ))}
          </div>
        )}
        <button type="button" onClick={() => setMenu(!menu)} aria-expanded={menu} className={`${glass} shrink-0`}>
          📍 {focus?.name ?? "Toàn cảnh"} {menu ? "▾" : "▴"}
        </button>
      </div>
    </div>
  );
}
