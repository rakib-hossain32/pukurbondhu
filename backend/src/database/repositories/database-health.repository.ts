import { getPrisma } from "../prisma-client.js";

export interface DatabaseProbeResult {
  ok: boolean;
  latencyMs: number | null;
  error: string | null;
}

export class DatabaseHealthRepository {
  async ping(): Promise<void> {
    await getPrisma().$queryRaw`SELECT 1`;
  }

  async probe(timeoutMs: number): Promise<DatabaseProbeResult> {
    const start = process.hrtime.bigint();
    let timer: NodeJS.Timeout | undefined;

    try {
      await Promise.race([
        getPrisma().$queryRaw`SELECT 1`,
        new Promise<never>((_resolve, reject) => {
          timer = setTimeout(
            () => reject(new Error("Database health probe timed out.")),
            timeoutMs
          );
        }),
      ]);
      const latencyMs = Math.max(
        1,
        Math.round(Number(process.hrtime.bigint() - start) / 1_000_000)
      );
      return { ok: true, latencyMs, error: null };
    } catch (err) {
      return {
        ok: false,
        latencyMs: null,
        error:
          err instanceof Error ? err.message : "Database health probe failed.",
      };
    } finally {
      if (timer) {
        clearTimeout(timer);
      }
    }
  }
}

export const databaseHealthRepository = new DatabaseHealthRepository();
