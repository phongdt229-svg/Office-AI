import assert from "node:assert/strict";
import { test } from "node:test";

import { footprint, LANE_AT, layoutJapan, overlaps } from "../app/(main)/office/japan-layout.ts";

// Nhiều cỡ văn phòng: ít và nhiều phòng ban
const SIZES = [[14, 10], [22, 16], [30, 24], [38, 30]];

test("không nhà nào đè lên đường, ngõ hay nhà khác", () => {
  for (const [width, depth] of SIZES) {
    const { roads, streets, houses, pagoda } = layoutJapan(depth / 2, width / 2 + 3.4, depth / 2 + 3.4);
    assert.ok(houses.length > 40, `ít nhà quá: ${houses.length}`);
    assert.ok(![...roads, ...streets].some((road) => overlaps(pagoda, road)), "đường đâm vào sân chùa");
    houses.forEach((house, i) => {
      const land = footprint(house);
      assert.ok(![...roads, ...streets].some((road) => overlaps(land, road)), `nhà đè đường: ${house.x}, ${house.z}`);
      assert.ok(!houses.slice(i + 1).some((other) => overlaps(land, footprint(other))), `hai nhà chồng nhau: ${house.x}, ${house.z}`);
    });
  }
});

test("trước cửa nhà nào cũng có ngõ", () => {
  const { streets, houses } = layoutJapan(8, 14, 11);
  for (const { x, z, turn } of houses) {
    const [px, pz] = turn ? [x + LANE_AT, z] : [x, z + LANE_AT];
    assert.ok(streets.some(([x1, x2, z1, z2]) => px >= x1 && px <= x2 && pz >= z1 && pz <= z2), `không có ngõ: ${x}, ${z}`);
  }
});
