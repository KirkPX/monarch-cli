// `monarch auth` manages the stored API key from a script. People should use
// `login`, which checks the key first. The token is never printed back in full.

import pc from "picocolors";
import { getCredentialStore, getCredentialStoreInfo, storeLabel } from "../../auth.js";
import { resolveConfig } from "../../config.js";
import { redact, UsageError } from "../../errors.js";
import { reporter } from "../output.js";

export type AuthOpts = {
  status?: boolean;
  login?: boolean;
  logout?: boolean;
  apiKey?: string;
  account?: string;
  json?: boolean;
};

/**
 * Dispatch `monarch auth`. `--status` is checked first, so
 * `auth --status --api-key x` reports and writes nothing. Explicit intent wins.
 */
export async function authCommand(opts: AuthOpts): Promise<void> {
  if (opts.status) return authStatus(opts);
  if (opts.logout) return authLogout(opts);
  if (opts.login || opts.apiKey) {
    return authLogin(opts.apiKey === "-" ? { ...opts, apiKey: await readKeyFromStdin() } : opts);
  }
  return authStatus(opts);
}

function authLogin(opts: AuthOpts): void {
  const apiKey = opts.apiKey || process.env.MONARCH_API_KEY;
  if (!apiKey) {
    throw new UsageError(
      "No API key given.",
      "Run `monarch login`, or pipe the key into `monarch auth --login --api-key -`."
    );
  }
  const { account } = resolveConfig({ account: opts.account });
  const store = getCredentialStore();
  const savedTo = store.setApiKey(account, apiKey) ?? store.kind;
  const r = reporter(opts);

  if (!store.persistent) {
    r.warn(
      pc.yellow(
        "Warning: this key will NOT persist after the process exits. " +
          "Use MONARCH_API_KEY for automation."
      )
    );
  }
  r.result(
    { saved: true, account, apiKey: redact(apiKey), credentialStore: savedTo, persistent: store.persistent },
    `Saved API key for account "${account}" (${redact(apiKey)}) in your ${storeLabel(savedTo)}.`
  );
}

/** `--api-key -` keeps the key out of shell history and the process list. */
async function readKeyFromStdin(stdin: NodeJS.ReadStream = process.stdin): Promise<string> {
  if (stdin.isTTY) {
    throw new UsageError(
      "--api-key - reads the key from standard input, but nothing is piped in.",
      "Pipe the key in, or run `monarch login`, which asks for it without showing it."
    );
  }
  let text = "";
  stdin.setEncoding("utf-8");
  for await (const chunk of stdin) text += chunk;
  const key = text.trim();
  if (!key) throw new UsageError("--api-key - read nothing from standard input.");
  return key;
}

function authLogout(opts: AuthOpts): void {
  const { account } = resolveConfig({ account: opts.account });
  getCredentialStore().deleteApiKey(account);
  reporter(opts).result(
    { cleared: true, account },
    `Cleared API key for account "${account}".`
  );
}

function authStatus(opts: AuthOpts): void {
  const cfg = resolveConfig({ account: opts.account });
  const store = getCredentialStoreInfo();
  const status = {
    account: cfg.account,
    baseUrl: cfg.baseUrl,
    authenticated: Boolean(cfg.apiKey),
    apiKey: cfg.apiKey ? redact(cfg.apiKey) : null,
    credentialStore: store.kind,
    persistent: store.persistent,
  };

  reporter(opts).result(
    status,
    [
      `Account:       ${status.account}`,
      `Base URL:      ${status.baseUrl}`,
      `Authenticated: ${status.authenticated ? "yes" : "no"}`,
      ...(status.apiKey ? [`API key:       ${status.apiKey}`] : []),
      `Store:         ${status.credentialStore} (persistent: ${status.persistent})`,
    ].join("\n")
  );
}
