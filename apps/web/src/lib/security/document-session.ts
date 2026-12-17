import {
  createHmac,
  randomUUID,
  timingSafeEqual
} from "node:crypto";

const UUID =
  /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/;

const MAX_AGE = 30 * 24 * 60 * 60;

export function signSession(
  id: string,
  secret: Buffer,
  now = Math.floor(Date.now() / 1000)
): string {
  if (!UUID.test(id) || secret.length !== 32) {
    throw new Error("Invalid session configuration");
  }

  const payload = `${id}.${now + MAX_AGE}`;

  const signature = createHmac("sha256", secret)
    .update(payload)
    .digest("hex");

  return `${payload}.${signature}`;
}

export function verifySession(
  token: string | undefined,
  secret: Buffer,
  now = Math.floor(Date.now() / 1000)
): string | null {
  if (!token || token.length > 160 || secret.length !== 32) {
    return null;
  }

  const parts = token.split(".");

  if (parts.length !== 3) return null;

  const [id, expiry, signature] = parts;

  if (
    !UUID.test(id) ||
    !/^\d{1,12}$/.test(expiry) ||
    !/^[0-9a-f]{64}$/.test(signature)
  ) return null;

  const expires = Number(expiry);

  if (expires <= now || expires > now + MAX_AGE) {
    return null;
  }

  const expected = createHmac("sha256", secret)
    .update(`${id}.${expiry}`)
    .digest();

  if (!timingSafeEqual(expected, Buffer.from(signature, "hex"))) {
    return null;
  }

  return id;
}

export function newSession(): string {
  return randomUUID();
}
