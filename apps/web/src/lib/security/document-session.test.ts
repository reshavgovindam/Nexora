import { describe, expect, it } from "vitest";
import { randomBytes } from "node:crypto";
import {
  newSession,
  signSession,
  verifySession
} from "./document-session";

describe("Document session security", () => {
  const secret = randomBytes(32);
  const id = newSession();
  const now = 1800000000;

  it("accepts a valid signed session", () => {
    expect(
      verifySession(signSession(id, secret, now), secret, now)
    ).toBe(id);
  });

  it("rejects an unsigned session ID", () => {
    expect(verifySession(id, secret, now)).toBeNull();
  });

  it("rejects a modified session ID", () => {
    const token = signSession(id, secret, now);
    expect(
      verifySession(token.replace(id, newSession()), secret, now)
    ).toBeNull();
  });

  it("rejects a different signing key", () => {
    expect(
      verifySession(
        signSession(id, secret, now),
        randomBytes(32),
        now
      )
    ).toBeNull();
  });

  it("rejects an expired session", () => {
    expect(
      verifySession(
        signSession(id, secret, now),
        secret,
        now + 2592000
      )
    ).toBeNull();
  });

  it("rejects a modified expiration", () => {
    const token = signSession(id, secret, now);
    const [session, expiry, signature] = token.split(".");
    expect(
      verifySession(
        `${session}.${Number(expiry) + 1}.${signature}`,
        secret,
        now
      )
    ).toBeNull();
  });

  it("rejects malformed tokens", () => {
    for (const token of ["", "abc", "a.b.c", "x".repeat(500)]) {
      expect(verifySession(token, secret, now)).toBeNull();
    }
  });

  it("rejects missing cookies", () => {
    expect(verifySession(undefined, secret, now)).toBeNull();
  });

  it("generates distinct session identifiers", () => {
    expect(newSession()).not.toBe(newSession());
  });

  it("rejects invalid signing keys", () => {
    expect(() => signSession(id, Buffer.alloc(8), now)).toThrow();
  });
});
