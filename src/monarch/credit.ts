// Credit score history. Monarch gets the scores from a partner, Spinwheel, once a
// member turns on credit score tracking in the app. This file only reads.
//
// Monarch names no bureau or score model in the reply, so none is reported here.

import type { ApiClient } from "../client.js";
import { ApiError } from "../errors.js";

export type CreditScore = {
  /** The day the score was reported, YYYY-MM-DD. */
  date: string;
  score: number;
  /** The household member the score belongs to. `name` is null for someone no longer in the household. */
  member: { id: string; name: string | null };
};

/** The signed-in member's own connection. Monarch does not report the other members' connections. */
export type CreditConnection = {
  onboardingStatus: string | null;
  onboardingError: string | null;
  /** "disabled" means tracking is off. Monarch's other values are passed on as they are. */
  trackingStatus: string | null;
};

export type CreditHistory = { connection: CreditConnection | null; scores: CreditScore[] };

const OPERATION = "Common_GetSpinwheelCreditScoreSnapshots";
const HISTORY = `query ${OPERATION} {
  myHousehold { id users { id name displayName } }
  spinwheelUser { id onboardingStatus onboardingErrorMessage creditScoreTrackingStatus }
  creditScoreSnapshots { reportedDate score user { id } } }`;

type Reply = {
  myHousehold?: { users?: { id: string; name: string | null; displayName: string | null }[] } | null;
  spinwheelUser?: {
    onboardingStatus: string | null;
    onboardingErrorMessage: string | null;
    creditScoreTrackingStatus: string | null;
  } | null;
  creditScoreSnapshots?: ({ reportedDate?: unknown; score?: unknown; user?: { id?: unknown } | null } | null)[] | null;
};

/** Every score Monarch holds for the household, oldest first. */
export async function creditHistory(client: ApiClient): Promise<CreditHistory> {
  return readCreditHistory(await client.graphql<Reply>(OPERATION, HISTORY));
}

/**
 * Check the reply before using it. A changed reply must stop the command, because
 * read loosely it would look like "no score yet". The errors never quote a score.
 */
export function readCreditHistory(data: Reply): CreditHistory {
  const users = data.myHousehold?.users;
  if (!Array.isArray(users)) throw unexpected("no household members in the reply");
  if (data.spinwheelUser === undefined) throw unexpected("no spinwheelUser in the reply");
  if (!Array.isArray(data.creditScoreSnapshots)) throw unexpected("no creditScoreSnapshots list in the reply");

  const names = new Map(users.map((u) => [u.id, u.displayName || u.name || null]));
  const scores = data.creditScoreSnapshots.map((s, i): CreditScore => {
    const date = typeof s?.reportedDate === "string" ? /^\d{4}-\d{2}-\d{2}/.exec(s.reportedDate)?.[0] : undefined;
    if (!date) throw unexpected(`score ${i + 1} has no readable date`);
    if (typeof s?.score !== "number") throw unexpected(`score ${i + 1} is not a number`);
    const id = s.user?.id;
    if (typeof id !== "string") throw unexpected(`score ${i + 1} names no household member`);
    return { date, score: s.score, member: { id, name: names.get(id) ?? null } };
  });
  scores.sort((a, b) => a.date.localeCompare(b.date));

  const c = data.spinwheelUser;
  return {
    connection: c && {
      onboardingStatus: c.onboardingStatus ?? null,
      onboardingError: c.onboardingErrorMessage ?? null,
      trackingStatus: c.creditScoreTrackingStatus ?? null,
    },
    scores,
  };
}

function unexpected(safeDetail: string): ApiError {
  return new ApiError({ status: 502, statusText: "Unexpected reply", operation: `GraphQL ${OPERATION}`, safeDetail });
}
