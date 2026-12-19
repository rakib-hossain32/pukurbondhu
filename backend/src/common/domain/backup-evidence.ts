export type BackupVerificationStatus =
  | "VERIFIED"
  | "UNVERIFIED"
  | "FAILED"
  | "NOT_CONFIGURED";

export interface BackupEvidenceRecord {
  status: string;
  provider: string;
  sizeBytes: bigint | number | null;
  checksumSha256: string | null;
  completedAt: Date | null;
}

export interface BackupEvidenceEvaluation {
  status: BackupVerificationStatus;
  verified: boolean;
  reasons: string[];
}

const CHECKSUM_PATTERN = /^[0-9a-f]{64}$/i;
const NON_EXECUTING_PROVIDERS = new Set([
  "",
  "NONE",
  "UNIMPLEMENTED",
  "RECORD_ONLY",
]);

/**
 * A recorded VERIFIED status is never trusted on its own. Verification requires
 * a real provider, positive size, SHA-256 checksum and completion timestamp.
 */
export function evaluateBackupEvidence(
  record: BackupEvidenceRecord
): BackupEvidenceEvaluation {
  if (record.status === "NOT_CONFIGURED") {
    return {
      status: "NOT_CONFIGURED",
      verified: false,
      reasons: ["Backup provider is not configured; no backup was created."],
    };
  }

  if (record.status !== "VERIFIED") {
    return {
      status: "FAILED",
      verified: false,
      reasons: ["The recorded backup did not complete successfully."],
    };
  }

  const reasons: string[] = [];
  const provider = record.provider.trim().toUpperCase();
  if (!provider || NON_EXECUTING_PROVIDERS.has(provider)) {
    reasons.push("A real backup provider must be recorded.");
  }

  const size =
    typeof record.sizeBytes === "bigint"
      ? record.sizeBytes
      : record.sizeBytes === null
        ? null
        : BigInt(Math.trunc(record.sizeBytes));
  if (size === null || size <= 0n) {
    reasons.push("A positive backup size is required.");
  }

  if (!record.checksumSha256 || !CHECKSUM_PATTERN.test(record.checksumSha256)) {
    reasons.push("A SHA-256 checksum (64 hex characters) is required.");
  }

  if (!record.completedAt) {
    reasons.push("A completion timestamp is required.");
  }

  if (reasons.length > 0) {
    return { status: "UNVERIFIED", verified: false, reasons };
  }

  return { status: "VERIFIED", verified: true, reasons: [] };
}
