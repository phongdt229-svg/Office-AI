"use client";

// Sân pickleball và trung tâm thương mại quanh văn phòng
import { useEffect, useMemo } from "react";
import { CanvasTexture, SRGBColorSpace } from "three";
import { Block, Kid, Moving, Pole } from "./playground";

type Vec = [number, number, number];

function Player({ x, z, side, color }: { x: number; z: number; side: number; color: string }) {
  return (
    <Moving position={[x, 0.05, z]} move={(g, t) => { g.position.z = z + Math.sin(t * 1.7 + x + z) * 0.35; }}>
      <group scale={1.25}>
        <Kid color={color} />
        <Moving position={[side * 0.2, 0.35, 0]} move={(g, t) => { g.rotation.z = Math.sin(t * 5 + x) * 0.5; }}>
          <Block args={[0.06, 0.26, 0.2]} position={[side * 0.06, 0.08, 0]} color="#111827" />
        </Moving>
      </group>
    </Moving>
  );
}

// play=false khi trời mưa: sân trống. Tối thì bật đèn, vẫn đánh
export function Pickleball({ position, play, night }: { position: Vec; play: boolean; night: boolean }) {
  const [w, d] = [6.4, 3.4];
  const white = "#f8fafc";
  return (
    <group position={position} scale={1.15}>
      <Block args={[w + 1.4, 0.05, d + 1.2]} position={[0, 0.02, 0]} color={night ? "#25604a" : "#4ade80"} />
      <Block args={[w, 0.02, d]} position={[0, 0.055, 0]} color={night ? "#27508f" : "#3b82f6"} />
      {/* Vùng cấm vô-lê hai bên lưới */}
      <Block args={[2, 0.02, d]} position={[0, 0.06, 0]} color={night ? "#9a5b2c" : "#fb923c"} />
      {[-d / 2, d / 2].map((z) => <Block key={z} args={[w, 0.01, 0.07]} position={[0, 0.075, z]} color={white} />)}
      {[-w / 2, -1, 1, w / 2].map((x) => <Block key={x} args={[0.07, 0.01, d]} position={[x, 0.075, 0]} color={white} />)}
      {[-1, 1].map((s) => <Block key={s} args={[w / 2 - 1, 0.01, 0.06]} position={[(s * (w / 2 + 1)) / 2, 0.075, 0]} color={white} />)}
      {/* Lưới */}
      {[-1, 1].map((s) => <Pole key={s} position={[0, 0.3, s * (d / 2 + 0.15)]} height={0.6} color="#1f2937" />)}
      <mesh position={[0, 0.3, 0]}>
        <boxGeometry args={[0.04, 0.36, d + 0.3]} />
        <meshStandardMaterial color="#e2e8f0" transparent opacity={0.65} />
      </mesh>
      <Block args={[0.07, 0.07, d + 0.3]} position={[0, 0.5, 0]} color={white} />
      {[-1, 1].map((s) => (
        <group key={s} position={[s * (w / 2 + 0.55), 0, -d / 2 - 0.4]}>
          <Pole position={[0, 1.1, 0]} height={2.2} color="#475569" />
          <mesh position={[0, 2.25, 0]}>
            <boxGeometry args={[0.35, 0.16, 0.35]} />
            <meshStandardMaterial color="#fff7d6" emissive="#ffe58a" emissiveIntensity={night ? 1.5 : 0.1} />
          </mesh>
        </group>
      ))}
      {play && (
        <>
          <Player x={-2.4} z={-0.8} side={1} color="#ef4444" />
          <Player x={-1.4} z={0.9} side={1} color="#ef4444" />
          <Player x={1.4} z={-0.9} side={-1} color="#a855f7" />
          <Player x={2.4} z={0.8} side={-1} color="#a855f7" />
          <Moving move={(g, t) => {
            const k = (t * 0.9) % 2;
            const across = k < 1 ? k : 2 - k;
            g.position.set(-1.9 + across * 3.8, 0.55 + Math.sin(across * Math.PI) * 0.7, Math.sin(t * 0.9) * 0.7);
          }}>
            <mesh castShadow>
              <sphereGeometry args={[0.11, 12, 12]} />
              <meshStandardMaterial color="#fde047" emissive="#facc15" emissiveIntensity={0.5} />
            </mesh>
          </Moving>
        </>
      )}
    </group>
  );
}

