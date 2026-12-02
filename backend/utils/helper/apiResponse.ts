import type { Request, Response } from "express";

export interface PaginationMeta {
  page: number;
  limit: number;
  total: number;
  totalPages: number;
  hasNextPage: boolean;
  hasPrevPage: boolean;
}

export interface ApiSuccessResponse<T = unknown> {
  success: true;
  statusCode: number;
  message: string;
  data: T;
  meta?: PaginationMeta | Record<string, unknown> | undefined;
  timestamp: string;
}

export interface ApiErrorResponse {
  success: false;
  statusCode: number;
  message: string;
  errors?: unknown;
  stack?: string | undefined;
  timestamp: string;
}

export type ApiResponse<T = unknown> = ApiSuccessResponse<T> | ApiErrorResponse;

export interface SuccessOptions<T> {
  statusCode?: number | undefined;
  message?: string | undefined;
  data: T;
  meta?: PaginationMeta | Record<string, unknown> | undefined;
}

export interface ErrorOptions {
  statusCode?: number | undefined;
  message?: string | undefined;
  errors?: unknown;
  stack?: string | undefined;
}

export function sendSuccess<T>(
  res: Response,
  { statusCode = 200, message = "Success", data, meta }: SuccessOptions<T>
): Response<ApiSuccessResponse<T>> {
  const payload: ApiSuccessResponse<T> = {
    success: true,
    statusCode,
    message,
    data,
    ...(meta !== undefined ? { meta } : {}),
    timestamp: new Date().toISOString(),
  };

  return res.status(statusCode).json(payload);
}

export function sendCreated<T>(
  res: Response,
  options: Omit<SuccessOptions<T>, "statusCode">
): Response<ApiSuccessResponse<T>> {
  return sendSuccess(res, { ...options, statusCode: 201 });
}

export function sendNoContent(res: Response): Response {
  return res.status(204).send();
}

export function sendError(
  res: Response,
  { statusCode = 500, message = "Internal Server Error", errors, stack }: ErrorOptions
): Response<ApiErrorResponse> {
  const payload: ApiErrorResponse = {
    success: false,
    statusCode,
    message,
    ...(errors !== undefined ? { errors } : {}),
    ...(process.env.NODE_ENV === "development" && stack ? { stack } : {}),
    timestamp: new Date().toISOString(),
  };

  return res.status(statusCode).json(payload);
}

export interface AuthUser {
  id: string;
  email: string;
  displayName?: string | null | undefined;
}

export interface AuthenticatedRequest<
  TBody = any,
  TParams = any,
  TQuery = any
> extends Request<TParams, any, TBody, TQuery> {
  user?: AuthUser | undefined;
}

export interface PaginationQuery {
  page?: string | number | undefined;
  limit?: string | number | undefined;
  search?: string | undefined;
  sortBy?: string | undefined;
  sortOrder?: "asc" | "desc" | undefined;
}
