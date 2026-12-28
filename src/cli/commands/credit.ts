// `monarch credit …`: the credit scores Monarch holds. Read-only: turning tracking on
// or off is a consent step, and it stays in the Monarch app.

import { creditHistory, type CreditConnection, type CreditHistory, type CreditScore } from "../../monarch/credit.js";
import { createClient } from "../client-helpers.js";
import { reporter } from "../output.js";

type Opts = { json?: boolean; baseUrl?: string; start?: string; end?: string };

export async function historyCommand(opts: Opts): Promise<void> {
  const r = reporter(opts);
  const history = await creditHistory(createClient(opts));
  const scores = history.scores.filter((s) => (!opts.start || s.date >= opts.start) && (!opts.end || s.date <= opts.end));
  const message = explain(history, scores.length);
  r.result(
    { connection: history.connection, count: scores.length, scores, message },
    [...scores.map(row), ...(message ? [message] : [])].join("\n")
  );
}

function row(s: CreditScore): string {
  return `${s.date}  ${String(s.score).padStart(4)}  ${s.member.name ?? s.member.id}`;
}

const TURN_ON = "Turn it on in the Monarch app; this command only reads.";

/** What to tell the reader beside the scores, or null when the scores say it all. */
export function explain({ connection, scores }: CreditHistory, shown: number): string | null {
  if (scores.length > 0) {
    if (shown === 0) return `No scores in that range. Monarch holds ${scores.length}, from ${scores[0]!.date} to ${scores.at(-1)!.date}.`;
    return isOff(connection) ? "Credit score tracking is off for the signed-in member, so Monarch adds no new scores for them." : null;
  }
  if (!connection) return `No credit score is connected in Monarch. ${TURN_ON}`;
  if (connection.onboardingError) return `Monarch could not connect the credit score: ${connection.onboardingError}`;
  if (isOff(connection)) return `No credit score yet: credit score tracking is off in Monarch. ${TURN_ON}`;
  return `No credit score yet. Monarch gives the tracking status as "${connection.trackingStatus ?? "unknown"}". It updates scores once a month.`;
}

function isOff(connection: CreditConnection | null): boolean {
  return connection?.trackingStatus?.toLowerCase() === "disabled";
}
