import assert from "node:assert/strict";
import { test } from "node:test";

import { eventOn } from "../app/(main)/office/world.ts";

test("chọn đúng sự kiện theo dương lịch và âm lịch", () => {
  const cases = [
    ["2027-01-01", "newyear"],
    ["2027-02-06", "tet"],
    ["2027-02-14", "valentine"],
    ["2027-02-20", "nguyentieu"],
    ["2027-03-08", "women"],
    ["2027-04-16", "hungvuong"],
    ["2027-04-30", "liberation"],
    ["2027-06-01", "children"],
    ["2027-06-09", "doanngo"],
    ["2027-08-16", "vulan"],
    ["2027-09-02", "independence"],
    ["2027-09-15", "midautumn"],
    ["2027-10-20", "vnwomen"],
    ["2027-10-31", "halloween"],
    ["2027-11-11", "sale"],
    ["2027-11-20", "teachers"],
    ["2027-12-25", "christmas"],
    ["2027-07-07", null],
  ] as const;
  for (const [day, event] of cases) assert.equal(eventOn(new Date(`${day}T12:00:00`)), event, day);
});