function Sign({ text, width, position, rotation }: { text: string; width: number; position: Vec; rotation?: Vec }) {
  const texture = useMemo(() => {
    const canvas = document.createElement("canvas");
    canvas.width = 1024;
    canvas.height = 160;
    const context = canvas.getContext("2d")!;
    context.fillStyle = "#4f46e5";
    context.fillRect(0, 0, 1024, 160);
    context.fillStyle = "#ffffff";
    context.font = "800 72px system-ui, sans-serif";
    context.textAlign = "center";
    context.textBaseline = "middle";
    context.fillText(text, 512, 84, 980);
    const map = new CanvasTexture(canvas);
    map.colorSpace = SRGBColorSpace;
    return map;
  }, [text]);
  useEffect(() => () => texture.dispose(), [texture]);
  return (
    <mesh position={position} rotation={rotation}>
      <planeGeometry args={[width, (width * 160) / 1024]} />
      <meshBasicMaterial map={texture} />
    </mesh>
  );
}

export function Mall({ position, night }: { position: Vec; night: boolean }) {
  const [w, h, d] = [6, 3.6, 7.6];
  const glass = night ? "#ffd98a" : "#bfe3ff";
  const pane = (key: string, args: Vec, at: Vec) => (
    <mesh key={key} position={at}>
      <boxGeometry args={args} />
      <meshStandardMaterial color={glass} roughness={0.2} emissive={night ? "#ffd98a" : "#000000"} emissiveIntensity={night ? 0.7 : 0} />
    </mesh>
  );
  return (
    <group position={position}>
      <Block args={[w, h, d]} position={[0, h / 2, 0]} color="#f1f5f9" />
      <Block args={[w + 0.3, 0.22, d + 0.3]} position={[0, h + 0.1, 0]} color="#fb7185" />
      <Block args={[w * 0.55, 0.9, d * 0.45]} position={[-0.5, h + 0.65, -0.8]} color="#a5b4fc" />
      {[1.75, 2.75].flatMap((y) => [
        ...[-2, -0.65, 0.65, 2].map((x) => pane(`f${x}${y}`, [1.05, 0.65, 0.06], [x, y, d / 2])),
        ...[-2.7, -1.35, 0, 1.35, 2.7].map((z) => pane(`s${z}${y}`, [0.06, 0.65, 1.05], [w / 2, y, z])),
      ])}
      {/* Cửa chính, mái hiên sọc và tủ kính */}
      {pane("door", [1.5, 1.1, 0.08], [0, 0.55, d / 2])}
      {[-2, 2].map((x) => pane(`shop${x}`, [1.3, 0.8, 0.07], [x, 0.65, d / 2]))}
      {[-2.7, -0.9, 0.9, 2.7].map((z) => pane(`side${z}`, [0.07, 0.8, 1.3], [w / 2, 0.65, z]))}
      {Array.from({ length: 10 }, (_, i) => (
        <Block key={i} args={[w / 10, 0.07, 0.7]} position={[-w / 2 + (i + 0.5) * (w / 10), 1.2, d / 2 + 0.3]} rotation={[0.25, 0, 0]} color={i % 2 ? "#ffffff" : "#ef4444"} />
      ))}
      <Sign text="TRUNG TÂM THƯƠNG MẠI" width={w - 0.2} position={[0, h - 0.3, d / 2 + 0.05]} />
      <Sign text="SIÊU THỊ · CINEMA" width={d - 1} position={[w / 2 + 0.05, h - 0.3, 0]} rotation={[0, Math.PI / 2, 0]} />
    </group>
  );
}

