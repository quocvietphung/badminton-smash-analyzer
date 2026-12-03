"use client";

import { useShallow } from "zustand/react/shallow";
import { memo, useCallback, useEffect, useMemo, useRef, useState } from "react";
import { CircleCheck, CircleDashed, Crosshair, Flag, FlagOff, TriangleAlert, UserCheck } from "lucide-react";
import { formatEvidence, type Lang } from "../../../lib/redesign/format";
import { feedItems, filterFeed, nowIndex, NEEDS_REVIEW, type FeedFilter, type FeedItem } from "./feed-logic";
import { useCourtside, watchMatchOf } from "./store";
import { tr } from "./copy";
import { radioKeyDown } from "./radio-keys";
import { PlayerBadge } from "./parts";
import { parseMatchContacts } from "../../../lib/redesign/live/contacts";
import type { PlayerId } from "../../../lib/redesign/mock/types";

const isPlayer = (p: string | null): p is PlayerId => p === "P1" || p === "P2" || p === "P3" || p === "P4";
import w from "./watch.module.css";

const FILTERS: FeedFilter[] = ["all", "rallies", "contacts", "review"];

function ItemIcon({ item }: { item: FeedItem }) {
  if (item.kind === "contact") return item.contact.status === "confirmed" ? <CircleCheck size={14} aria-hidden /> : <CircleDashed size={14} aria-hidden />;
  if (item.kind !== "identity") return item.kind === "rally_start" ? <Flag size={14} aria-hidden /> : <FlagOff size={14} aria-hidden />;
  return NEEDS_REVIEW.has(item.event.kind) ? <TriangleAlert size={14} aria-hidden /> : <UserCheck size={14} aria-hidden />;
}

/** One rail row; memoised so only the rows whose "now" or "past" state changes re-render during playback. */
const RailRow = memo(function RailRow({ it, idx, isNow, isPast, lang, onSeek }: {
  it: FeedItem; idx: number; isNow: boolean; isPast: boolean; lang: Lang; onSeek: (frame: number) => void;
}) {
  const t = (k: string) => tr(lang, k);
  const label = it.kind === "identity"
    ? `${t(`kind_${it.event.kind}`)} · ${Math.round(it.event.confidence * 100)}%`
    : it.kind === "contact"
      ? `${t(it.contact.status === "confirmed" ? (it.contact.source === "manual" ? "railContactAdded" : "railContactConfirmed") : "railContactCandidate")}${it.contact.shot ? ` · ${t(`shot_${it.contact.shot.type}`)}${it.contact.shot.source === "manual" ? "" : ` (${t("railEstimate")})`}` : ""}`
      : `${t(it.kind === "rally_start" ? "rallyStart" : "rallyEnd")} ${it.rally}`;
  const player = it.kind === "identity" ? it.event.player : it.kind === "contact" && isPlayer(it.contact.player) ? it.contact.player : null;
  return (
    <li data-idx={idx} className={w.item} data-now={isNow} data-past={isPast} data-review={it.kind === "identity" && NEEDS_REVIEW.has(it.event.kind)} data-contact={it.kind === "contact" ? it.contact.status : undefined}>
      <button type="button" className={w.itemBtn} aria-current={isNow ? "true" : undefined} onClick={() => onSeek(it.evidence.frame)}>
        <span className={w.itemTime}>{formatEvidence(it.evidence)}</span>
        <span className={w.itemBody}>
          <ItemIcon item={it} />
          {player && <PlayerBadge player={player} small />}
          <span>{label}</span>
          {isNow && <span className={w.nowTag}>{t("now")}</span>}
        </span>
      </button>
    </li>
  );
});

/**
 * The evidence rail: rally starts and ends and every identity event, in frame order, with the item at the playhead
 * marked "now". It scrolls with the playhead (follow) until the reader scrolls it; "Back to playhead" resumes it.
 * Follow pattern as in transcript panels and Rerun's time panel (idea only); own code.
 */
export default function Rail() {
  const { lang, match, follow, setFollow, setFrame, setPlaying } = useCourtside(useShallow((x) => ({ lang: x.lang, match: watchMatchOf(x), follow: x.follow, setFollow: x.setFollow, setFrame: x.setFrame, setPlaying: x.setPlaying })));
  const t = (k: string) => tr(lang, k);
  const [filter, setFilter] = useState<FeedFilter>("all");
  const doc = useCourtside((x) => (x.live && x.matchDoc?.jobId === x.live.jobId ? x.matchDoc.raw : null));
  const contacts = useMemo(() => parseMatchContacts(doc)?.rows ?? [], [doc]);
  const all = useMemo(() => feedItems(match, contacts), [match, contacts]);
  const items = useMemo(() => filterFeed(all, filter), [all, filter]);
  // Subscribes to the "now" row only, so the rail re-renders when it changes, not on every frame.
  const now = useCourtside((x) => nowIndex(items, x.frame));
  const listRef = useRef<HTMLOListElement>(null);
  const programmatic = useRef(false);

  useEffect(() => {
    if (!follow || now < 0) return;
    const el = listRef.current?.querySelector<HTMLElement>(`[data-idx="${now}"]`);
    if (!el || !listRef.current) return;
    programmatic.current = true;
    const list = listRef.current;
    list.scrollTop = el.offsetTop - list.clientHeight / 2 + el.clientHeight / 2;
    requestAnimationFrame(() => { programmatic.current = false; });
  }, [now, follow, filter]);

  const pause = () => { if (follow) setFollow(false); };
  const seek = useCallback((f: number) => { setPlaying(false); setFrame(f); }, [setFrame, setPlaying]);
  const counts: Record<FeedFilter, number> = { all: all.length, rallies: filterFeed(all, "rallies").length, contacts: filterFeed(all, "contacts").length, review: filterFeed(all, "review").length };

  return (
    <aside className={w.rail} aria-labelledby="cs-rail-h">
      <div className={w.railHead}>
        <h2 id="cs-rail-h" className={w.kicker}>{t("railTitle")}</h2>
        <button type="button" className={w.followBtn} aria-pressed={follow} onClick={() => setFollow(!follow)}>
          <Crosshair size={14} aria-hidden /> {follow ? t("following") : t("backToPlayhead")}
        </button>
      </div>
      <div className={w.filters} role="radiogroup" aria-label={t("railFilter")} onKeyDown={radioKeyDown}>
        {FILTERS.map((f) => (
          <button key={f} type="button" role="radio" aria-checked={filter === f} tabIndex={filter === f ? 0 : -1} className={w.filter} onClick={() => setFilter(f)}>
            {t(`filter_${f}`)} <span className={w.count}>{counts[f]}</span>
          </button>
        ))}
      </div>
      {items.length === 0 ? (
        <p className={w.empty}>{filter === "review" ? t("railEmptyReview") : filter === "contacts" ? t("railEmptyContacts") : t("railEmpty")}</p>
      ) : (
        <ol
          ref={listRef}
          className={w.feed}
          onWheel={pause}
          onTouchMove={pause}
          onScroll={() => { if (!programmatic.current) pause(); }}
          aria-label={t("railTitle")}
        >
          {items.map((it, i) => (
            <RailRow key={it.key} it={it} idx={i} isNow={i === now} isPast={i < now} lang={lang} onSeek={seek} />
          ))}
        </ol>
      )}
      <p className={w.fine}>{t("railNote")}</p>
    </aside>
  );
}
