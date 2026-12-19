import { env } from "./config/env.js";
import { logger } from "./common/logging/logger.js";
import { closePrisma, getPrisma } from "./database/prisma-client.js";
import { createApp } from "./app.js";
async function startServer() {
    getPrisma();
    const app = createApp();
    const server = app.listen(env.port, () => {
        logger.info("pukurbondhu_backend_started", {
            port: env.port,
            nodeEnv: env.nodeEnv,
            timezone: env.appTimezone,
        });
    });
    server.headersTimeout = 15_000;
    server.requestTimeout = 30_000;
    const shutdown = async () => {
        server.close(async () => {
            await closePrisma();
            process.exit(0);
        });
    };
    process.on("SIGINT", () => void shutdown());
    process.on("SIGTERM", () => void shutdown());
}
void startServer();
//# sourceMappingURL=server.js.map