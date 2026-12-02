import type { Request, Response, NextFunction, RequestHandler } from "express";
import type { ZodType } from "zod";
import { sendError } from "./apiResponse.js";

export interface RequestValidationSchema {
  body?: ZodType;
  query?: ZodType;
  params?: ZodType;
  headers?: ZodType;
}

export interface ValidationErrorItem {
  field: string;
  message: string;
  location?: string;
}

export function formatZodIssues(
  issues: Array<{ path: (string | number | symbol)[]; message: string }>,
  location?: string
): ValidationErrorItem[] {
  return issues.map((issue) => ({
    field: issue.path.map(String).join(".") || "root",
    message: issue.message,
    ...(location ? { location } : {}),
  }));
}

export function validate(
  schemaOrOptions: ZodType | RequestValidationSchema
): RequestHandler {
  return async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      if ("safeParseAsync" in schemaOrOptions) {
        const result = await schemaOrOptions.safeParseAsync(req.body);
        if (!result.success) {
          sendError(res, {
            statusCode: 400,
            message: "Validation failed",
            errors: formatZodIssues(result.error.issues, "body"),
          });
          return;
        }

        req.body = result.data;
        next();
        return;
      }

      const targets: Array<keyof RequestValidationSchema> = ["body", "query", "params", "headers"];
      const allErrors: ValidationErrorItem[] = [];

      for (const target of targets) {
        const schema = schemaOrOptions[target];
        if (schema) {
          const result = await schema.safeParseAsync(req[target]);
          if (!result.success) {
            allErrors.push(...formatZodIssues(result.error.issues, target));
          } else {
            (req as unknown as Record<string, unknown>)[target] = result.data;
          }
        }
      }

      if (allErrors.length > 0) {
        sendError(res, {
          statusCode: 400,
          message: "Validation failed",
          errors: allErrors,
        });
        return;
      }

      next();
    } catch (error) {
      next(error);
    }
  };
}

export const validateBody = (schema: ZodType): RequestHandler => validate({ body: schema });
export const validateQuery = (schema: ZodType): RequestHandler => validate({ query: schema });
export const validateParams = (schema: ZodType): RequestHandler => validate({ params: schema });
export const validateRequest = validate;

export default validate;
