"use client";

// Trang trí theo ngày lễ và hiệu ứng thời tiết
import { useFrame } from "@react-three/fiber";
import { useEffect, useMemo, useRef } from "react";
import { AdditiveBlending, BufferGeometry, CanvasTexture, DoubleSide, Float32BufferAttribute, type Group, type Points, type PointsMaterial, SRGBColorSpace } from "three";
import { EVENTS, type EventId, type Weather } from "./world";

type Vec = [number, number, number];

const reducedMotion = () => window.matchMedia("(prefers-reduced-motion: reduce)").matches;

// Số giả ngẫu nhiên cố định, để mỗi lần vẽ lại không nhảy chỗ
const noise = (i: number) => {
  const x = Math.sin(i * 127.1) * 43758.5453;
  return x - Math.floor(x);
};

function useGeometry(points: Float32Array) {
  const geometry = useMemo(() => new BufferGeometry().setAttribute("position", new Float32BufferAttribute(points, 3)), [points]);
  useEffect(() => () => geometry.dispose(), [geometry]);
  return geometry;
}

// Mưa là đoạn thẳng, tuyết là chấm; rơi hết thì quay lại trên cao
function Falling({ kind }: { kind: "rain" | "snow" }) {
  const group = useRef<Group>(null);
  const count = kind === "rain" ? 900 : 600;
  const height = 14;
  const points = useMemo(() => {
    const list: number[] = [];
    for (let i = 0; i < count; i++) {
      const x = noise(i) * 56 - 28;
      const y = noise(i + count) * height;
      const z = noise(i + 2 * count) * 56 - 28;
      // Vẽ hai tầng giống nhau để vòng lặp liền mạch
      for (const lift of [0, height]) {
        list.push(x, y + lift, z);
        if (kind === "rain") list.push(x - 0.08, y + lift + 0.55, z);
      }
    }
    return new Float32Array(list);
  }, [kind, count]);
  const geometry = useGeometry(points);
  useFrame(({ clock }) => {
    if (group.current) group.current.position.y = -((clock.elapsedTime * (kind === "rain" ? 11 : 1.2)) % height);
  });
  return (
    <group ref={group}>
      {kind === "rain" ? (
        <lineSegments geometry={geometry}>
          <lineBasicMaterial color="#8fb7ff" transparent opacity={0.55} />
        </lineSegments>
      ) : (
        <points geometry={geometry}>
          <pointsMaterial color="#ffffff" size={4} sizeAttenuation={false} />
        </points>
      )}
    </group>
  );
}

function Burst({ position, color, offset }: { position: Vec; color: string; offset: number }) {
  const ref = useRef<Points>(null);
  const directions = useMemo(() => {
    const list = new Float32Array(90 * 3);
    for (let i = 0; i < 90; i++) {
      const y = 1 - (2 * (i + 0.5)) / 90;
      const r = Math.sqrt(1 - y * y);
      list.set([Math.cos(i * 2.4) * r, y, Math.sin(i * 2.4) * r], i * 3);
    }
    return list;
  }, []);
  const geometry = useGeometry(directions);
  useFrame(({ clock }) => {
    const points = ref.current;
    if (!points) return;
    const t = ((clock.elapsedTime + offset) % 2.6) / 2.6;
    points.scale.setScalar(0.2 + Math.sqrt(t) * 2.4);
    points.position.set(position[0], position[1] - t * t * 1.2, position[2]);
    (points.material as PointsMaterial).opacity = 1 - t * t;
  });
  return (
    <points ref={ref} geometry={geometry} position={position}>
      <pointsMaterial color={color} size={5} sizeAttenuation={false} transparent depthWrite={false} blending={AdditiveBlending} />
    </points>
  );
}

function Banner({ text, position }: { text: string; position: Vec }) {
  const label = useMemo(() => {
    const canvas = document.createElement("canvas");
    const context = canvas.getContext("2d")!;
    const font = "700 64px system-ui, sans-serif";
    context.font = font;
    canvas.width = Math.ceil(context.measureText(text).width) + 80;
    canvas.height = 120;
    context.fillStyle = "#b91c1c";
    context.beginPath();
    context.roundRect(0, 0, canvas.width, canvas.height, 60);
    context.fill();
    context.font = font;
    context.fillStyle = "#fde68a";
    context.textBaseline = "middle";
    context.fillText(text, 40, 64);
    const texture = new CanvasTexture(canvas);
    texture.colorSpace = SRGBColorSpace;
    return { texture, ratio: canvas.width / canvas.height };
  }, [text]);
  useEffect(() => () => label.texture.dispose(), [label]);
  return (
    <sprite position={position} scale={[0.9 * label.ratio, 0.9, 1]}>
      <spriteMaterial map={label.texture} depthTest={false} />
    </sprite>
  );
}

