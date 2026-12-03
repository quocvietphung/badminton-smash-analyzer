"use client";

import { shotEvidenceCopy, type ShotClassification, type StrokeLocale } from "@/lib/match/shot-classification";
import s from "./shot-classification-evidence.module.css";

export default function ShotClassificationEvidence({
  result, lang, labelName, className,
}: {
  result: ShotClassification;
  lang: StrokeLocale;
  labelName: (label: string) => string;
  className?: string;
}) {
  const t = shotEvidenceCopy(lang);
  const { pose, trajectory } = result;
  const format = new Intl.NumberFormat(lang, { maximumFractionDigits: 2 });
  const details = [
    { title: t.speed, value: trajectory.image_speed?.px_per_s, unit: "px/s" },
    { title: t.court, value: trajectory.court?.distance_to_net_m, unit: "m" },
    { title: t.wrist, value: pose.wrist_motion_body_heights_s, unit: t.bodyPerSecond },
    { title: t.height, value: pose.wrist_above_shoulder_body_heights, unit: t.body },
    { title: t.elbow, value: pose.elbow_angle_deg, unit: "°" },
  ].filter((entry) => entry.value != null);

  return (
    <section className={`${s.panel} ${className ?? ""}`} aria-label={t.heading}>
      <header className={s.header}>
        <p><strong>{labelName(result.best_guess_label)}</strong><span>{result.source === "trajectory_pose" ? t.fused : t.trajectory}</span></p>
        <small>{t.unverified}</small>
      </header>
      <details className={s.details}>
        <summary>{t.heading}</summary>
        <p>{t.top3}: {result.top3.map(([label, score]) => `${labelName(label)} ${format.format(score)}`).join(" · ")}</p>
        {details.length > 0 && (
          <dl className={s.metrics}>
            {details.map(({ title, value, unit }) => (
              <div key={title}><dt>{title}</dt><dd>{format.format(value!)} {unit}</dd></div>
            ))}
          </dl>
        )}
        {pose.state === "available"
          ? <p>{t.poseModel} · {t.sample}: {pose.sample_frames.join(", ")}</p>
          : <p>{t.noPose}</p>}
        <p>{t.unitNote}</p>
      </details>
    </section>
  );
}
