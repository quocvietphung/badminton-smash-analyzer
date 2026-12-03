/** Client-side pre-check of a chosen clip. Design-study limits; the real backend enforces its own and nothing is uploaded here. */
export const CLIP_LIMITS = { maxBytes: 2 * 1024 ** 3, extensions: ["mp4", "m4v", "mov", "webm", "mkv"] } as const;
export type Container = "isobmff" | "matroska";
export type ClipProblem = "empty" | "extension" | "tooLarge" | "signature";
export type ClipCheck = { ok: true; container: Container } | { ok: false; reason: ClipProblem };

/** MP4 and MOV start with a box whose type at bytes 4 to 7 is "ftyp"; WebM and MKV start with the EBML magic. */
export function detectContainer(head: Uint8Array): Container | null {
  if (head.length >= 8 && head[4] === 0x66 && head[5] === 0x74 && head[6] === 0x79 && head[7] === 0x70) return "isobmff";
  if (head.length >= 4 && head[0] === 0x1a && head[1] === 0x45 && head[2] === 0xdf && head[3] === 0xa3) return "matroska";
  return null;
}

export function extensionOf(name: string): string {
  const i = name.lastIndexOf(".");
  return i < 0 || i === name.length - 1 ? "" : name.slice(i + 1).toLowerCase();
}

/** Order matters: an empty file is reported before its name, a wrong name before the header. */
export function checkClip(file: { name: string; size: number }, head: Uint8Array): ClipCheck {
  if (file.size <= 0) return { ok: false, reason: "empty" };
  if (!(CLIP_LIMITS.extensions as readonly string[]).includes(extensionOf(file.name))) return { ok: false, reason: "extension" };
  if (file.size > CLIP_LIMITS.maxBytes) return { ok: false, reason: "tooLarge" };
  const container = detectContainer(head);
  if (!container) return { ok: false, reason: "signature" };
  const ext = extensionOf(file.name);
  const wantsMatroska = ext === "webm" || ext === "mkv";
  if (wantsMatroska !== (container === "matroska")) return { ok: false, reason: "signature" };
  return { ok: true, container };
}

export function formatBytes(n: number): string {
  if (n < 1024) return `${n} B`;
  const units = ["KiB", "MiB", "GiB"];
  let v = n / 1024, i = 0;
  while (v >= 1024 && i < units.length - 1) { v /= 1024; i++; }
  return `${v.toFixed(v >= 100 ? 0 : 1)} ${units[i]}`;
}
