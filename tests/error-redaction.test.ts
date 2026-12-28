import { describe, expect, it } from "vitest";
import { safeErrorMessage } from "../src/errors.js";

describe("safeErrorMessage removes credentials", () => {
  it.each([
    "https://user:s3cretvalue@host/x",
    "Authorization: Bearer s3cretvalue",
    "GET /x?api_key=s3cretvalue&a=1",
    "refresh_token=s3cretvalue",
    "token eyJhbGciOiJI.s3cretvalue.sig",
  ])("%s", (text) => {
    expect(safeErrorMessage(text)).not.toContain("s3cretvalue");
  });

  it("leaves ordinary text alone", () => {
    expect(safeErrorMessage("Item 12 not found: basic plan")).toBe("Item 12 not found: basic plan");
  });
});
