"use client";

import { useEffect, useMemo, useState } from "react";
import { ArrowDown, ArrowUp, ArrowUpDown, CheckCircle2, CircleDashed, Loader, XCircle } from "lucide-react";
import { createColumnHelper, flexRender, getCoreRowModel, getSortedRowModel, useReactTable, type SortingState } from "@tanstack/react-table";
import { MOCK_SESSIONS, MOCK_SESSIONS_EMPTY } from "../../../lib/redesign/mock/sessions";
import type { MockSession, SessionState } from "../../../lib/redesign/mock/types";
import { useRoom, type ViewState } from "./store";
import { tr } from "./copy";
import { PageHead, Panel } from "./parts";
import LivePanel from "./live-panel";
import s from "./cutting-room.module.css";
import x from "./sessions.module.css";

const STATE_KEY: Record<SessionState, string> = { queued: "stateQueued", running: "stateRunning", completed: "stateCompleted", failed: "stateFailed" };
const ORDER: Record<SessionState, number> = { running: 0, queued: 1, failed: 2, completed: 3 };
const ICON = { queued: CircleDashed, running: Loader, completed: CheckCircle2, failed: XCircle };
const col = createColumnHelper<MockSession>();

export default function SessionsScreen() {
  const { lang, sessionsView, setSessionsView } = useRoom();
  const t = (k: string) => tr(lang, k);
  const [loading, setLoading] = useState(true);
  const [sorting, setSorting] = useState<SortingState>([{ id: "state", desc: false }]);

  useEffect(() => {
    setLoading(true);
    const id = setTimeout(() => setLoading(false), 600);
    return () => clearTimeout(id);
  }, [sessionsView]);

  const data = sessionsView === "empty" ? MOCK_SESSIONS_EMPTY : MOCK_SESSIONS;
  const columns = useMemo(() => [
    col.accessor("name", { header: () => t("colName"), cell: (c) => <span className={x.name}>{c.getValue()}</span> }),
    col.accessor("state", {
      header: () => t("colState"),
      sortingFn: (a, b) => ORDER[a.original.state] - ORDER[b.original.state],
      cell: (c) => {
        const st = c.getValue();
        const Icon = ICON[st];
        return <span className={x.state} data-state={st}><Icon size={14} aria-hidden />{t(STATE_KEY[st])}</span>;
      },
    }),
    col.accessor("durationSec", {
      header: () => t("colDuration"),
      sortUndefined: "last",
      cell: (c) => { const v = c.getValue(); return v == null ? <span className={s.mono}>—</span> : <span className={s.mono}>{Math.floor(v / 60)}:{String(v % 60).padStart(2, "0")}</span>; },
    }),
    col.accessor("progress", {
      header: () => t("colProgress"),
      sortUndefined: "last",
      cell: (c) => {
        const v = c.getValue();
        const st = c.row.original;
        if (st.state === "failed") return <span className={x.err}>{st.error}</span>;
        if (v == null) return <span className={s.mono}>—</span>;
        return (
          <span className={x.prog}>
            <span className={s.bar} role="progressbar" aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.round(v * 100)} aria-label={st.name}>
              <span className={s.barFill} style={{ width: `${v * 100}%`, display: "block" }} />
            </span>
            <span className={s.mono}>{Math.round(v * 100)}%</span>
          </span>
        );
      },
    }),
    // eslint-disable-next-line react-hooks/exhaustive-deps
  ], [lang]);

  // TanStack Table returns unmemoizable functions; the table is not passed to memoized children.
  // eslint-disable-next-line react-hooks/incompatible-library
  const table = useReactTable({
    data, columns, state: { sorting }, onSortingChange: setSorting,
    getCoreRowModel: getCoreRowModel(), getSortedRowModel: getSortedRowModel(),
  });

  const views: { id: ViewState; key: string }[] = [{ id: "normal", key: "viewNormal" }, { id: "empty", key: "viewEmpty" }, { id: "error", key: "viewError" }];

  return (
    <>
      <PageHead title={t("sessionsTitle")} lead={t("sessionsLead")} />
      <div style={{ marginBottom: 24 }}><LivePanel /></div>
      <h2 className={s.note} style={{ margin: "0 0 var(--sp-2)" }}>{t("liveMockStates")}</h2>
      <div className={s.seg} role="group" aria-label="view" style={{ marginBottom: 16 }}>
        {views.map((v) => <button key={v.id} className={s.segBtn} aria-pressed={sessionsView === v.id} onClick={() => setSessionsView(v.id)}>{t(v.key)}</button>)}
      </div>
      <Panel title={t("sessionsTitle")} id="ses-t" chip="mock">
        <div role="status" aria-live="polite">
          {loading && (
            <div aria-label={t("loading")}>
              {[0, 1, 2, 3].map((i) => <div key={i} className={s.skeleton} style={{ height: 40, marginBottom: 8 }} />)}
            </div>
          )}
          {!loading && sessionsView === "error" && (
            <div className={x.notice} data-kind="error"><XCircle size={18} aria-hidden /><p>{t("errorSessions")}</p><button className={s.btn} onClick={() => setSessionsView("normal")}>{t("retry")}</button></div>
          )}
          {!loading && sessionsView === "empty" && <div className={x.notice}><CircleDashed size={18} aria-hidden /><p>{t("emptySessions")}</p></div>}
        </div>
        {!loading && sessionsView === "normal" && (
          <div className={x.tableWrap}>
            <table className={x.table}>
              <thead>
                {table.getHeaderGroups().map((hg) => (
                  <tr key={hg.id}>
                    {hg.headers.map((h) => {
                      const dir = h.column.getIsSorted();
                      return (
                        <th key={h.id} scope="col" aria-sort={dir === "asc" ? "ascending" : dir === "desc" ? "descending" : "none"}>
                          <button className={x.sortBtn} onClick={h.column.getToggleSortingHandler()} aria-label={`${t("sortBy")} ${String(flexRender(h.column.columnDef.header, h.getContext()) as string)}`}>
                            {flexRender(h.column.columnDef.header, h.getContext())}
                            {dir === "asc" ? <ArrowUp size={12} aria-hidden /> : dir === "desc" ? <ArrowDown size={12} aria-hidden /> : <ArrowUpDown size={12} aria-hidden />}
                          </button>
                        </th>
                      );
                    })}
                  </tr>
                ))}
              </thead>
              <tbody>
                {table.getRowModel().rows.map((r) => (
                  <tr key={r.id}>{r.getVisibleCells().map((c) => <td key={c.id} data-label={String(c.column.id)}>{flexRender(c.column.columnDef.cell, c.getContext())}</td>)}</tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Panel>
    </>
  );
}
