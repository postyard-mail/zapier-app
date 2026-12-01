import { createHmac, timingSafeEqual } from "node:crypto";

/**
 * Deliveries older or newer than this are refused (replay protection). Postyard's guide says 5 minutes,
 * but Zapier answers a delivery first and runs the trigger later: after a throttled error, or when it
 * holds or repeats a run, more than once. Postyard does not send the delivery again, so refusing it
 * would lose the email. A replay within this time can only start the Zap again with the same message:
 * the body is signed, and the message is read from the API.
 */
export const TOLERANCE_SECONDS = 30 * 60;

export interface Delivery {
  secret: string;
  id: string | undefined;
  timestamp: string | undefined;
  /** Space-separated `v1,<base64>` values: two while a rotated secret is still valid. */
  signatures: string | undefined;
  /** As received, before any parsing. */
  rawBody: string;
  nowSeconds: number;
}

/** Standard Webhooks (https://www.standardwebhooks.com): HMAC-SHA256 over `id.timestamp.body`. */
export function isValidDelivery({ secret, id, timestamp, signatures, rawBody, nowSeconds }: Delivery): boolean {
  if (!id || !timestamp || !signatures || !secret.startsWith("whsec_")) return false;
  if (!/^\d{1,15}$/.test(timestamp)) return false;
  if (Math.abs(nowSeconds - Number(timestamp)) > TOLERANCE_SECONDS) return false;

  const key = Buffer.from(secret.slice("whsec_".length), "base64");
  // An empty key would accept signatures anyone can make.
  if (key.length === 0) return false;
  const expected = createHmac("sha256", key).update(`${id}.${timestamp}.${rawBody}`).digest();

  let valid = false;
  for (const candidate of signatures.split(" ")) {
    if (!candidate.startsWith("v1,")) continue;
    const received = Buffer.from(candidate.slice("v1,".length), "base64");
    if (received.length === expected.length && timingSafeEqual(received, expected)) valid = true;
  }
  return valid;
}
