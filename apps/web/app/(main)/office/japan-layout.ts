// Vị trí đường nhánh, nhà và hoa anh đào của khu phố Nhật (không phụ thuộc thư viện 3D để test được)

export type Rect = [x1: number, x2: number, z1: number, z2: number];
export type House = { x: number; z: number; turn: number; seed: number };

export const MAIN_ROAD = 2.8;
export const STREET = 1.2;
export const LANE_AT = 2.2; // từ tâm nhà tới tim ngõ trước cửa
// Nửa khoảng nhà chiếm (gồm mái đua): ngang mặt tiền và theo chiều sâu
export const HALF_W = 1.7;
export const HALF_D = 1.35;

export const noise = (i: number) => {
  const x = Math.sin(i * 91.7) * 24634.6345;
  return x - Math.floor(x);
};

export const overlaps = (a: Rect, b: Rect) => a[0] < b[1] && a[1] > b[0] && a[2] < b[3] && a[3] > b[2];

export const footprint = ({ x, z, turn }: Pick<House, "x" | "z" | "turn">): Rect => {
  const [w, d] = turn ? [HALF_D, HALF_W] : [HALF_W, HALF_D];
  return [x - w, x + w, z - d, z + d];
};

// Đoạn đường thẳng theo trục x hoặc z
const alongX = (x1: number, x2: number, z: number, width = STREET): Rect => [x1, x2, z - width / 2, z + width / 2];
const alongZ = (z1: number, z2: number, x: number, width = STREET): Rect => [x - width / 2, x + width / 2, z1, z2];

export function layoutJapan(hd: number, roadX: number, roadZ: number) {
  // Hai đường lớn (chạy dài hết cảnh)
  const roads = [alongX(-42, 42, roadZ, MAIN_ROAD), alongZ(-42, 42, roadX, MAIN_ROAD)];

  // Chùa luôn nằm sau khu phố, văn phòng càng sâu thì chùa càng lùi
  const pagodaZ = Math.min(-25, -hd - 18.5);
  const pagoda: Rect = [-4.8, 3.8, pagodaZ - 3.8, pagodaZ + 3.8];

  const front = [14.6, 19.2].map((gap) => roadZ + gap);
  const right = [14.8, 19.4].map((gap) => roadX + gap);
  const back = [6.6, 11.2].map((gap) => -hd - gap);
  const streets: Rect[] = [
    // Khu trước: hai ngõ nối vào đường bên, một đường từ đường trước đi vào
    ...front.map((z) => alongX(-24.5, roadX + 11, z + LANE_AT)),
    alongZ(roadZ, front[1] + LANE_AT, -13),
    // Khu bên phải: hai ngõ nối ra đường trước
    ...right.map((x) => alongZ(-22, roadZ, x + LANE_AT)),
    alongX(right[0] + LANE_AT, right[1] + LANE_AT, -22),
    alongZ(roadZ, roadZ + 11, right[0] + LANE_AT),
    alongZ(roadZ, roadZ + 11, right[1] + LANE_AT),
    // Khu sau: hai ngõ nối vào đường bên, nối với nhau ở đầu kia
    ...back.map((z) => alongX(-24.5, roadX, z + LANE_AT)),
    alongZ(back[1] + LANE_AT, back[0] + LANE_AT, -24.5),
  ];

  const houses: House[] = [];
  const blossoms: [number, number][] = [];
  const blocked: Rect[] = [pagoda, ...roads, ...streets];
  let seed = 0;
  function row(from: number, to: number, at: (v: number) => [number, number], turn: number) {
    for (let v = from; v <= to; v += 3.75) {
      seed++;
      const [x, z] = at(v + (noise(seed) - 0.5) * 0.3);
      const land = footprint({ x, z, turn });
      if (blocked.some((area) => overlaps(land, area))) continue;
      // Thỉnh thoảng bỏ một lô để trồng hoa anh đào
      if (seed % 6 === 0) blossoms.push([x, z]);
      else houses.push({ x, z, turn, seed });
    }
  }
  front.forEach((z, i) => row(-22 + i * 1.7, roadX + 9, (x) => [x, z], 0));
  right.forEach((x, i) => row(-19 + i * 1.7, roadZ + 11, (z) => [x, z], Math.PI / 2));
  back.forEach((z, i) => row(-22 + i * 1.7, roadX - 2, (x) => [x, z], 0));

  // Chỗ không được trồng rừng
  const clear: Rect[] = [
    [-26, roadX + 11, roadZ + 12, roadZ + 23],
    [roadX + 12.5, roadX + 24, -24, roadZ + 13],
    [-26, roadX - 1, -hd - 13.5, -hd - 3],
    [pagoda[0] - 1.2, pagoda[1] + 1.7, pagoda[2] - 1.7, pagoda[3] + 1.5],
  ];
  return { roads, streets, houses, blossoms, clear, pagoda, pagodaZ };
}
