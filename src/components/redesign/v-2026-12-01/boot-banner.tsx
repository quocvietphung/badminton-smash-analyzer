"use client";

import { useRoom } from "./store";
import { tr } from "./copy";
import { bootNoteText } from "./boot-copy";
import s from "./cutting-room.module.css";

/**
 * The strip above the frame says where the data on screen comes from, in words, not by colour alone: a real
 * analysis, the mock because the backend is offline, the mock because no analysis is completed yet, or the mock
 * because the user chose it.
 */
export default function BootBanner({ onRetry }: { onRetry: () => void }) {
  const { lang, boot, bootNote, live, closeLive, setScreen } = useRoom();
  const t = (k: string) => tr(lang, k);
  const note = bootNote ? bootNoteText(lang, bootNote) : null;

  if (boot === "probing") {
    return <div className={`${s.banner} ${s.bannerLive}`} role="status">{t("bootProbing")}</div>;
  }
  if (boot === "live" && live) {
    return (
      <div className={`${s.banner} ${s.bannerLive}`} role="note">
        <span>{t("liveBanner")}: {live.name} · {t("unvalidated")}</span>
        {note && <span>{note}</span>}
        <button className={s.bannerBtn} onClick={closeLive}>{t("liveBack")}</button>
      </div>
    );
  }
  const reason = boot === "offline" ? t("bootOffline") : boot === "empty" ? t("bootEmpty") : t("bootChosen");
  return (
    <div className={`${s.banner} ${s.bannerMock}`} role="note">
      <span>{t("mockBanner")}</span>
      <span>{reason}</span>
      {note && <span>{note}</span>}
      {boot === "empty"
        ? <button className={s.bannerMockBtn} onClick={() => setScreen("ingest")}>{t("bootStartOne")}</button>
        : <button className={s.bannerMockBtn} onClick={onRetry}>{boot === "offline" ? t("bootRetry") : t("bootOpenNewest")}</button>}
    </div>
  );
}
