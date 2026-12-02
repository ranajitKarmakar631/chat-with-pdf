import type { Request, Response, NextFunction, ErrorRequestHandler } from "express";
import { ZodError } from "zod";
import { AppError } from "../helper/appError.js";
import { sendError } from "../helper/apiResponse.js";

export const errorHandler: ErrorRequestHandler = (
  err: unknown,
  _req: Request,
  res: Response,
  _next: NextFunction
): void => {
  if (err instanceof AppError) {
    sendError(res, {
      statusCode: err.statusCode,
      message: err.message,
      errors: err.errors,
      stack: err.stack,
    });
    return;
  }

  if (err instanceof ZodError) {
    sendError(res, {
      statusCode: 400,
      message: "Validation failed",
      errors: err.format(),
      stack: err.stack,
    });
    return;
  }

  const errorObj = err as Error & { statusCode?: number; errors?: unknown };
  const statusCode = typeof errorObj.statusCode === "number" ? errorObj.statusCode : 500;
  const message = errorObj.message || "An unexpected error occurred";

  sendError(res, {
    statusCode,
    message,
    errors: errorObj.errors,
    stack: errorObj.stack,
  });
};

export default errorHandler;
