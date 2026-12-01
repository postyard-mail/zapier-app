import { createHash, randomUUID } from "node:crypto";

/**
 * The `Idempotency-Key` of a send. Zapier gives an action no ID of its run, so the user maps a value
 * that is different for each run. A replay of the run maps the same value, gets the same key, and
 * Postyard does not send again. The mailbox, recipients and subject are part of the key, so that two
 * Send Email steps of one run, or of two Zaps with the same trigger, do not collide. The body is not:
 * a replay whose body changed is refused by the API instead of sent twice.
 */
export function idempotencyKey(
  uniqueValue: string,
  mailboxId: string,
  mail: { to: string[]; cc: string[]; bcc: string[]; subject: string },
  isTest: boolean,
): string {
  // Each click on "Test step" is meant to send.
  const value = isTest ? randomUUID() : uniqueValue;
  const parts = [value, mailboxId, mail.to, mail.cc, mail.bcc, mail.subject];
  return `zapier-${createHash("sha256").update(JSON.stringify(parts)).digest("hex")}`;
}
