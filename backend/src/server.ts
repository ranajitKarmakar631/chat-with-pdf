import { app } from "./app.js";
import { env } from "../config/env.config.js";
import { pool } from "./database/db.js";
import { storageService } from "../utils/storage/index.js";

async function startServer(): Promise<void> {
  try {
    await storageService.ensureBucketExists().catch((storageErr) => {
      console.warn("Storage initialization warning:", storageErr instanceof Error ? storageErr.message : storageErr);
    });

    const server = app.listen(env.PORT, env.HOST, () => {
      console.log(`Server listening on http://${env.HOST}:${env.PORT}`);
    });

    const shutdown = async (signal: string) => {
      console.log(`Received ${signal}, shutting down gracefully...`);
      server.close(async () => {
        try {
          await pool.end();
          console.log("Database connection pool closed.");
          process.exit(0);
        } catch (poolErr) {
          console.error("Error closing pool:", poolErr);
          process.exit(1);
        }
      });

      setTimeout(() => {
        console.error("Forcing shutdown after timeout.");
        process.exit(1);
      }, 10000).unref();
    };

    process.on("SIGTERM", () => shutdown("SIGTERM"));
    process.on("SIGINT", () => shutdown("SIGINT"));
  } catch (error) {
    console.error("Failed to start server:", error);
    process.exit(1);
  }
}

startServer();
