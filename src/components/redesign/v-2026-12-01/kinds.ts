import type { IdentityEvent } from "../../../lib/redesign/mock/types.ts";

/** Copy key of each identity-event kind. The mock uses the first three; a local analysis can report all of them. */
export const KIND_KEY: Record<IdentityEvent["kind"], string> = {
  uncertain: "kindUncertain",
  swap_candidate: "kindSwap",
  resolved_manual: "kindResolved",
  initialised: "kindInitialised",
  lost: "kindLost",
  recovered: "kindRecovered",
  other: "kindOther",
};
