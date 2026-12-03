import assert from "node:assert/strict";
import test from "node:test";
import { readFileSync } from "node:fs";
import { COPY } from "../src/components/redesign/v-2026-12-01/copy.ts";

const dir = new URL("../src/components/redesign/v-2026-12-01/", import.meta.url);

test("settings copy exists in English, Vietnamese and German", () => {
  for (const lang of ["en", "vi", "de"] as const) {
    for (const k of ["settingsMotionOn", "settingsMotionOff", "settingsKeysNote"]) assert.ok(COPY[lang][k]?.trim().length > 0, `${lang}.${k}`);
  }
});

test("language and theme use the Radix ToggleGroup and ignore an empty value", () => {
  const src = readFileSync(new URL("settings-screen.tsx", dir), "utf8");
  assert.match(src, /from "radix-ui"/);
  assert.equal((src.match(/<ToggleGroup\.Root/g) ?? []).length, 2);
  assert.equal((src.match(/if \(v\)/g) ?? []).length, 2, "deselecting must not clear the choice");
});

test("the selected segment style covers the Radix state attribute", () => {
  const css = readFileSync(new URL("cutting-room.module.css", dir), "utf8");
  assert.match(css, /\.segBtn\[data-state="on"\]/);
});
