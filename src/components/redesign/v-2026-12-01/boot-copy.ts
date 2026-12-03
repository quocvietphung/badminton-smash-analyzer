import type { Lang } from "../../../lib/redesign/format.ts";
import type { BootNote } from "../../../lib/redesign/live/boot.ts";
import { tr } from "./copy.ts";

const STATE_KEY = { queued: "stateQueued", running: "stateRunning", completed: "stateCompleted", failed: "stateFailed" } as const;

/** A job id is long; the banner shows its first eight characters, which is enough to tell analyses apart. */
export const shortJob = (id: string) => id.slice(0, 8);

/** The sentence that explains why the analysis named in the URL is not the one on screen. */
export function bootNoteText(lang: Lang, note: BootNote): string {
  if (note.kind === "requested_not_ready") {
    return tr(lang, "bootNoteNotReady").replace("{job}", shortJob(note.jobId)).replace("{state}", tr(lang, STATE_KEY[note.status]).toLowerCase());
  }
  if (note.kind === "requested_unknown") return tr(lang, "bootNoteUnknown").replace("{job}", shortJob(note.jobId));
  return tr(lang, "bootNoteLoadFailed").replace("{job}", shortJob(note.jobId));
}
