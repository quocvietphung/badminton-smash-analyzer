import assert from "node:assert/strict";
import test from "node:test";
import { readFileSync } from "node:fs";
import { COPY } from "../src/components/redesign/v-2026-12-01/copy.ts";
import { contrastRatio, grade, luminance, parseColor, parseHex } from "../src/components/redesign/v-2026-12-01/contrast.ts";

const css = readFileSync(new URL("../src/components/redesign/v-2026-12-01/cutting-room.module.css", import.meta.url), "utf8");
const block = (sel: string) => { const i = css.indexOf(sel); assert.ok(i >= 0, sel); return css.slice(i, css.indexOf("}", i)); };
const vars = (b: string): Record<string, string> => Object.fromEntries([...b.matchAll(/--([a-z0-9-]+):\s*(#[0-9a-fA-F]{3,6})/g)].map((m) => [m[1], m[2]]));
const THEMES = { dark: vars(block(".root {")), light: vars(block('.root[data-theme="light"]')) };
const systemLight = vars(block('.root[data-theme="system"]'));

test("helpers follow the WCAG definition", () => {
  assert.deepEqual(parseHex("#fff"), [255, 255, 255]);
  assert.deepEqual(parseColor("rgb(10, 20, 30)"), [10, 20, 30]);
  assert.equal(parseHex("nope"), null);
  assert.equal(luminance([0, 0, 0]), 0);
  assert.ok(Math.abs(contrastRatio("#000000", "#ffffff")! - 21) < 1e-9);
  assert.equal(contrastRatio("#777", "zzz"), null);
  assert.equal(grade(21), "AAA"); assert.equal(grade(5), "AA"); assert.equal(grade(3.2), "AA-large"); assert.equal(grade(2), "fail"); assert.equal(grade(null), "fail");
});

for (const [name, t] of Object.entries(THEMES)) {
  test(`${name} theme: text and meaning colours reach AA 4.5:1 on every surface`, () => {
    for (const surface of ["bg", "panel", "panel-2"]) {
      for (const fg of ["text", "text-dim", "accent-text", "p1", "p2", "p3", "p4", "warn", "ok"]) {
        const r = contrastRatio(t[fg], t[surface])!;
        assert.ok(r >= 4.5, `${name}: ${fg} on ${surface} is ${r.toFixed(2)}`);
      }
    }
  });
  test(`${name} theme: primary button text, focus ring and control edges reach 3:1 or better`, () => {
    assert.ok(contrastRatio(t["accent-ink"], t.accent)! >= 4.5);
    for (const surface of ["bg", "panel", "panel-2"]) {
      assert.ok(contrastRatio(t.focus, t[surface])! >= 3, `${name}: focus on ${surface}`);
      assert.ok(contrastRatio(t["line-strong"], t[surface])! >= 3, `${name}: line-strong on ${surface}`);
    }
  });
}

test("the system-light block matches the light theme so both light paths are checked", () => {
  for (const k of Object.keys(THEMES.light)) assert.equal(systemLight[k], THEMES.light[k], k);
});

test("token copy exists in all languages", () => {
  for (const lang of ["en", "vi", "de"] as const)
    for (const k of ["tokensTitle", "tokensLead", "tokenName", "tokenValue", "tokenContrast", "tokenGrade", "gradeAA", "gradeLarge", "gradeFail", "typeScale", "spacingScale", "motionNote"])
      assert.ok(COPY[lang][k]?.trim().length > 0, `${lang}.${k}`);
});

for (const [name, t] of Object.entries({ ...THEMES, systemLight: { ...THEMES.dark, ...systemLight } })) {
  test(`${name} theme: lens label ink reaches 4.5:1 on every player colour`, () => {
    for (const p of ["p1", "p2", "p3", "p4"]) {
      const r = contrastRatio(t["badge-ink"], t[p]);
      assert.ok(r != null && r >= 4.5, `${name} badge-ink on ${p}: ${r}`);
    }
  });
}
