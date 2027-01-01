"use client";

// Bảng hiệu trên tường trái: logo và thông tin công ty
import { useTexture } from "@react-three/drei";
import { Suspense, useEffect, useMemo } from "react";
import { CanvasTexture, SRGBColorSpace } from "three";

type Position = [number, number, number];
export type Company = { name: string; tone: string | null; rows: [string, string][] };

const [W, H] = [3.54, 2.4]; // đúng tỉ lệ logo 744x505

function Frame() {
  return (
    <mesh castShadow>
      <boxGeometry args={[W + 0.16, H + 0.16, 0.08]} />
      <meshStandardMaterial color="#22d3ee" emissive="#22d3ee" emissiveIntensity={0.5} />
    </mesh>
  );
}

function Logo() {
  const logo = useTexture("/logo-full.webp", (texture) => {
    texture.colorSpace = SRGBColorSpace;
    texture.anisotropy = 8;
  });
  return (
    <mesh position={[0, 0, 0.05]}>
      <planeGeometry args={[W, H]} />
      <meshBasicMaterial map={logo} />
    </mesh>
  );
}

export function LogoSign({ position }: { position: Position }) {
  return (
    <group position={position} rotation={[0, Math.PI / 2, 0]}>
      <Frame />
      <Suspense fallback={null}>
        <Logo />
      </Suspense>
    </group>
  );
}

export function InfoBoard({ position, company, onClick }: { position: Position; company: Company; onClick: () => void }) {
  const key = JSON.stringify(company); // chỉ vẽ lại khi nội dung đổi
  const texture = useMemo(() => {
    const { name, rows }: Company = JSON.parse(key);
    const canvas = document.createElement("canvas");
    canvas.width = 744;
    canvas.height = 505;
    const context = canvas.getContext("2d")!;
    context.fillStyle = "#0f172a";
    context.fillRect(0, 0, 744, 505);
    context.textBaseline = "middle";
    context.fillStyle = "#22d3ee";
    context.font = "800 56px system-ui, sans-serif";
    context.fillText(name, 40, 60, 664);
    context.fillRect(40, 110, 664, 4);
    rows.forEach(([label, value], i) => {
      const y = 162 + i * (330 / Math.max(rows.length, 5));
      context.font = "500 34px system-ui, sans-serif";
      context.fillStyle = "#94a3b8";
      context.fillText(label, 40, y, 270);
      context.font = "700 34px system-ui, sans-serif";
      context.fillStyle = "#ffffff";
      context.fillText(value, 330, y, 374);
    });
    const map = new CanvasTexture(canvas);
    map.colorSpace = SRGBColorSpace;
    map.anisotropy = 8;
    return map;
  }, [key]);
  useEffect(() => () => texture.dispose(), [texture]);

  return (
    <group
      position={position}
      rotation={[0, Math.PI / 2, 0]}
      onClick={(e) => { e.stopPropagation(); onClick(); }}
      onPointerOver={() => { document.body.style.cursor = "pointer"; }}
      onPointerOut={() => { document.body.style.cursor = ""; }}
    >
      <Frame />
      <mesh position={[0, 0, 0.05]}>
        <planeGeometry args={[W, H]} />
        <meshBasicMaterial map={texture} />
      </mesh>
    </group>
  );
}

// Biển tên công ty dựng trước văn phòng, quay ra đường
export function NameBoard({ position, name }: { position: Position; name: string }) {
  const [w, h] = [6, 1.2];
  const texture = useMemo(() => {
    const canvas = document.createElement("canvas");
    canvas.width = 1200;
    canvas.height = 240;
    const context = canvas.getContext("2d")!;
    context.fillStyle = "#0f172a";
    context.fillRect(0, 0, 1200, 240);
    context.fillStyle = "#ffffff";
    context.font = "800 120px system-ui, sans-serif";
    context.textAlign = "center";
    context.textBaseline = "middle";
    context.fillText(name.toUpperCase(), 600, 126, 1120);
    const map = new CanvasTexture(canvas);
    map.colorSpace = SRGBColorSpace;
    map.anisotropy = 8;
    return map;
  }, [name]);
  useEffect(() => () => texture.dispose(), [texture]);

  return (
    <group position={position}>
      {[-w * 0.35, w * 0.35].map((x) => (
        <mesh key={x} position={[x, 0.25, 0]} castShadow>
          <boxGeometry args={[0.18, 0.5, 0.18]} />
          <meshStandardMaterial color="#64748b" />
        </mesh>
      ))}
      <mesh position={[0, 0.45 + h / 2, 0]} castShadow>
        <boxGeometry args={[w + 0.16, h + 0.16, 0.14]} />
        <meshStandardMaterial color="#22d3ee" emissive="#22d3ee" emissiveIntensity={0.5} />
      </mesh>
      <mesh position={[0, 0.45 + h / 2, 0.08]}>
        <planeGeometry args={[w, h]} />
        <meshBasicMaterial map={texture} />
      </mesh>
    </group>
  );
}
