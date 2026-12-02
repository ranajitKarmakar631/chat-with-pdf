import type { Response, NextFunction } from "express";
import { verifyAccessToken } from "../../src/utils/jwt.util.js";
import { AppError } from "../helper/appError.js";
import { pool } from "../../src/database/db.js";
import type { AuthenticatedRequest } from "../helper/apiResponse.js";

export async function authMiddleware(
  req: AuthenticatedRequest,
  _res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const authHeader = req.headers.authorization;
    if (!authHeader || !authHeader.startsWith("Bearer ")) {
      throw AppError.unauthorized("Authentication required. Please provide a Bearer token.");
    }

    const token = authHeader.slice(7).trim();
    if (!token) {
      throw AppError.unauthorized("Authentication token missing.");
    }

    let payload: { userId: string; email: string };
    try {
      payload = verifyAccessToken(token);
    } catch {
      throw AppError.unauthorized("Invalid or expired authentication token.");
    }

    const userResult = await pool.query<{ id: string; email: string; display_name: string | null }>(
      "SELECT id, email, display_name FROM users WHERE id = $1 LIMIT 1",
      [payload.userId]
    );

    const user = userResult.rows[0];
    if (!user) {
      throw AppError.unauthorized("User account no longer exists.");
    }

    req.user = {
      id: user.id,
      email: user.email,
      displayName: user.display_name,
    };

    next();
  } catch (error) {
    next(error);
  }
}

export default authMiddleware;
