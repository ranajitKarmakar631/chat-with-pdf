import express from "express";
import type { Express, Request, Response, NextFunction } from "express";
import helmet from "helmet";
import cors from "cors";
import cookieParser from "cookie-parser";
import { env } from "../config/env.config.js";
import { errorHandler } from "../utils/middleware/error.middleware.js";
import { AppError } from "../utils/helper/appError.js";
import authRouter from "./auth/auth.router.js";
import uploadRouter from "./upload/upload.router.js";
import documentRouter from "./documents/document.router.js";
import chatRouter from "./chat/chat.router.js";
import messageRouter from "./messages/message.router.js";

export function createApp(): Express {
  const app = express();

  app.use(helmet());
  app.use(
    cors({
      origin: true,
      credentials: true,
      methods: ["GET", "POST", "PUT", "PATCH", "DELETE", "OPTIONS"],
      allowedHeaders: ["Content-Type", "Authorization", "X-Requested-With"],
    })
  );
  app.use(cookieParser());
  app.use(express.json({ limit: "50mb" }));
  app.use(express.urlencoded({ extended: true, limit: "50mb" }));

  app.get("/health", (_req: Request, res: Response) => {
    res.status(200).json({
      status: "ok",
      uptime: process.uptime(),
      timestamp: new Date().toISOString(),
    });
  });

  app.use("/api/auth", authRouter);
  app.use("/api/upload", uploadRouter);
  app.use("/api/documents", documentRouter);
  app.use("/api/chat", chatRouter);
  app.use("/api/messages", messageRouter);

  app.use("/auth", authRouter);
  app.use("/upload", uploadRouter);
  app.use("/documents", documentRouter);
  app.use("/chat", chatRouter);
  app.use("/messages", messageRouter);
  app.use("/", authRouter);

  app.use((_req: Request, _res: Response, next: NextFunction) => {
    next(AppError.notFound("The requested endpoint does not exist"));
  });

  app.use(errorHandler);

  return app;
}

export const app = createApp();
export default app;
