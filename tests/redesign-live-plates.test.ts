import assert from "node:assert/strict";
import test from "node:test";
import { platePolyline, plateOf, sharedExtent } from "../src/lib/redesign/live/shots/plates.ts";

const pts = (rows: Array<[number, number, number, boolean?]>) => rows.map(([frame, x, y, refined]) => ({ frame, x, y, refined: refined ?? false }));

test("plate is relative to the detection at the contact and skips refined points", () => {
  const p = plateOf(20, pts([[15, 90, 100], [18, 95, 90], [20, 100, 80], [22, 110, 90, true], [24, 120, 100]]))!;
  assert.equal(p.before.length, 3);
  assert.deepEqual(p.before[2], { frame: 20, dx: 0, dy: 0 });
  assert.equal(p.after.length, 1);
  assert.deepEqual(p.after[0], { frame: 24, dx: 20, dy: 20 });
  assert.equal(p.extent, 20);
});

test("no detection near the contact: no plate, nothing filled in", () => {
  assert.equal(plateOf(50, pts([[10, 1, 1], [90, 2, 2]])), null);
  assert.equal(plateOf(50, pts([[50, 1, 1, true]])), null);
});

test("shared extent uses the 95th percentile and ignores missing plates", () => {
  const mk = (extent: number) => ({ before: [], after: [], extent });
  assert.equal(sharedExtent([null, null]), null);
  assert.equal(sharedExtent([mk(10), mk(20), null]), 20);
  const many = Array.from({ length: 40 }, (_, i) => mk(i === 39 ? 1000 : 10 + i));
  assert.ok((sharedExtent(many) as number) < 1000);
});

test("polyline centres the contact and clips to the box", () => {
  assert.equal(platePolyline([{ frame: 1, dx: 0, dy: 0 }], 10, 100), "50.0,50.0");
  assert.equal(platePolyline([{ frame: 1, dx: 1000, dy: -1000 }], 10, 100), "100.0,0.0");
  assert.equal(platePolyline([], 0, 100), "");
});