function Blob({ r, color, position, glow, scale }: { r: number; color: string; position: Vec; glow?: boolean; scale?: Vec }) {
  return (
    <mesh position={position} scale={scale} castShadow>
      <icosahedronGeometry args={[r, 1]} />
      <meshStandardMaterial color={color} flatShading emissive={glow ? color : "#000000"} emissiveIntensity={glow ? 0.8 : 0} />
    </mesh>
  );
}

function Stick({ position, height, r, color }: { position: Vec; height: number; r: number; color: string }) {
  return (
    <mesh position={position} castShadow>
      <cylinderGeometry args={[r, r, height, 8]} />
      <meshStandardMaterial color={color} />
    </mesh>
  );
}

function Blossom({ position, color }: { position: Vec; color: string }) {
  return (
    <group position={position}>
      <Stick position={[0, 0.2, 0]} height={0.4} r={0.28} color="#b45309" />
      <Stick position={[0, 0.9, 0]} height={1.2} r={0.07} color="#6b4226" />
      {Array.from({ length: 26 }, (_, i) => (
        <Blob key={i} r={0.11} color={color} position={[(noise(i) - 0.5) * 1.4, 1 + noise(i + 40) * 1.1, (noise(i + 80) - 0.5) * 1.4]} />
      ))}
    </group>
  );
}

function Lantern({ position }: { position: Vec }) {
  const ref = useRef<Group>(null);
  useFrame(({ clock }) => {
    if (ref.current) ref.current.rotation.z = Math.sin(clock.elapsedTime * 1.5 + position[0]) * 0.12;
  });
  return (
    <group ref={ref} position={position}>
      <Stick position={[0, -0.15, 0]} height={0.3} r={0.01} color="#1f2937" />
      <Blob r={0.28} color="#ef4444" position={[0, -0.5, 0]} scale={[1, 0.85, 1]} glow />
      <Stick position={[0, -0.82, 0]} height={0.22} r={0.04} color="#fbbf24" />
    </group>
  );
}

function XmasTree({ position }: { position: Vec }) {
  return (
    <group position={position}>
      <Stick position={[0, 0.25, 0]} height={0.5} r={0.14} color="#6b4226" />
      {[[0.9, 0.9], [0.7, 1.5], [0.48, 2.05]].map(([r, y]) => (
        <mesh key={y} position={[0, y, 0]} castShadow>
          <coneGeometry args={[r, 0.9, 10]} />
          <meshStandardMaterial color="#15803d" flatShading />
        </mesh>
      ))}
      {Array.from({ length: 18 }, (_, i) => {
        const y = 0.65 + (i / 18) * 1.6;
        const r = 0.85 - (y - 0.65) * 0.42;
        return <Blob key={i} r={0.08} color={["#ef4444", "#fbbf24", "#60a5fa"][i % 3]} position={[Math.cos(i * 2.4) * r, y, Math.sin(i * 2.4) * r]} glow />;
      })}
      <Blob r={0.17} color="#fde047" position={[0, 2.6, 0]} glow />
    </group>
  );
}

function Flag({ position, color = "#da251d", emblem = "#ffde00", sides = 5 }: { position: Vec; color?: string; emblem?: string; sides?: number }) {
  const cloth = useRef<Group>(null);
  useFrame(({ clock }) => {
    if (cloth.current) cloth.current.rotation.y = Math.sin(clock.elapsedTime * 3 + position[0]) * 0.25;
  });
  return (
    <group position={position}>
      <Stick position={[0, 0.9, 0]} height={1.8} r={0.03} color="#94a3b8" />
      <group ref={cloth} position={[0, 1.5, 0]}>
        <mesh position={[0.4, 0, 0]}>
          <planeGeometry args={[0.8, 0.54]} />
          <meshStandardMaterial color={color} side={DoubleSide} />
        </mesh>
        <mesh position={[0.4, 0, 0.01]} rotation={[0, 0, Math.PI / 2]}>
          <circleGeometry args={[0.15, sides]} />
          <meshBasicMaterial color={emblem} side={DoubleSide} />
        </mesh>
      </group>
    </group>
  );
}

// Nhấp nhô nhẹ: bóng bay, trái tim, hoa đăng
function Float({ position, still, children }: { position: Vec; still: boolean; children: React.ReactNode }) {
  const ref = useRef<Group>(null);
  useFrame(({ clock }) => {
    if (ref.current && !still) ref.current.position.y = position[1] + Math.sin(clock.elapsedTime * 1.6 + position[0]) * 0.2;
  });
  return <group ref={ref} position={position}>{children}</group>;
}

