export interface SyncPushResultItemDto {
  clientMutationId: string;
  status: "APPLIED" | "CONFLICT" | "FAILED";
  serverEntityId?: string;
  cursor?: string;
  conflictReason?: string;
  error?: string;
}

export interface SyncPullResponseDto {
  farmId: string;
  role: string;
  nextCursor: string;
  changes: {
    ponds: unknown[];
    cycles: unknown[];
    feedLogs: unknown[];
    expenses: unknown[];
    sales: unknown[];
  };
}
