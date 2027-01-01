"use client";

// Khu phố kiểu Nhật: nhà mái ngói, hoa anh đào, đèn đá và cổng torii
import { useLayoutEffect, useMemo, useRef } from "react";
import { BufferGeometry, Color, Float32BufferAttribute, type InstancedMesh, Object3D } from "three";
import { type House, LANE_AT, noise, type Rect } from "./japan-layout";

type Vec = [number, number, number];
type Item = { p: Vec; s: Vec; r: number; color: string };
const pick = <T,>(list: T[], i: number) => list[Math.floor(noise(i) * list.length)];

// Mái bốn phía: đáy 1x1, nóc dài một nửa, cao 1
function hipRoof() {
  const a = [-0.5, 0, 0.5], b = [0.5, 0, 0.5], c = [0.5, 0, -0.5], d = [-0.5, 0, -0.5];
  const e = [-0.25, 1, 0], f = [0.25, 1, 0];
  const faces = [a, b, f, a, f, e, c, d, e, c, e, f, b, c, f, d, a, e];
  const geometry = new BufferGeometry();
  geometry.setAttribute("position", new Float32BufferAttribute(faces.flat(), 3));
  geometry.computeVertexNormals();
  return geometry;
}

// Mỗi loại chi tiết vẽ một lần cho cả khu phố, để nhiều nhà mà máy không giật
function Many({ items, shape, glow }: { items: Item[]; shape: "box" | "roof" | "ball" | "post"; glow?: string }) {
  const mesh = useRef<InstancedMesh>(null);
  const roof = useMemo(() => (shape === "roof" ? hipRoof() : undefined), [shape]);
  useLayoutEffect(() => {
    const target = mesh.current;
    if (!target) return;
    const dummy = new Object3D();
    const color = new Color();
    items.forEach((item, i) => {
      dummy.position.set(...item.p);
      dummy.scale.set(...item.s);
      dummy.rotation.set(0, item.r, 0);
      dummy.updateMatrix();
      target.setMatrixAt(i, dummy.matrix);
      target.setColorAt(i, color.set(item.color));
    });
    target.instanceMatrix.needsUpdate = true;
    if (target.instanceColor) target.instanceColor.needsUpdate = true;
  }, [items]);

  return (
    <instancedMesh key={items.length} ref={mesh} args={[roof, undefined, items.length]} castShadow receiveShadow frustumCulled={false}>
      {shape === "box" && <boxGeometry />}
      {shape === "ball" && <icosahedronGeometry args={[0.5, 1]} />}
      {shape === "post" && <cylinderGeometry args={[0.5, 0.5, 1, 8]} />}
      <meshStandardMaterial roughness={0.85} flatShading emissive={glow ?? "#000000"} emissiveIntensity={glow ? 0.8 : 0} />
    </instancedMesh>
  );
}