function Heart({ color }: { color: string }) {
  return (
    <>
      <Blob r={0.25} color={color} position={[-0.17, 0.12, 0]} glow />
      <Blob r={0.25} color={color} position={[0.17, 0.12, 0]} glow />
      <mesh position={[0, -0.16, 0]} rotation={[Math.PI, 0, 0]} scale={[1, 1, 0.65]}>
        <coneGeometry args={[0.4, 0.45, 12]} />
        <meshStandardMaterial color={color} emissive={color} emissiveIntensity={0.8} />
      </mesh>
    </>
  );
}

function Balloon({ color }: { color: string }) {
  return (
    <>
      <Blob r={0.32} color={color} position={[0, 0, 0]} scale={[1, 1.2, 1]} />
      <Stick position={[0, -0.8, 0]} height={0.85} r={0.008} color="#64748b" />
    </>
  );
}

function Bouquet({ position, colors }: { position: Vec; colors: string[] }) {
  return (
    <group position={position}>
      <Stick position={[0, 0.25, 0]} height={0.5} r={0.22} color="#a78bfa" />
      {Array.from({ length: 14 }, (_, i) => (
        <Blob key={i} r={0.14} color={colors[i % colors.length]} position={[(noise(i) - 0.5) * 0.7, 0.6 + noise(i + 20) * 0.45, (noise(i + 60) - 0.5) * 0.7]} />
      ))}
    </group>
  );
}

// Mâm quả: Đoan ngọ, Giỗ Tổ
function Tray({ position, colors }: { position: Vec; colors: string[] }) {
  return (
    <group position={position}>
      <Stick position={[0, 0.25, 0]} height={0.5} r={0.18} color="#7c2d12" />
      <Stick position={[0, 0.54, 0]} height={0.08} r={0.62} color="#b45309" />
      {Array.from({ length: 13 }, (_, i) => (
        <Blob key={i} r={0.14} color={colors[i % colors.length]} position={[Math.cos(i * 2.4) * (i % 7) * 0.07, 0.72 + (i < 4 ? 0.2 : 0), Math.sin(i * 2.4) * (i % 7) * 0.07]} />
      ))}
    </group>
  );
}

// Chồng sách hoặc hộp quà
function Stack({ position, colors, gift }: { position: Vec; colors: string[]; gift?: boolean }) {
  return (
    <group position={position}>
      {colors.map((color, i) => {
        const size: Vec = gift ? [0.7 - i * 0.16, 0.45 - i * 0.07, 0.7 - i * 0.16] : [0.9, 0.18, 0.65];
        return (
          <mesh key={i} position={[0, gift ? 0.22 + i * 0.4 : 0.1 + i * 0.19, 0]} rotation={[0, i * 0.35, 0]} castShadow>
            <boxGeometry args={size} />
            <meshStandardMaterial color={color} />
          </mesh>
        );
      })}
    </group>
  );
}

