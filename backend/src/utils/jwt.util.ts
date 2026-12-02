import jwt from "jsonwebtoken";
import type { CookieOptions } from "express";
import { env } from "../../config/env.config.js";

export interface TokenPayload {
  userId: string;
  email: string;
}

export interface ActionTokenPayload {
  userId: string;
  action: "verify-email" | "reset-password";
  email?: string | undefined;
}

export function generateAccessToken(payload: TokenPayload): string {
  return jwt.sign(payload, env.JWT_ACCESS_SECRET as jwt.Secret, {
    expiresIn: env.JWT_ACCESS_EXPIRES_IN as any,
  });
}

export function generateRefreshToken(payload: TokenPayload): string {
  return jwt.sign(payload, env.JWT_REFRESH_SECRET as jwt.Secret, {
    expiresIn: env.JWT_REFRESH_EXPIRES_IN as any,
  });
}

export function generateActionToken(
  payload: ActionTokenPayload,
  expiresIn: string | number = "1h"
): string {
  return jwt.sign(payload, env.JWT_ACCESS_SECRET as jwt.Secret, {
    expiresIn: expiresIn as any,
  });
}

export function verifyAccessToken(token: string): TokenPayload {
  return jwt.verify(token, env.JWT_ACCESS_SECRET as jwt.Secret) as TokenPayload;
}

export function verifyRefreshToken(token: string): TokenPayload {
  return jwt.verify(token, env.JWT_REFRESH_SECRET as jwt.Secret) as TokenPayload;
}

export function verifyActionToken(
  token: string,
  expectedAction: ActionTokenPayload["action"]
): ActionTokenPayload {
  const payload = jwt.verify(token, env.JWT_ACCESS_SECRET as jwt.Secret) as ActionTokenPayload;
  if (payload.action !== expectedAction) {
    throw new Error(`Invalid action token: expected ${expectedAction}`);
  }
  return payload;
}

export function generateAuthTokens(payload: TokenPayload): {
  accessToken: string;
  refreshToken: string;
} {
  return {
    accessToken: generateAccessToken(payload),
    refreshToken: generateRefreshToken(payload),
  };
}

export const REFRESH_TOKEN_COOKIE_NAME = "refreshToken";

export const refreshTokenCookieOptions: CookieOptions = {
  httpOnly: true,
  secure: env.NODE_ENV === "production",
  sameSite: "lax",
  path: "/",
  maxAge: 7 * 24 * 60 * 60 * 1000,
};

export const clearRefreshTokenCookieOptions: CookieOptions = {
  httpOnly: true,
  secure: env.NODE_ENV === "production",
  sameSite: "lax",
  path: "/",
  expires: new Date(0),
};
