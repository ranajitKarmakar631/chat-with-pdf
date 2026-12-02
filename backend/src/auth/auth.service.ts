import { pool } from "../database/db.js";
import { hashPassword, verifyPassword } from "../utils/password.util.js";
import {
  generateAuthTokens,
  verifyRefreshToken,
  generateActionToken,
  verifyActionToken,
} from "../utils/jwt.util.js";
import { AppError } from "../../utils/helper/appError.js";
import type {
  RegisterDto,
  LoginDto,
  ChangePasswordDto,
  ResetPasswordDto,
  UserResponseDto,
  AuthTokensDto,
} from "./auth.dto.js";

export interface DatabaseUser {
  id: string;
  email: string;
  display_name: string | null;
  password_hash: string | null;
  refresh_token: string | null;
  email_verified_at: Date | null;
  created_at: Date;
  updated_at: Date;
}

export class AuthService {
  async register(dto: RegisterDto): Promise<{ user: UserResponseDto; tokens: AuthTokensDto }> {
    const normalizedEmail = dto.email.trim().toLowerCase();

    const existingUser = await pool.query<{ id: string }>(
      "SELECT id FROM users WHERE lower(email) = lower($1) LIMIT 1",
      [normalizedEmail]
    );

    if ((existingUser.rowCount ?? 0) > 0) {
      throw AppError.conflict("User with this email already exists");
    }

    const hashedPassword = await hashPassword(dto.password);

    const insertResult = await pool.query<DatabaseUser>(
      `INSERT INTO users (email, password_hash, display_name)
       VALUES ($1, $2, $3)
       RETURNING id, email, display_name, refresh_token, email_verified_at, created_at, updated_at`,
      [normalizedEmail, hashedPassword, dto.displayName ?? null]
    );

    const newUser = insertResult.rows[0];
    if (!newUser) {
      throw AppError.internal("Failed to create user record");
    }

    const user: UserResponseDto = {
      id: newUser.id,
      email: newUser.email,
      displayName: newUser.display_name,
      emailVerifiedAt: newUser.email_verified_at,
      createdAt: newUser.created_at,
      updatedAt: newUser.updated_at,
    };

    const tokens = generateAuthTokens({ userId: user.id, email: user.email });

    await pool.query(
      "UPDATE users SET refresh_token = $1, updated_at = NOW() WHERE id = $2",
      [tokens.refreshToken, user.id]
    );

    return { user, tokens };
  }

  async login(dto: LoginDto): Promise<{ user: UserResponseDto; tokens: AuthTokensDto }> {
    const normalizedEmail = dto.email.trim().toLowerCase();

    const userResult = await pool.query<DatabaseUser>(
      `SELECT id, email, display_name, password_hash, refresh_token, email_verified_at, created_at, updated_at
       FROM users
       WHERE lower(email) = lower($1)
       LIMIT 1`,
      [normalizedEmail]
    );

    const dbUser = userResult.rows[0];
    if (!dbUser || !dbUser.password_hash) {
      throw AppError.unauthorized("Invalid email or password");
    }

    const isValidPassword = await verifyPassword(dto.password, dbUser.password_hash);
    if (!isValidPassword) {
      throw AppError.unauthorized("Invalid email or password");
    }

    const user: UserResponseDto = {
      id: dbUser.id,
      email: dbUser.email,
      displayName: dbUser.display_name,
      emailVerifiedAt: dbUser.email_verified_at,
      createdAt: dbUser.created_at,
      updatedAt: dbUser.updated_at,
    };

    const tokens = generateAuthTokens({ userId: user.id, email: user.email });

    await pool.query(
      "UPDATE users SET refresh_token = $1, updated_at = NOW() WHERE id = $2",
      [tokens.refreshToken, user.id]
    );

    return { user, tokens };
  }

  async refresh(refreshToken: string): Promise<AuthTokensDto> {
    if (!refreshToken) {
      throw AppError.unauthorized("Refresh token is required");
    }

    let payload: { userId: string; email: string };
    try {
      payload = verifyRefreshToken(refreshToken);
    } catch {
      throw AppError.unauthorized("Invalid or expired refresh token");
    }

    const userResult = await pool.query<DatabaseUser>(
      "SELECT id, email, refresh_token FROM users WHERE id = $1 LIMIT 1",
      [payload.userId]
    );

    const dbUser = userResult.rows[0];
    if (!dbUser) {
      throw AppError.unauthorized("User account no longer exists");
    }

    if (!dbUser.refresh_token || dbUser.refresh_token !== refreshToken) {
      await pool.query("UPDATE users SET refresh_token = NULL WHERE id = $1", [dbUser.id]);
      throw AppError.unauthorized("Invalid or revoked refresh token. Please log in again.");
    }

    const newTokens = generateAuthTokens({ userId: dbUser.id, email: dbUser.email });

    await pool.query(
      "UPDATE users SET refresh_token = $1, updated_at = NOW() WHERE id = $2",
      [newTokens.refreshToken, dbUser.id]
    );

    return newTokens;
  }

