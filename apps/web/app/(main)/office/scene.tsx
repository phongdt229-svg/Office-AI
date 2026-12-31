"use client";

import { OrbitControls } from "@react-three/drei";
import { Canvas, useFrame } from "@react-three/fiber";
import { useEffect, useMemo, useRef } from "react";
import { CanvasTexture, type Group, type Mesh, SRGBColorSpace } from "three";
import type { OfficeAgent } from "./page";
import type { Handoff } from "./use-office";

const BUBBLE: Record<string, string> = { waiting_approval: "🟡 Chờ duyệt", error: "⚠️ Lỗi", budget_paused: "⛔ Hết ngân sách" };

// Nhãn vẽ trên canvas rồi dán vào sprite, luôn quay về camera
function Label({ text }: { text: string }) {
  const { texture, ratio } = useMemo(() => {
    const canvas = document.createElement("canvas");
    const context = canvas.getContext("2d")!;
    const font = "600 44px system-ui, sans-serif";
    context.font = font;
    canvas.width = Math.ceil(context.measureText(text).width) + 48;
    canvas.height = 76;
    context.fillStyle = "#ffffff";
    context.beginPath();
    context.roundRect(0, 0, canvas.width, canvas.height, 38);
    context.fill();
    context.font = font;
    context.fillStyle = "#0f172a";
    context.textBaseline = "middle";
    context.fillText(text, 24, 40);
    const texture = new CanvasTexture(canvas);
    texture.colorSpace = SRGBColorSpace;
    return { texture, ratio: canvas.width / canvas.height };
  }, [text]);
  useEffect(() => () => texture.dispose(), [texture]);
  return (
    <sprite position={[0, 1.95, 0]} scale={[0.34 * ratio, 0.34, 1]}>
      <spriteMaterial map={texture} depthTest={false} />
    </sprite>
  );
}

// Nhân vật dựng từ khối cơ bản; thay bằng model .glb khi có
type Position = [number, number, number];

function Worker({ agent, position, onSelect }: { agent: OfficeAgent; position: [number, number, number]; onSelect: () => void }) {
  const body = useRef<Group>(null);
  const arm = useRef<Group>(null);
  const alarm = agent.status === "error" || agent.status === "budget_paused";
  const standing = agent.status === "waiting_approval";

  useFrame(({ clock }) => {
    const t = clock.elapsedTime;
    if (!body.current || !arm.current) return;
    body.current.position.y = (standing ? 0.35 : 0) + Math.sin(t * (agent.status === "working" ? 9 : 1.5)) * (agent.status === "working" ? 0.03 : 0.015);
    arm.current.rotation.z = standing ? 2.4 + Math.sin(t * 6) * 0.4 : alarm ? 2.8 : agent.status === "working" ? 1.3 + Math.sin(t * 14) * 0.15 : 0.3;
  });

  const bubble = agent.status === "working" ? agent.current_action : BUBBLE[agent.status];
  return (
    <group position={position} onClick={(e) => { e.stopPropagation(); onSelect(); }}>
      <mesh position={[0, 0.55, 0.55]}>
        <boxGeometry args={[1.3, 0.08, 0.7]} />
        <meshStandardMaterial color="#a16207" />
      </mesh>
      <mesh position={[0, 0.9, 0.7]}>
        <boxGeometry args={[0.6, 0.4, 0.05]} />
        <meshStandardMaterial color="#111827" emissive={agent.status === "working" ? "#38bdf8" : alarm ? "#dc2626" : "#000000"} emissiveIntensity={0.8} />
      </mesh>
      <group ref={body}>
        <mesh position={[0, 0.6, 0]}>
          <capsuleGeometry args={[0.22, 0.4, 4, 12]} />
          <meshStandardMaterial color={agent.color} />
        </mesh>
        <mesh position={[0, 1.2, 0]}>
          <sphereGeometry args={[0.22, 20, 20]} />
          <meshStandardMaterial color="#fcd9b6" />
        </mesh>
        <group ref={arm} position={[0.27, 0.85, 0]}>
          <mesh position={[0, -0.22, 0]}>
            <capsuleGeometry args={[0.07, 0.35, 4, 8]} />
            <meshStandardMaterial color={agent.color} />
          </mesh>
        </group>
      </group>
      <Label text={bubble ? `${agent.name} · ${bubble}` : agent.name} />
    </group>
  );
}

// Gói dữ liệu bay theo hình vòng cung từ bàn người giao sang bàn người nhận
function Packet({ from, to }: { from: Position; to: Position }) {
  const ball = useRef<Mesh>(null);
  const started = useRef<number | null>(null);
  useFrame(({ clock }) => {
    started.current ??= clock.elapsedTime;
    const t = Math.min((clock.elapsedTime - started.current) / 1.5, 1);
    ball.current?.position.set(from[0] + (to[0] - from[0]) * t, 1.4 + Math.sin(Math.PI * t) * 1.2, from[2] + (to[2] - from[2]) * t);
    if (ball.current) ball.current.visible = t < 1;
  });
  return (
    <mesh ref={ball} position={from}>
      <sphereGeometry args={[0.14, 16, 16]} />
      <meshStandardMaterial color="#38bdf8" emissive="#38bdf8" emissiveIntensity={2} />
    </mesh>
  );
}

export default function Scene({ agents, handoffs, onSelect }: { agents: OfficeAgent[]; handoffs: Handoff[]; onSelect: (a: OfficeAgent) => void }) {
  const desk = (i: number): Position => [(i % 3 - (Math.min(agents.length, 3) - 1) / 2) * 2.2, 0, Math.floor(i / 3) * 2 - 1];
  const deskOf = (id: string) => {
    const i = agents.findIndex((a) => a.id === id);
    return i < 0 ? null : desk(i);
  };
  return (
    <div className="h-[65dvh] lg:h-[calc(100dvh-10rem)] overflow-hidden rounded-2xl bg-slate-200">
      <Canvas camera={{ position: [0, 5, 7], fov: 45 }} dpr={[1, 1.5]}>
        <ambientLight intensity={1.2} />
        <directionalLight position={[3, 6, 4]} intensity={1.2} />
        <mesh rotation={[-Math.PI / 2, 0, 0]}>
          <planeGeometry args={[14, 14]} />
          <meshStandardMaterial color="#e2e8f0" />
        </mesh>
        {agents.map((agent, i) => (
          <Worker key={agent.id} agent={agent} onSelect={() => onSelect(agent)} position={desk(i)} />
        ))}
        {handoffs.map((h) => {
          const from = deskOf(h.from);
          const to = deskOf(h.to);
          return from && to ? <Packet key={h.id} from={from} to={to} /> : null;
        })}
        <OrbitControls enablePan={false} minDistance={4} maxDistance={14} maxPolarAngle={Math.PI / 2.2} />
      </Canvas>
    </div>
  );
}
