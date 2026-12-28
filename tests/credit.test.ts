// Credit score history. The scores and members here are made up.

import { spawn } from "node:child_process";
import { mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { afterEach, describe, expect, it } from "vitest";
import { explain } from "../src/cli/commands/credit.js";
import { isMutation } from "../src/client.js";
import { byOperation, startStub, type Stub } from "./stub.js";

const dist = path.resolve(import.meta.dirname ?? ".", "../dist/index.js");
const OP = "Common_GetSpinwheelCreditScoreSnapshots";
let stub: Stub | undefined;
afterEach(async () => {
  await stub?.close();
  stub = undefined;
});

function run(args: string[]): Promise<{ code: number | null; stdout: string; stderr: string }> {
  return new Promise((resolve, reject) => {
    const child = spawn(process.execPath, [dist, "--json", ...args], {
      env: {
        ...process.env,
        MONARCH_API_KEY: "test-token",
        MONARCH_BASE_URL: stub!.url,
        MONARCH_CLI_CONFIG_FILE: path.join(mkdtempSync(path.join(tmpdir(), "monarch credit ü ")), "config.json"),
      },
      stdio: ["ignore", "pipe", "pipe"],
    });
    let stdout = "";
    let stderr = "";
    child.stdout.on("data", (c) => (stdout += c));
    child.stderr.on("data", (c) => (stderr += c));
    child.on("error", reject);
    child.on("close", (code) => resolve({ code, stdout, stderr }));
  });
}

const connected = { id: "sw1", onboardingStatus: "active", onboardingErrorMessage: null, creditScoreTrackingStatus: "enabled" };
const snap = (reportedDate: unknown, score: unknown, id = "u1") => ({ reportedDate, score, user: { id } });
const reply = (over: Record<string, unknown> = {}) => ({
  myHousehold: { id: "h1", users: [{ id: "u1", name: "Member One", displayName: "One" }, { id: "u2", name: "Member Two", displayName: "" }] },
  spinwheelUser: connected,
  creditScoreSnapshots: [],
  ...over,
});

async function history(data: unknown, ...args: string[]) {
  stub = await startStub(byOperation({ [OP]: data }));
  const out = await run(["credit", "history", ...args]);
  return { ...out, json: out.stdout ? JSON.parse(out.stdout) : null };
}

describe("credit history", () => {
  const three = reply({ creditScoreSnapshots: [snap("2026-03-01", 503), snap("2026-01-01", 501), snap("2026-02-01T00:00:00Z", 502, "u2")] });

  it("lists scores oldest first with the member's name, and sends one read", async () => {
    const { code, json } = await history(three);
    expect(code).toBe(0);
    expect(json).toEqual({
      connection: { onboardingStatus: "active", onboardingError: null, trackingStatus: "enabled" },
      count: 3,
      scores: [
        { date: "2026-01-01", score: 501, member: { id: "u1", name: "One" } },
        { date: "2026-02-01", score: 502, member: { id: "u2", name: "Member Two" } },
        { date: "2026-03-01", score: 503, member: { id: "u1", name: "One" } },
      ],
      message: null,
    });
    expect(stub!.calls).toHaveLength(1);
    expect(isMutation(String(stub!.calls[0]!.body.query))).toBe(false);
  });

  it("keeps the range asked for, ends included, and says when it holds none", async () => {
    const { json } = await history(three, "--start", "2026-02-01", "--end", "2026-03-01");
    expect(json.scores.map((s: { score: number }) => s.score)).toEqual([502, 503]);
    const none = JSON.parse((await run(["credit", "history", "--start", "2027-01-01"])).stdout);
    expect(none).toMatchObject({ count: 0, message: expect.stringContaining("holds 3, from 2026-01-01 to 2026-03-01") });
  });

  it("keeps a score whose member left the household", async () => {
    const { json } = await history(reply({ creditScoreSnapshots: [snap("2026-01-01", 501, "gone")] }));
    expect(json.scores[0].member).toEqual({ id: "gone", name: null });
  });

  it("succeeds with a reason when tracking is off", async () => {
    const { code, json } = await history(reply({ spinwheelUser: { ...connected, creditScoreTrackingStatus: "disabled" } }));
    expect(code).toBe(0);
    expect(json).toMatchObject({ count: 0, scores: [], message: expect.stringContaining("tracking is off") });
  });

  it("succeeds with a reason when nothing is connected", async () => {
    const { code, json } = await history(reply({ spinwheelUser: null }));
    expect(code).toBe(0);
    expect(json).toMatchObject({ connection: null, count: 0, message: expect.stringContaining("No credit score is connected") });
  });

  it.each([
    ["no list of scores", { creditScoreSnapshots: null }],
    ["no connection field", { spinwheelUser: undefined }],
    ["no household", { myHousehold: null }],
    ["a date it cannot read", { creditScoreSnapshots: [snap("March", 501)] }],
    ["a score that is not a number", { creditScoreSnapshots: [snap("2026-01-01", "501")] }],
    ["a score with no member", { creditScoreSnapshots: [{ reportedDate: "2026-01-01", score: 501, user: null }] }],
  ])("fails on a reply with %s, and quotes no score", async (_name, over) => {
    const { code, stdout, stderr } = await history(reply(over));
    expect(code).toBe(1);
    expect(stdout).toBe("");
    expect(JSON.parse(stderr).message).toContain("Unexpected reply");
    expect(stderr).not.toContain("501");
  });
});

describe("the message beside the scores", () => {
  const c = { onboardingStatus: "active", onboardingError: null, trackingStatus: "enabled" };
  const score = { date: "2026-01-01", score: 501, member: { id: "u1", name: "One" } };

  it("gives Monarch's own reason, and an unknown status as it came", () => {
    expect(explain({ connection: { ...c, onboardingError: "identity not matched" }, scores: [] }, 0)).toContain("identity not matched");
    expect(explain({ connection: { ...c, trackingStatus: "pending" }, scores: [] }, 0)).toContain('"pending"');
  });

  it("says when old scores exist but tracking is off", () => {
    expect(explain({ connection: { ...c, trackingStatus: "disabled" }, scores: [score] }, 1)).toContain("no new scores");
    expect(explain({ connection: c, scores: [score] }, 1)).toBeNull();
  });
});