function build(houses: House[], blossoms: [number, number][], ground: number, night: boolean) {
  const box: Item[] = [], roof: Item[] = [], lit: Item[] = [], red: Item[] = [];
  const posts: Item[] = [], petals: Item[] = [];

  for (const { x, z, turn, seed } of houses) {
    const two = noise(seed + 40) > 0.45;
    const w = 2.2 + noise(seed + 10) * 0.5;
    const d = 1.7 + noise(seed + 20) * 0.3;
    const h = 0.95;
    const wall = pick(["#f7f1e1", "#fdfaf3", "#e9d8b4", "#d9b98c"], seed + 30);
    const tile = pick(["#334155", "#3f4a5a", "#1f3a4d", "#5b3a34"], seed + 50);
    const wood = "#5b3a24";
    const cos = Math.cos(turn), sin = Math.sin(turn);
    // Toạ độ trong nhà: x ngang mặt tiền, z hướng ra cửa
    const add = (list: Item[], p: Vec, s: Vec, color: string) =>
      list.push({ p: [x + p[0] * cos + p[2] * sin, ground + p[1], z - p[0] * sin + p[2] * cos], s, r: turn, color });

    add(box, [0, 0.07, 0.12], [w + 0.35, 0.14, d + 0.55], "#a8a29e"); // nền đá, hiên
    add(box, [0, 0.14 + h / 2, 0], [w, h, d], wall);
    for (const sx of [-1, -0.34, 0.34, 1]) add(box, [(sx * w) / 2, 0.14 + h / 2, d / 2 + 0.01], [0.07, h, 0.05], wood);
    for (const sz of [-1, 1]) add(box, [w / 2 + 0.01, 0.14 + h / 2, (sz * d) / 2], [0.05, h, 0.07], wood);

    let top = 0.14 + h;
    if (two) {
      add(roof, [0, top - 0.02, 0], [w + 0.55, 0.3, d + 0.7], tile); // mái hiên giữa hai tầng
      add(box, [0, top + 0.5, 0], [w * 0.74, 0.62, d * 0.72], wall);
      for (const sx of [-0.2, 0.2]) add(lit, [sx * w, top + 0.5, d * 0.36 + 0.01], [0.42, 0.34, 0.04], "#fff3c4");
      add(box, [0, top + 0.5, d * 0.36 + 0.03], [w * 0.66, 0.04, 0.03], wood);
      top += 0.81;
    }
    const rw = (two ? w * 0.74 : w) + 0.6;
    const rd = (two ? d * 0.72 : d) + 0.7;
    add(box, [0, top + 0.03, 0], [rw, 0.06, rd], "#2b2f3a"); // diềm mái
    add(roof, [0, top + 0.06, 0], [rw, 0.68, rd], tile);
    add(box, [0, top + 0.76, 0], [rw * 0.54, 0.09, 0.13], "#1f2430"); // bờ nóc
    for (const sx of [-1, 1]) add(box, [sx * rw * 0.27, top + 0.83, 0], [0.1, 0.18, 0.16], "#1f2430");

    // Cửa lùa giấy, rèm noren, cửa sổ hông và đèn lồng
    for (const sx of [-0.67, 0]) add(lit, [(sx * w) / 2, 0.56, d / 2 + 0.02], [w * 0.28, 0.66, 0.04], "#fdf0d0");
    for (const y of [0.42, 0.66]) add(box, [-w * 0.17, y, d / 2 + 0.05], [w * 0.64, 0.025, 0.02], wood);
    const noren = pick(["#1e3a8a", "#b91c1c", "#14532d"], seed + 60);
    for (const sx of [-0.17, 0, 0.17]) add(box, [w * 0.33 + sx, 0.78, d / 2 + 0.07], [0.15, 0.36, 0.03], noren);
    add(box, [w * 0.33, 0.42, d / 2 + 0.01], [0.48, 0.56, 0.03], "#3f2a1c");
    add(lit, [w / 2 + 0.02, 0.66, 0], [0.04, 0.38, d * 0.42], "#fdf0d0");
    add(box, [w / 2 + 0.05, 0.66, 0], [0.02, 0.38, 0.03], wood);
    add(red, [w * 0.33 + 0.38, 0.68, d / 2 + 0.16], [0.2, 0.28, 0.2], "#ef4444");

    // Lối đá từ cửa ra ngõ
    for (let v = d / 2 + 0.4; v < LANE_AT - 0.5; v += 0.28) add(box, [-w * 0.17, 0.02, v], [0.5, 0.04, 0.22], "#d6d3d1");

    if (seed % 4 === 0) {
      // Đèn đá trước nhà
      add(posts, [-w / 2 - 0.32, 0.22, d / 2 + 0.45], [0.14, 0.44, 0.14], "#a8a29e");
      add(lit, [-w / 2 - 0.32, 0.52, d / 2 + 0.45], [0.22, 0.18, 0.22], "#ffe8a8");
      add(roof, [-w / 2 - 0.32, 0.6, d / 2 + 0.45], [0.42, 0.18, 0.42], "#78716c");
    }
  }

  const pink = night ? ["#a8577f", "#93466c", "#b86a90"] : ["#f9a8d4", "#fbcfe8", "#f472b6"];
  blossoms.forEach(([x, z], n) => {
    posts.push({ p: [x, ground + 0.5, z], s: [0.22, 1, 0.22], r: 0, color: "#6b4430" });
    [[0, 1.35, 0, 1.5], [0.55, 1.15, 0.2, 1], [-0.55, 1.2, -0.15, 1.1], [0.1, 1.85, -0.1, 0.9]].forEach(([dx, y, dz, size], i) =>
      petals.push({ p: [x + dx, ground + y, z + dz], s: [size, size * 0.85, size], r: 0, color: pink[(n + i) % 3] }),
    );
  });

  return { box, roof, lit, red, posts, petals };
}

function Torii({ position, turn }: { position: Vec; turn: number }) {
  return (
    <group position={position} rotation={[0, turn, 0]}>
      {[-0.9, 0.9].map((x) => (
        <mesh key={x} position={[x, 0.95, 0]} castShadow>
          <cylinderGeometry args={[0.09, 0.11, 1.9, 10]} />
          <meshStandardMaterial color="#dc2626" />
        </mesh>
      ))}
      {[[1.98, 2.6, 0.17, "#1f2430"], [1.85, 2.4, 0.13, "#dc2626"], [1.45, 2.1, 0.12, "#dc2626"]].map(([y, w, h, color]) => (
        <mesh key={y} position={[0, y as number, 0]} castShadow>
          <boxGeometry args={[w as number, h as number, 0.2]} />
          <meshStandardMaterial color={color as string} />
        </mesh>
      ))}
    </group>
  );
}

export function Japan({ houses, blossoms, streets, ground, night, roadX, roadZ }: { houses: House[]; blossoms: [number, number][]; streets: Rect[]; ground: number; night: boolean; roadX: number; roadZ: number }) {
  const parts = useMemo(() => build(houses, blossoms, ground, night), [houses, blossoms, ground, night]);
  return (
    <>
      <Many items={parts.box} shape="box" />
      <Many items={parts.roof} shape="roof" />
      <Many items={parts.lit} shape="box" glow={night ? "#c98a2e" : undefined} />
      <Many items={parts.red} shape="ball" glow={night ? "#dc2626" : undefined} />
      <Many items={parts.posts} shape="post" />
      <Many items={parts.petals} shape="ball" />
      {streets.map(([x1, x2, z1, z2], i) => (
        // Cao thấp so le một chút để chỗ giao nhau không bị nhấp nháy
        <mesh key={i} position={[(x1 + x2) / 2, ground - 0.012 + i * 0.0004, (z1 + z2) / 2]} rotation={[-Math.PI / 2, 0, 0]} receiveShadow>
          <planeGeometry args={[x2 - x1, z2 - z1]} />
          <meshStandardMaterial color={night ? "#4b5066" : "#cfc6b4"} roughness={0.95} />
        </mesh>
      ))}
      {/* Cổng vào khu phố ở hai đầu */}
      <Torii position={[-23.5, ground, roadZ + 14.6 + LANE_AT]} turn={Math.PI / 2} />
      <Torii position={[roadX + 14.8 + LANE_AT, ground, -21]} turn={0} />
    </>
  );
}