  async logout(refreshToken?: string, userId?: string): Promise<void> {
    if (userId) {
      await pool.query("UPDATE users SET refresh_token = NULL, updated_at = NOW() WHERE id = $1", [
        userId,
      ]);
      return;
    }

    if (refreshToken) {
      await pool.query(
        "UPDATE users SET refresh_token = NULL, updated_at = NOW() WHERE refresh_token = $1",
        [refreshToken]
      );
    }
  }

  async getMe(userId: string): Promise<UserResponseDto> {
    const userResult = await pool.query<DatabaseUser>(
      `SELECT id, email, display_name, email_verified_at, created_at, updated_at
       FROM users
       WHERE id = $1
       LIMIT 1`,
      [userId]
    );

    const dbUser = userResult.rows[0];
    if (!dbUser) {
      throw AppError.notFound("User not found");
    }

    return {
      id: dbUser.id,
      email: dbUser.email,
      displayName: dbUser.display_name,
      emailVerifiedAt: dbUser.email_verified_at,
      createdAt: dbUser.created_at,
      updatedAt: dbUser.updated_at,
    };
  }

  async changePassword(userId: string, dto: ChangePasswordDto): Promise<void> {
    const userResult = await pool.query<{ id: string; password_hash: string | null }>(
      "SELECT id, password_hash FROM users WHERE id = $1 LIMIT 1",
      [userId]
    );

    const user = userResult.rows[0];
    if (!user || !user.password_hash) {
      throw AppError.notFound("User not found");
    }

    const isMatch = await verifyPassword(dto.oldPassword, user.password_hash);
    if (!isMatch) {
      throw AppError.badRequest("Current password does not match");
    }

    const newHashedPassword = await hashPassword(dto.newPassword);

    await pool.query(
      "UPDATE users SET password_hash = $1, refresh_token = NULL, updated_at = NOW() WHERE id = $2",
      [newHashedPassword, userId]
    );
  }

  async resetPassword(dto: ResetPasswordDto): Promise<void> {
    let payload: { userId: string; action: "verify-email" | "reset-password" };
    try {
      payload = verifyActionToken(dto.token, "reset-password");
    } catch {
      throw AppError.badRequest("Invalid or expired password reset token");
    }

    const newHashedPassword = await hashPassword(dto.newPassword);

    const updateResult = await pool.query(
      "UPDATE users SET password_hash = $1, refresh_token = NULL, updated_at = NOW() WHERE id = $2 RETURNING id",
      [newHashedPassword, payload.userId]
    );

    if (updateResult.rowCount === 0) {
      throw AppError.notFound("User not found");
    }
  }

  async verifyEmail(token: string): Promise<UserResponseDto> {
    let payload: { userId: string; action: "verify-email" | "reset-password" };
    try {
      payload = verifyActionToken(token, "verify-email");
    } catch {
      throw AppError.badRequest("Invalid or expired email verification token");
    }

    const updateResult = await pool.query<DatabaseUser>(
      `UPDATE users
       SET email_verified_at = NOW(), updated_at = NOW()
       WHERE id = $1
       RETURNING id, email, display_name, email_verified_at, created_at, updated_at`,
      [payload.userId]
    );

    const user = updateResult.rows[0];
    if (!user) {
      throw AppError.notFound("User not found");
    }

    return {
      id: user.id,
      email: user.email,
      displayName: user.display_name,
      emailVerifiedAt: user.email_verified_at,
      createdAt: user.created_at,
      updatedAt: user.updated_at,
    };
  }

  async resendVerificationEmail(email: string): Promise<{ verificationToken: string }> {
    const normalizedEmail = email.trim().toLowerCase();

    const userResult = await pool.query<DatabaseUser>(
      "SELECT id, email, email_verified_at FROM users WHERE lower(email) = lower($1) LIMIT 1",
      [normalizedEmail]
    );

    const user = userResult.rows[0];
    if (!user) {
      throw AppError.notFound("No account found with this email");
    }

    if (user.email_verified_at) {
      throw AppError.badRequest("Email is already verified");
    }

    const verificationToken = generateActionToken(
      { userId: user.id, action: "verify-email", email: user.email },
      "24h"
    );

    return { verificationToken };
  }
}

export const authService = new AuthService();
