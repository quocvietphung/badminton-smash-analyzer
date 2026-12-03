"use client";

import { useEffect, useMemo, useState } from "react";
import { LOCAL_AI_PROXY_BASE } from "@/lib/local-ai/client";

const SCHEMA = "smashlab.shot-classification/v1";
const LABELS = ["smash", "clear", "drop", "drive", "net_shot", "lift"] as const;
export type StrokeLabel = typeof LABELS[number];
export type StrokeLocale = "en" | "vi" | "de";

export type ShotClassification = {
  contact_id: string;
  frame: number;
  best_guess_label: StrokeLabel;
  trajectory_label: StrokeLabel;
  source: "trajectory" | "trajectory_pose";
  evidence_quality: "high" | "medium" | "low";
  top3: [StrokeLabel, number][];
  trajectory: {
    image_speed: { px_per_s: number | null };
    court: { distance_to_net_m: number | null };
  };
  pose: {
    state: "available" | "unavailable";
    reason?: string;
    sample_frames: number[];
    arm?: "left" | "right";
    wrist_motion_body_heights_s?: number | null;
    wrist_above_shoulder_body_heights?: number;
    elbow_angle_deg?: number | null;
  };
};

interface Classifications {
  schema: typeof SCHEMA;
  job_id: string;
  pose_model: string;
  pose_status: string | null;
  records: ShotClassification[];
}

export const classificationUrl = (jobId: string) =>
  `${LOCAL_AI_PROXY_BASE}/api/v1/analyses/${encodeURIComponent(jobId)}/shot-classification`;

export function useShotClassification(jobId: string | null, revision: number) {
  const [query, setQuery] = useState({ jobId: null as string | null, revision: 0, attempt: 0 });
  const [response, setResponse] = useState<{ key: string; data: Classifications | null; error?: boolean } | null>(null);
  const post = query.jobId === jobId && query.revision === revision && query.attempt !== 0;
  const key = `${jobId}:${revision}:${query.attempt}`;

  useEffect(() => {
    if (!jobId) return;
    const controller = new AbortController();
    void fetch(classificationUrl(jobId), { method: post ? "POST" : "GET", signal: controller.signal, cache: "no-store" })
      .then(async (res) => {
        if (!res.ok) throw new Error("Shot classification unavailable");
        const data = await res.json() as Classifications;
        if (data.schema !== SCHEMA || data.job_id !== jobId || !Array.isArray(data.records)) {
          throw new Error("Invalid shot classification");
        }
        if (!controller.signal.aborted) setResponse({ key, data });
      })
      .catch(() => {
        if (!controller.signal.aborted) setResponse((previous) => ({
          key, data: previous?.data?.job_id === jobId ? previous.data : null, error: true,
        }));
      });
    return () => controller.abort();
  }, [jobId, key, post]);

  const data = response?.key.startsWith(`${jobId}:`) ? response.data : null;
  const byContact = useMemo(() => new Map(
    (data?.records ?? []).filter((row) => LABELS.includes(row.best_guess_label)).map((row) => [row.contact_id, row]),
  ), [data]);
  return {
    data,
    busy: post && response?.key !== key,
    failed: response?.key === key && (response.error || !data || Boolean(data.pose_status && data.pose_status !== "ready")),
    refreshPose: () => setQuery((previous) => ({ jobId, revision, attempt: previous.attempt + 1 })),
    at: (id: string, frame: number) => {
      const row = byContact.get(id);
      return row?.frame === frame ? row : null;
    },
  };
}

const copy = {
  en: {
    heading: "Shot evidence", trajectory: "Trajectory estimate", fused: "Trajectory + pose estimate",
    unverified: "Unverified · needs review", poseModel: "RTMPose", top3: "Three highest scores",
    unitNote: "Scores are rule shares. Speeds are in image space.", wrist: "Wrist motion", elbow: "Elbow angle",
    height: "Wrist relative to shoulder", sample: "Pose frames", court: "Player’s distance to the net",
    noPose: "No reliable pose for this contact. The estimate uses the shuttle trajectory.",
    build: "Analyse pose locally", building: "Analysing pose…", failed: "Pose could not be updated. Retry to check again.",
    export: "Download shot evidence (JSON)", speed: "Shuttle motion", body: "body heights", bodyPerSecond: "body heights/s",
  },
  vi: {
    heading: "Bằng chứng cú đánh", trajectory: "Ước tính từ quỹ đạo", fused: "Ước tính từ quỹ đạo và tư thế",
    unverified: "Chưa kiểm chứng · cần xem lại", poseModel: "RTMPose", top3: "Ba điểm số cao nhất",
    unitNote: "Điểm số dựa trên bộ luật. Tốc độ tính trong không gian ảnh.", wrist: "Chuyển động cổ tay", elbow: "Góc khuỷu",
    height: "Độ cao cổ tay so với vai", sample: "Khung hình có tư thế", court: "Khoảng cách của người chơi đến lưới",
    noPose: "Không đủ dữ liệu tư thế đáng tin cậy ở pha này. Ước tính dùng quỹ đạo cầu.",
    build: "Phân tích tư thế trên máy", building: "Đang phân tích tư thế…", failed: "Chưa cập nhật được tư thế. Hãy thử lại.",
    export: "Tải bằng chứng cú đánh (JSON)", speed: "Chuyển động cầu", body: "chiều cao người", bodyPerSecond: "chiều cao người/giây",
  },
  de: {
    heading: "Schlagbelege", trajectory: "Schätzung aus der Flugbahn", fused: "Schätzung aus Flugbahn und Körperhaltung",
    unverified: "Ungeprüft · Überprüfung nötig", poseModel: "RTMPose", top3: "Drei höchste Werte",
    unitNote: "Die Werte stammen aus Regeln. Die Geschwindigkeit bezieht sich auf das Bild.", wrist: "Handgelenkbewegung",
    elbow: "Ellbogenwinkel", height: "Handgelenkhöhe relativ zur Schulter", sample: "Frames mit Körperhaltung",
    court: "Abstand des Spielers zum Netz", noPose: "Keine verlässliche Körperhaltung. Die Schätzung nutzt die Flugbahn.",
    build: "Körperhaltung lokal analysieren", building: "Körperhaltung wird analysiert…",
    failed: "Die Körperhaltung konnte nicht aktualisiert werden. Bitte erneut versuchen.",
    export: "Schlagbelege herunterladen (JSON)", speed: "Federballbewegung", body: "Körperhöhen", bodyPerSecond: "Körperhöhen/s",
  },
} as const;

export const shotEvidenceCopy = (locale: StrokeLocale) => copy[locale];
