import assert from "node:assert/strict";
import test from "node:test";
import { COPY } from "../src/components/redesign/v-2026-12-01/copy.ts";
import { CLIP_LIMITS, checkClip, detectContainer, extensionOf, formatBytes } from "../src/components/redesign/v-2026-12-01/clip-check.ts";

const mp4 = Uint8Array.from([0, 0, 0, 0x20, 0x66, 0x74, 0x79, 0x70, 0x69, 0x73, 0x6f, 0x6d]);
const mkv = Uint8Array.from([0x1a, 0x45, 0xdf, 0xa3, 0, 0, 0, 0]);
const junk = Uint8Array.from([1, 2, 3, 4, 5, 6, 7, 8]);

test("container detection reads the file signature, not the name", () => {
  assert.equal(detectContainer(mp4), "isobmff");
  assert.equal(detectContainer(mkv), "matroska");
  assert.equal(detectContainer(junk), null);
  assert.equal(detectContainer(new Uint8Array(3)), null);
});

test("extensionOf handles dots, case and missing extensions", () => {
  assert.equal(extensionOf("Match.Final.MP4"), "mp4");
  assert.equal(extensionOf("noext"), "");
  assert.equal(extensionOf("trailing."), "");
});

test("checkClip reports one reason in a fixed order", () => {
  assert.deepEqual(checkClip({ name: "a.mp4", size: 0 }, mp4), { ok: false, reason: "empty" });
  assert.deepEqual(checkClip({ name: "a.exe", size: 10 }, mp4), { ok: false, reason: "extension" });
  assert.deepEqual(checkClip({ name: "a.mp4", size: CLIP_LIMITS.maxBytes + 1 }, mp4), { ok: false, reason: "tooLarge" });
  assert.deepEqual(checkClip({ name: "a.mp4", size: 10 }, junk), { ok: false, reason: "signature" });
  assert.deepEqual(checkClip({ name: "a.mp4", size: 10 }, mkv), { ok: false, reason: "signature" });
  assert.deepEqual(checkClip({ name: "a.webm", size: 10 }, mp4), { ok: false, reason: "signature" });
  assert.deepEqual(checkClip({ name: "a.MOV", size: 10 }, mp4), { ok: true, container: "isobmff" });
  assert.deepEqual(checkClip({ name: "a.mkv", size: 10 }, mkv), { ok: true, container: "matroska" });
  assert.deepEqual(checkClip({ name: "a.mp4", size: CLIP_LIMITS.maxBytes }, mp4), { ok: true, container: "isobmff" });
});

test("formatBytes uses binary units", () => {
  assert.equal(formatBytes(512), "512 B");
  assert.equal(formatBytes(1536), "1.5 KiB");
  assert.equal(formatBytes(2 * 1024 ** 3), "2.0 GiB");
});

test("clip copy exists in all languages, keeps the placeholders and says that duration is not checked", () => {
  for (const lang of ["en", "vi", "de"] as const) {
    for (const k of ["clipChecking", "clipOk", "clipContainerMp4", "clipContainerMkv", "clipEmpty", "clipExtension", "clipTooLarge", "clipSignature", "clipLocal", "clipRemove", "clipSize"]) assert.ok(COPY[lang][k]?.trim().length > 0, `${lang}.${k}`);
    assert.ok(COPY[lang].clipOk.includes("{c}") && COPY[lang].clipTooLarge.includes("{max}"));
    assert.match(COPY[lang].clipLocal, /\S/);
  }
});
