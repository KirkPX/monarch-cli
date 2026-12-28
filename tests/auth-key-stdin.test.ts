import { spawn } from "node:child_process";
import { mkdtempSync, readFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { describe, expect, it } from "vitest";

const dist = path.resolve(import.meta.dirname ?? ".", "../dist/index.js");
const KEY = "piped-key-0123456789";

function run(input: string) {
  const file = path.join(mkdtempSync(path.join(tmpdir(), "key clé ")), "credentials.json");
  const env = {
    ...process.env,
    MONARCH_CLI_CREDENTIAL_STORE: "file",
    MONARCH_CLI_CREDENTIALS_FILE: file,
  };
  return new Promise<{ code: number | null; stdout: string; stderr: string; file: string }>((done) => {
    const child = spawn(process.execPath, [dist, "--json", "auth", "--login", "--api-key", "-"], { env });
    let stdout = "";
    let stderr = "";
    child.stdout.on("data", (chunk) => (stdout += chunk));
    child.stderr.on("data", (chunk) => (stderr += chunk));
    child.on("close", (code) => done({ code, stdout, stderr, file }));
    child.stdin.end(input);
  });
}

// A key typed as an option stays in shell history and shows in the process list.
describe("auth --api-key -", () => {
  it("saves the key from standard input, and never prints it", async () => {
    const { code, stdout, stderr, file } = await run(`${KEY}\r\n`);
    expect(stderr).toBe("");
    expect(code).toBe(0);
    expect(JSON.parse(stdout)).toMatchObject({ saved: true });
    expect(stdout).not.toContain(KEY);
    expect(readFileSync(file, "utf-8")).toContain(KEY);
  });

  it("refuses an empty standard input", async () => {
    const { code, stderr } = await run("");
    expect(code).toBe(1);
    expect(JSON.parse(stderr).message).toContain("read nothing");
  });
});
