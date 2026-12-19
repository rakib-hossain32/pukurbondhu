import crypto from "node:crypto";

export const SUPPORT_TICKET_NUMBER_PREFIX = "TCK-";
const RANDOM_HEX_LENGTH = 8;

/**
 * Generates a collision-resistant ticket number: TCK-YYYYMMDD-XXXXXXXX.
 * The 32-bit cryptographic suffix is combined with retry-on-unique-conflict
 * at the repository/service boundary.
 */
export function generateSupportTicketNumber(
  now: Date = new Date(),
  randomHex: () => string = () => crypto.randomBytes(4).toString("hex")
): string {
  const datePart = now.toISOString().slice(0, 10).replace(/-/g, "");
  const normalized = randomHex().replace(/[^a-fA-F0-9]/g, "").toUpperCase();
  const randomPart = normalized
    .padEnd(RANDOM_HEX_LENGTH, "0")
    .slice(0, RANDOM_HEX_LENGTH);
  return `${SUPPORT_TICKET_NUMBER_PREFIX}${datePart}-${randomPart}`;
}