function Decorations({ event, hw, hd, year, still }: { event: EventId; hw: number; hd: number; year: number; still: boolean }) {
  const front = hd + 1.4; // vỉa hè trước văn phòng
  const along = [-0.8, -0.4, 0, 0.4, 0.8].map((k) => k * hw);
  const corners: Vec[] = [[-hw + 1.4, 0, hd - 1.2], [hw - 1.2, 0, hd - 1.2], [-hw + 1.4, 0, -hd + 1]];
  const greeting = `${EVENTS[event].emoji} ${EVENTS[event].greeting}${event === "newyear" || event === "tet" ? ` ${year}` : ""}`;
  const is = (...ids: EventId[]) => ids.includes(event);
  const pink = ["#f472b6", "#fb7185", "#fde047", "#ffffff"];
  return (
    <>
      <Banner text={greeting} position={[-1.5, 3.4, -hd]} />
      {event === "newyear" && !still && (
        <>
          {[["#f472b6", -0.7], ["#fbbf24", -0.15], ["#22d3ee", 0.4], ["#a78bfa", 0.85]].map(([color, k], i) => (
            <Burst key={i} color={color as string} offset={i * 0.65} position={[(k as number) * hw, 4.5 + (i % 2), -hd + 1]} />
          ))}
        </>
      )}
      {is("newyear", "tet", "midautumn", "nguyentieu") && along.map((x) => <Lantern key={x} position={[x, 2.9, -hd + 0.4]} />)}
      {event === "tet" && (
        <>
          <Blossom position={corners[0]} color="#fb7185" />
          <Blossom position={corners[1]} color="#facc15" />
          <Blossom position={corners[2]} color="#fb7185" />
        </>
      )}
      {is("midautumn", "nguyentieu") && <Blob r={1.3} color="#fef3c7" position={[hw - 3, 6, -hd - 2]} glow />}
      {is("liberation", "independence") && along.map((x) => <Flag key={x} position={[x, -0.5, front]} />)}
      {is("hungvuong") && (
        <>
          {along.map((x, i) => <Flag key={x} position={[x, -0.5, front]} color={["#dc2626", "#facc15", "#16a34a", "#2563eb", "#dc2626"][i]} emblem="#fef3c7" sides={4} />)}
          {corners.map((p, i) => <Tray key={i} position={p} colors={["#facc15", "#16a34a", "#f97316"]} />)}
        </>
      )}
      {is("valentine") &&
        along.map((x, i) => (
          <Float key={x} position={[x, 3 + (i % 2) * 0.5, -hd + 0.5]} still={still}>
            <Heart color={i % 2 ? "#f472b6" : "#ef4444"} />
          </Float>
        ))}
      {is("valentine") && corners.map((p, i) => <Bouquet key={i} position={p} colors={["#ef4444", "#f472b6"]} />)}
      {is("women", "vnwomen", "teachers") && along.map((x) => <Bouquet key={x} position={[x, -0.5, front]} colors={pink} />)}
      {is("women", "vnwomen") && corners.map((p, i) => <Bouquet key={i} position={p} colors={pink} />)}
      {is("teachers") && corners.map((p, i) => <Stack key={i} position={p} colors={["#2563eb", "#dc2626", "#16a34a", "#f59e0b"]} />)}
      {is("children", "sale") &&
        [...along, -hw * 0.6, hw * 0.6].map((x, i) => (
          <Float key={i} position={[x, 3 + (i % 3) * 0.4, -hd + 0.5]} still={still}>
            <Balloon color={["#ef4444", "#3b82f6", "#facc15", "#22c55e", "#a855f7"][i % 5]} />
          </Float>
        ))}
      {is("sale") && corners.map((p, i) => <Stack key={i} position={p} colors={["#ef4444", "#3b82f6", "#facc15"]} gift />)}
      {is("doanngo") && corners.map((p, i) => <Tray key={i} position={p} colors={["#9f1239", "#dc2626", "#65a30d"]} />)}
      {is("vulan") && corners.map((p, i) => <Bouquet key={i} position={p} colors={["#f9a8d4", "#fbcfe8", "#ffffff"]} />)}
      {is("vulan") &&
        along.map((x, i) => (
          <Float key={x} position={[x, 2.4 + (i % 2) * 0.6, -hd + 0.5]} still={still}>
            <Blob r={0.3} color="#f9a8d4" position={[0, 0, 0]} scale={[1.2, 0.6, 1.2]} glow />
            <Blob r={0.12} color="#fde047" position={[0, 0.2, 0]} glow />
          </Float>
        ))}
      {event === "halloween" &&
        [...along.map((x): Vec => [x, -0.25, front]), ...corners].map((p, i) => (
          <group key={i} position={p}>
            <Blob r={0.3} color="#f97316" position={[0, 0.05, 0]} scale={[1.15, 0.85, 1.15]} glow={i % 2 === 0} />
            <Stick position={[0, 0.36, 0]} height={0.14} r={0.05} color="#166534" />
          </group>
        ))}
      {event === "christmas" && (
        <>
          <XmasTree position={corners[0]} />
          <XmasTree position={corners[1]} />
          {!still && <Falling kind="snow" />}
        </>
      )}
    </>
  );
}

export function Effects({ event, weather, width, depth, year }: { event: EventId | null; weather: Weather | null; width: number; depth: number; year: number }) {
  const still = useMemo(reducedMotion, []);
  const flash = useRef<{ intensity: number } | null>(null);
  useFrame(({ clock }) => {
    // Chớp: hai lần loé ngắn mỗi 7 giây
    const t = clock.elapsedTime % 7;
    if (flash.current) flash.current.intensity = t < 0.08 || (t > 0.2 && t < 0.26) ? 2.5 : 0;
  });
  return (
    <>
      {event && <Decorations event={event} hw={width / 2} hd={depth / 2} year={year} still={still} />}
      {!still && (weather === "rain" || weather === "storm") && <Falling kind="rain" />}
      {!still && weather === "snow" && <Falling kind="snow" />}
      {!still && weather === "storm" && <ambientLight ref={flash} color="#dbeafe" intensity={0} />}
      {weather === "fog" && <fog attach="fog" args={["#cbd5e1", 30, 60]} />}
    </>
  );
}