// Công viên cây xanh: thảm cỏ, lối đi, hồ có đài phun, ghế đá, luống hoa. Cây do Scenery trồng
export function Park({ position, people, night }: { position: Vec; people: boolean; night: boolean }) {
  const path = night ? "#57534e" : "#e7d8b5";
  const water = night ? "#1e4e79" : "#60c3ee";
  return (
    <group position={position}>
      <Block args={[12, 0.05, 13]} position={[0, 0.02, 0]} color={night ? "#21473a" : "#86cf7a"} />
      <Block args={[12, 0.02, 1.1]} position={[0, 0.055, 0]} color={path} />
      <Block args={[1.1, 0.02, 13]} position={[0, 0.06, 0]} color={path} />
      {/* Hồ tròn và đài phun giữa công viên */}
      <Pole position={[0, 0.14, 0]} height={0.22} r={2.1} color="#cbd5e1" />
      <Pole position={[0, 0.17, 0]} height={0.2} r={1.85} color={water} />
      <Pole position={[0, 0.5, 0]} height={0.6} r={0.14} color="#e2e8f0" />
      {Array.from({ length: 14 }, (_, i) => (
        <Moving key={i} move={(g, t) => {
          const k = (t * 0.8 + i / 14) % 1;
          const a = i * 2.4;
          g.position.set(Math.cos(a) * k * 1.1, 0.8 + Math.sin(k * Math.PI) * 0.9 - k * 0.5, Math.sin(a) * k * 1.1);
        }}>
          <mesh>
            <sphereGeometry args={[0.07, 8, 8]} />
            <meshStandardMaterial color="#e0f2fe" emissive="#bae6fd" emissiveIntensity={0.6} />
          </mesh>
        </Moving>
      ))}
      {[[-3, -3.4], [3, -3.4], [-3, 3.4], [3, 3.4]].map(([x, z], bed) => (
        <group key={bed} position={[x, 0, z]}>
          <Pole position={[0, 0.09, 0]} height={0.1} r={0.85} color="#92603a" />
          {Array.from({ length: 12 }, (_, i) => (
            <mesh key={i} position={[Math.cos(i * 2.4) * (0.15 + (i % 4) * 0.17), 0.24, Math.sin(i * 2.4) * (0.15 + (i % 4) * 0.17)]}>
              <icosahedronGeometry args={[0.14, 0]} />
              <meshStandardMaterial color={["#f472b6", "#facc15", "#fb7185", "#a78bfa"][(bed + i % 2) % 4]} flatShading />
            </mesh>
          ))}
        </group>
      ))}
      {/* Ghế đá dọc lối đi */}
      {[-4.2, 4.2].map((x) => (
        <group key={x} position={[x, 0, -0.95]}>
          <Block args={[1.4, 0.1, 0.45]} position={[0, 0.35, 0]} color="#b45309" />
          <Block args={[1.4, 0.35, 0.08]} position={[0, 0.58, -0.22]} color="#b45309" />
          {[-0.55, 0.55].map((leg) => <Block key={leg} args={[0.1, 0.32, 0.4]} position={[leg, 0.17, 0]} color="#475569" />)}
          {people && <Kid color={x < 0 ? "#0ea5e9" : "#f97316"} position={[0.25, 0.28, 0]} />}
        </group>
      ))}
      {people &&
        ["#ef4444", "#8b5cf6"].map((color, i) => (
          <Moving key={color} move={(g, t) => {
            const k = (t * 0.07 + i * 0.5) % 1;
            g.position.set(i ? 0.25 : -5.5 + Math.abs(k * 2 - 1) * 11, 0.05, i ? -6 + Math.abs(k * 2 - 1) * 12 : 0.25);
          }}>
            <group scale={1.2}>
              <Kid color={color} />
            </group>
          </Moving>
        ))}
    </group>
  );
}
