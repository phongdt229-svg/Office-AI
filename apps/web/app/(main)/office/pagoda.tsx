"use client";

// Ngôi chùa: tháp bảy tầng, chính điện, cổng tam quan, lư hương
import { Block, Kid, Moving, Pole } from "./playground";

type Vec = [number, number, number];

// Mái ngói xoè, các góc có đầu đao cong lên
function Roof({ y, r, h, sides, color }: { y: number; r: number; h: number; sides: number; color: string }) {
  const turn = Math.PI / sides;
  return (
    <group position={[0, y, 0]}>
      <mesh position={[0, h / 2, 0]} rotation={[0, turn, 0]} castShadow>
        <cylinderGeometry args={[r * 0.35, r, h, sides]} />
        <meshStandardMaterial color={color} flatShading roughness={0.8} />
      </mesh>
      {Array.from({ length: sides }, (_, i) => {
        const a = (i * 2 * Math.PI) / sides + turn;
        return (
          <mesh key={i} position={[Math.sin(a) * r, 0.1, Math.cos(a) * r]} rotation={[Math.cos(a) * 0.7, 0, -Math.sin(a) * 0.7]}>
            <coneGeometry args={[0.07, 0.32, 6]} />
            <meshStandardMaterial color="#facc15" />
          </mesh>
        );
      })}
    </group>
  );
}

function Tower({ night }: { night: boolean }) {
  const tiers = 7;
  const step = 0.86;
  return (
    <group>
      <Pole position={[0, 0.2, 0]} height={0.4} r={1.65} color="#a8a29e" />
      {Array.from({ length: tiers }, (_, i) => {
        const r = 1.05 - i * 0.1;
        const y = 0.4 + i * step;
        return (
          <group key={i}>
            <mesh position={[0, y + 0.3, 0]} rotation={[0, Math.PI / 8, 0]} castShadow>
              <cylinderGeometry args={[r * 0.94, r, 0.6, 8]} />
              <meshStandardMaterial color="#c2553d" roughness={0.9} />
            </mesh>
            {[0, Math.PI / 2].map((a) => (
              <mesh key={a} position={[Math.sin(a) * r * 0.93, y + 0.3, Math.cos(a) * r * 0.93]} rotation={[0, a, 0]}>
                <boxGeometry args={[r * 0.4, 0.34, 0.06]} />
                <meshStandardMaterial color="#fde68a" emissive="#fbbf24" emissiveIntensity={night ? 1 : 0.05} />
              </mesh>
            ))}
            <Roof y={y + 0.58} r={r + 0.42} h={0.3} sides={8} color="#7f1d1d" />
          </group>
        );
      })}
      {/* Chóp tháp */}
      <Pole position={[0, 0.4 + tiers * step + 0.4, 0]} height={0.85} r={0.05} color="#facc15" />
      {[0.1, 0.32, 0.52].map((y, i) => (
        <mesh key={y} position={[0, 0.4 + tiers * step + y, 0]}>
          <sphereGeometry args={[0.2 - i * 0.045, 12, 12]} />
          <meshStandardMaterial color="#fbbf24" emissive="#f59e0b" emissiveIntensity={night ? 0.8 : 0.2} />
        </mesh>
      ))}
    </group>
  );
}

// Hai tầng mái chữ nhật: dùng mái 4 cạnh rồi kéo dài theo chiều ngang
function Hall({ night }: { night: boolean }) {
  return (
    <group>
      <Block args={[3.4, 0.3, 2.4]} position={[0, 0.15, 0]} color="#a8a29e" />
      <Block args={[2.7, 1.1, 1.7]} position={[0, 0.85, 0]} color="#fcd9a8" />
      {[-1.2, -0.4, 0.4, 1.2].map((x) => <Pole key={x} position={[x, 0.85, 1.02]} height={1.1} r={0.09} color="#b91c1c" />)}
      <mesh position={[0, 0.72, 0.87]}>
        <boxGeometry args={[0.6, 0.82, 0.04]} />
        <meshStandardMaterial color="#78350f" emissive="#fbbf24" emissiveIntensity={night ? 0.7 : 0} />
      </mesh>
      <group scale={[1.45, 1, 1]}>
        <Roof y={1.4} r={1.75} h={0.55} sides={4} color="#9a3412" />
      </group>
      <Block args={[1.7, 0.45, 1]} position={[0, 2.1, 0]} color="#fcd9a8" />
      <group scale={[1.45, 1, 1]}>
        <Roof y={2.3} r={1.15} h={0.6} sides={4} color="#9a3412" />
      </group>
      <Block args={[0.9, 0.1, 0.1]} position={[0, 2.95, 0]} color="#facc15" />
    </group>
  );
}

function Gate() {
  return (
    <group>
      {[-1.1, -0.45, 0.45, 1.1].map((x) => <Pole key={x} position={[x, 0.55, 0]} height={1.1} r={0.1} color="#b91c1c" />)}
      {[-0.78, 0.78].map((x) => (
        <group key={x} position={[x, 0, 0]} scale={[1.3, 1, 0.7]}>
          <Roof y={0.95} r={0.5} h={0.25} sides={4} color="#7f1d1d" />
        </group>
      ))}
      <Block args={[1.2, 0.3, 0.16]} position={[0, 1.2, 0]} color="#fde68a" />
      <group scale={[1.5, 1, 0.7]}>
        <Roof y={1.35} r={0.65} h={0.32} sides={4} color="#7f1d1d" />
      </group>
    </group>
  );
}

export function Pagoda({ position, night }: { position: Vec; night: boolean }) {
  return (
    <group position={position}>
      <Block args={[8.5, 0.06, 7.5]} position={[0, 0.03, 0]} color={night ? "#57534e" : "#e7d3ad"} />
      <group position={[-1.9, 0, 0.9]}>
        <Tower night={night} />
      </group>
      <group position={[1.7, 0, -1.5]}>
        <Hall night={night} />
      </group>
      <group position={[1.2, 0, 3.1]}>
        <Gate />
      </group>
      {/* Lư hương và khói */}
      <group position={[1.6, 0, 0.9]}>
        <Pole position={[0, 0.3, 0]} height={0.45} r={0.32} color="#92702a" />
        {[0, 1, 2].map((i) => (
          <Moving key={i} move={(g, t) => {
            const k = (t * 0.25 + i / 3) % 1;
            g.position.set(Math.sin(k * 6 + i) * 0.15, 0.6 + k * 1.2, 0);
            g.scale.setScalar(0.5 + k);
          }}>
            <mesh>
              <sphereGeometry args={[0.1, 8, 8]} />
              <meshStandardMaterial color="#f1f5f9" transparent opacity={0.45} depthWrite={false} />
            </mesh>
          </Moving>
        ))}
      </group>
      <Kid color="#f59e0b" position={[0.4, 0.06, 1.6]} />
      <Kid color="#f59e0b" position={[2.9, 0.06, 0.6]} />
    </group>
  );
}
