import type { Metadata } from "next";
import Link from "next/link";

export const metadata: Metadata = { title: "SmashLab design lab", robots: { index: false } };

// Newest first. Add one entry per daily version.
const VERSIONS = [
  {
    date: "2026-12-03",
    href: "/redesign/v-2026-12-03",
    name: "Shot Atlas",
    concept: "A wall of plates: the shuttle path around every contact candidate on one shared scale, with the AI shot suggestion beside it, in three steps (Videos, Atlas, Study).",
  },
  {
    date: "2026-12-02",
    href: "/redesign/v-2026-12-02",
    name: "Courtside",
    concept: "Broadcast theatre: a black channel bar on top, the video with a scorebug and lower thirds, a chapter scrubber of rally candidates with data-density strips, the lab's own lens over the source video, and an evidence rail that follows the playhead.",
  },
  {
    date: "2026-12-01",
    href: "/redesign/v-2026-12-01",
    name: "Cutting Room",
    concept: "Dark editing-suite workspace: a left rail, bordered panels, resizable panes and a multitrack evidence timeline with one shared playhead.",
  },
  {
    date: "2026-11-30",
    href: "/redesign/v-2026-11-30",
    name: "Almanac",
    concept: "Editorial ledger on paper and ink, a margin of evidence references, a bottom dock and a command palette.",
  },
];

export default function RedesignIndex() {
  return (
    <main style={{ maxWidth: 720, margin: "0 auto", padding: "48px 16px", fontFamily: "system-ui, sans-serif", color: "#1a1612", background: "#f5f0e6", minHeight: "100vh" }}>
      <p role="note" style={{ background: "#1a1612", color: "#f5f0e6", padding: "4px 12px", fontFamily: "ui-monospace, monospace", fontSize: 12 }}>
        Real local analyses when the Docker backend answers; mock data only as the offline fallback · Phân tích cục bộ thật khi backend Docker phản hồi; dữ liệu mô phỏng chỉ khi ngoại tuyến · Echte lokale Analysen, wenn das Docker-Backend antwortet; Mock-Daten nur als Offline-Ersatz
      </p>
      <h1 style={{ fontFamily: "Georgia, serif", fontSize: 40, margin: "24px 0 8px" }}>SmashLab design lab</h1>
      <p style={{ color: "#4a423a" }}>One self-contained redesign per day. Each opens the newest completed local analysis (or the one named by ?job=) and plays its annotated video.</p>
      <ul style={{ listStyle: "none", padding: 0 }}>
        {VERSIONS.map((v) => (
          <li key={v.date} style={{ borderTop: "1px solid #1a1612", padding: "16px 0" }}>
            <span style={{ fontFamily: "ui-monospace, monospace", fontSize: 13 }}>{v.date}</span>
            <h2 style={{ fontFamily: "Georgia, serif", margin: "4px 0" }}>
              <Link href={v.href} style={{ color: "#0b5d4b" }}>{v.name}</Link>
            </h2>
            <p style={{ margin: 0 }}>{v.concept}</p>
          </li>
        ))}
      </ul>
    </main>
  );
}
