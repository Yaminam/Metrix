import { createHash, timingSafeEqual } from "node:crypto";

/**
 * Constant-time check of an `Authorization: Bearer <secret>` header. Both sides
 * are hashed first so the comparison takes the same time whatever the lengths.
 * Fails closed when the secret is unset or the header is missing.
 */
export function verifyBearerSecret(header: string | null | undefined, secret: string | undefined): boolean {
  if (!secret || !header) return false;
  const a = createHash("sha256").update(header).digest();
  const b = createHash("sha256").update(`Bearer ${secret}`).digest();
  return timingSafeEqual(a, b);
}
