import type { ScreenId } from "./store";
export const NAV_KEY: Record<ScreenId, string> = {
  ingest: "navIngest", overview: "navOverview", workbench: "navWorkbench", log: "navLog", review: "navReview", export: "navExport",
  sessions: "navSessions", coach: "navCoach", settings: "navSettings",
};
