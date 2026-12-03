"use client";

import { useEffect, useRef, useState } from "react";
import { useRoom } from "./store";
import { tr } from "./copy";
import { contrastRatio, grade, type Grade } from "./contrast";
import { Panel } from "./parts";
import s from "./cutting-room.module.css";
import x from "./tokens.module.css";

const COLOR_TOKENS: { name: string; min: number }[] = [
  { name: "--text", min: 4.5 }, { name: "--text-dim", min: 4.5 }, { name: "--accent-text", min: 4.5 },
  { name: "--p1", min: 4.5 }, { name: "--p2", min: 4.5 }, { name: "--p3", min: 4.5 }, { name: "--p4", min: 4.5 }, { name: "--warn", min: 4.5 }, { name: "--ok", min: 4.5 },
  { name: "--focus", min: 3 }, { name: "--line-strong", min: 3 },
];
const TYPE = ["--fs-1", "--fs-2", "--fs-3", "--fs-4", "--fs-5", "--fs-6", "--fs-7"];
const SPACE = ["--sp-1", "--sp-2", "--sp-3", "--sp-4", "--sp-5", "--sp-6"];
const GRADE_KEY: Record<Grade, string> = { AAA: "gradeAAA", AA: "gradeAA", "AA-large": "gradeLarge", fail: "gradeFail" };

interface Row { name: string; value: string; ratio: number | null; min: number }

/** Reads the live CSS variables so the table follows the theme, then grades each against the panel. */
export default function TokensPanel() {
  const { lang, theme } = useRoom();
  const t = (k: string) => tr(lang, k);
  const ref = useRef<HTMLDivElement>(null);
  const [rows, setRows] = useState<Row[]>([]);

  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const id = requestAnimationFrame(() => {
      const cs = getComputedStyle(el);
      const panel = cs.getPropertyValue("--panel").trim();
      setRows(COLOR_TOKENS.map(({ name, min }) => {
        const value = cs.getPropertyValue(name).trim();
        return { name, value, ratio: contrastRatio(value, panel), min };
      }));
    });
    return () => cancelAnimationFrame(id);
  }, [theme]);

  return (
    <Panel title={t("tokensTitle")} id="set-tokens" className={x.wide}>
      <div ref={ref}>
        <p className={s.note} style={{ marginTop: 0 }}>{t("tokensLead")}</p>
        <div className={x.tableWrap}>
          <table className={x.table}>
            <thead><tr><th scope="col">{t("tokenName")}</th><th scope="col">{t("tokenValue")}</th><th scope="col">{t("tokenContrast")}</th><th scope="col">{t("tokenGrade")}</th></tr></thead>
            <tbody>
              {rows.map((r) => {
                const g = grade(r.ratio);
                const ok = r.ratio != null && r.ratio >= r.min;
                return (
                  <tr key={r.name}>
                    <th scope="row"><span className={x.swatch} style={{ background: `var(${r.name})` }} aria-hidden /> <code>{r.name}</code></th>
                    <td className={s.mono}>{r.value}</td>
                    <td className={s.mono}>{r.ratio == null ? t("unavailable") : `${r.ratio.toFixed(2)} : 1`}</td>
                    <td><span className={ok ? x.pass : x.fail}>{ok ? "✓" : "✗"} {t(GRADE_KEY[g])}</span></td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
        <h3 className={x.h3}>{t("typeScale")}</h3>
        <div className={x.typeRow}>{TYPE.map((v) => <span key={v} style={{ fontSize: `var(${v})` }} className={s.mono}>{v.slice(2)}</span>)}</div>
        <h3 className={x.h3}>{t("spacingScale")}</h3>
        <div className={x.spaceRow}>{SPACE.map((v) => <span key={v} className={x.space} style={{ width: `var(${v})` }} title={v} />)}</div>
        <p className={s.note}>{t("motionNote")}</p>
      </div>
    </Panel>
  );
}
