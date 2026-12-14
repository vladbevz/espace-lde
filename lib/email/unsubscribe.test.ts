import { describe, expect, it } from "vitest";
import { unsubscribeToken, verifyUnsubscribeToken } from "./unsubscribe";

describe("unsubscribe tokens", () => {
  const key = "test-key";
  it("accepts the token made for the client and rejects others", () => {
    const t = unsubscribeToken("client-1", key);
    expect(verifyUnsubscribeToken("client-1", t, key)).toBe(true);
    expect(verifyUnsubscribeToken("client-2", t, key)).toBe(false);
    expect(verifyUnsubscribeToken("client-1", t.slice(0, -1) + "x", key)).toBe(false);
    expect(verifyUnsubscribeToken("client-1", t, "other-key")).toBe(false);
  });
});
