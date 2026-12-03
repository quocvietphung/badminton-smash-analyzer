import assert from "node:assert/strict";
import test from "node:test";
import { readFileSync } from "node:fs";
import { COPY } from "../src/components/redesign/v-2026-12-01/copy.ts";
import { SHORTCUTS, isHelpKey } from "../src/components/redesign/v-2026-12-01/shortcuts.ts";

const ev = (over: Partial<Parameters<typeof isHelpKey>[0]> = {}) => ({ key: "?", ctrlKey: false, metaKey: false, altKey: false, target: { tagName: "DIV" } as unknown as EventTarget, ...over });

test("the help key opens outside text fields only", () => {
  assert.equal(isHelpKey(ev()), true);
  assert.equal(isHelpKey(ev({ target: { tagName: "INPUT" } as unknown as EventTarget })), false);
  assert.equal(isHelpKey(ev({ target: { tagName: "TEXTAREA" } as unknown as EventTarget })), false);
  assert.equal(isHelpKey(ev({ target: { tagName: "DIV", isContentEditable: true } as unknown as EventTarget })), false);
  assert.equal(isHelpKey(ev({ ctrlKey: true })), false);
  assert.equal(isHelpKey(ev({ key: "a" })), false);
  assert.equal(isHelpKey(ev({ target: null })), true);
});

test("every shortcut has copy in all languages and a unique id", () => {
  const ids = SHORTCUTS.map((s) => s.copy);
  assert.equal(new Set(ids).size, ids.length);
  for (const lang of ["en", "vi", "de"] as const) {
    for (const id of ids) assert.ok(COPY[lang][id]?.trim().length > 0, `${lang}.${id}`);
    for (const k of ["shortcutsTitle", "shortcutsOpen", "shortcutsClose", "scGroupGlobal", "scGroupTimeline", "scGroupLog"]) assert.ok(COPY[lang][k]?.trim().length > 0, `${lang}.${k}`);
  }
});

test("the timeline sheet lists only keys the timeline handles", () => {
  const src = readFileSync(new URL("../src/components/redesign/v-2026-12-01/timeline.tsx", import.meta.url), "utf8");
  for (const k of ["ArrowLeft", "ArrowRight", "Home", "End", "PageUp", "PageDown", '" "', '"+"', '"-"']) assert.ok(src.includes(`case ${k.startsWith('"') ? k : `"${k}"`}`), k);
  assert.ok(SHORTCUTS.filter((s) => s.group === "timeline").length >= 6);
});

test("the playback shortcut does not promise fast playback", () => {
  assert.match(COPY.en.scPlay, /slow-motion/);
});
