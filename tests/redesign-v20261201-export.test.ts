import assert from "node:assert/strict";
import test from "node:test";
import { COPY } from "../src/components/redesign/v-2026-12-01/copy.ts";
import { SCREENS } from "../src/components/redesign/v-2026-12-01/store.ts";
import { NAV_KEY } from "../src/components/redesign/v-2026-12-01/nav.ts";
import { buildExportFiles, csvCell, formatBytes, rawJson, shotsCsv, toCsv } from "../src/components/redesign/v-2026-12-01/export-logic.ts";
import { MOCK_MATCH } from "../src/lib/redesign/mock/match.ts";

test("csv quoting follows RFC 4180", () => {
  assert.equal(csvCell("a,b"), '"a,b"');
  assert.equal(csvCell('say "hi"'), '"say ""hi"""');
  assert.equal(csvCell("line\nbreak"), '"line\nbreak"');
  assert.equal(csvCell(null), "");
  assert.equal(toCsv(["a", "b"], [[1, "x,y"]]), 'a,b\r\n1,"x,y"\r\n');
});

test("shots csv has one row per shot, frame and time on every row, and never writes a missing motion as 0", () => {
  const lines = shotsCsv(MOCK_MATCH).trim().split("\r\n");
  assert.equal(lines.length, MOCK_MATCH.shots.length + 1);
  const head = lines[0].split(",");
  const iFrame = head.indexOf("frame"), iTime = head.indexOf("time_sec"), iMotion = head.indexOf("image_motion_px_per_s"), iStatus = head.indexOf("label_status");
  lines.slice(1).forEach((l, i) => {
    const c = l.split(",");
    assert.equal(Number(c[iFrame]), MOCK_MATCH.shots[i].evidence.frame);
    assert.ok(Number.isFinite(Number(c[iTime])));
    assert.equal(c[iStatus], "unvalidated");
    if (MOCK_MATCH.shots[i].imageMotionPxPerSec == null) assert.equal(c[iMotion], "Unavailable");
  });
  assert.ok(!/km\/h|m\/s|racket/i.test(lines[0]), "no speed or racket-contact columns");
});

test("raw output is independent of corrections; corrections and derived files carry them", () => {
  const corr = [{ seq: 1, eventId: MOCK_MATCH.identityEvents[0].id, action: "swap" as const, frame: 10, timeSec: 0.33 }];
  const a = buildExportFiles(MOCK_MATCH, []);
  const b = buildExportFiles(MOCK_MATCH, corr);
  assert.equal(a.find((f) => f.id === "raw")!.text, b.find((f) => f.id === "raw")!.text);
  assert.equal(a.find((f) => f.id === "raw")!.text, rawJson(MOCK_MATCH));
  assert.equal(JSON.parse(b.find((f) => f.id === "corrections")!.text).corrections.length, 1);
  const d = JSON.parse(b.find((f) => f.id === "derived")!.text).identity[0];
  assert.equal(d.status, "swapped");
  assert.notEqual(d.player, d.rawPlayer);
  assert.equal(JSON.parse(a.find((f) => f.id === "derived")!.text).identity[0].correctionSeq, null);
});

test("every file is marked mock, and raw states that rally and shot labels are unvalidated", () => {
  const raw = JSON.parse(rawJson(MOCK_MATCH));
  assert.equal(raw.mock, true);
  assert.equal(raw.validation.rallySegmentation, "unvalidated");
  assert.equal(raw.validation.shotClassification, "unvalidated");
  for (const f of buildExportFiles(MOCK_MATCH, [])) if (f.mime === "application/json") assert.match(f.text, /mock/i);
});

test("the export screen is a navigation entry with copy in all languages", () => {
  assert.ok(SCREENS.includes("export"));
  assert.equal(NAV_KEY.export, "navExport");
  for (const lang of ["en", "vi", "de"] as const) {
    for (const k of ["navExport", "exportTitle", "exportLead", "exportRawNote", "exportCorrNote", "exportDerivedNote", "exportShotsNote", "exportRows", "exportDownload", "exportPreview", "exportCorrCount", "exportDone"]) assert.ok(COPY[lang][k]?.trim().length > 0, `${lang}.${k}`);
  }
  assert.equal(formatBytes(512), "512 B");
  assert.equal(formatBytes(2048), "2.0 KB");
});
