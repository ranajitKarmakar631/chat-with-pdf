import type { Response, NextFunction } from "express";
import { authService, AuthService } from "./auth.service.js";
import { sendCreated, sendSuccess } from "../../utils/helper/apiResponse.js";
import type { AuthenticatedRequest } from "../../utils/helper/apiResponse.js";
import {
  REFRESH_TOKEN_COOKIE_NAME,
  refreshTokenCookieOptions,
  clearRefreshTokenCookieOptions,
} from "../utils/jwt.util.js";
import type {
  RegisterDto,
  LoginDto,
  ChangePasswordDto,
  ResetPasswordDto,
  VerifyEmailDto,
  ResendVerificationEmailDto,
} from "./auth.dto.js";

export class AuthController {
  constructor(private readonly service: AuthService = authService) {}

  register = async (
    req: AuthenticatedRequest<RegisterDto>,
    res: Response,
    _next: NextFunction
  ): Promise<void> => {
    const { user, tokens } = await this.service.register(req.body);

    res.cookie(REFRESH_TOKEN_COOKIE_NAME, tokens.refreshToken, refreshTokenCookieOptions);

    sendCreated(res, {
      message: "User registered successfully",
      data: { user, tokens },
    });
  };

  login = async (
    req: AuthenticatedRequest<LoginDto>,
    res: Response,
    _next: NextFunction
  ): Promise<void> => {
    const { user, tokens } = await this.service.login(req.body);

    res.cookie(REFRESH_TOKEN_COOKIE_NAME, tokens.refreshToken, refreshTokenCookieOptions);

    sendSuccess(res, {
      message: "Logged in successfully",
      data: { user, tokens },
    });
  };

  refresh = async (
    req: AuthenticatedRequest<{ refreshToken?: string }>,
    res: Response,
    _next: NextFunction
  ): Promise<void> => {
    const token =
      req.cookies?.[REFRESH_TOKEN_COOKIE_NAME] ??
      (req.body as { refreshToken?: string })?.refreshToken ??
      "";

    const tokens = await this.service.refresh(token);

    res.cookie(REFRESH_TOKEN_COOKIE_NAME, tokens.refreshToken, refreshTokenCookieOptions);

    sendSuccess(res, {
      message: "Tokens refreshed successfully",
      data: tokens,
    });
  };

  logout = async (
    req: AuthenticatedRequest,
    res: Response,
    _next: NextFunction
  ): Promise<void> => {
    const token =
      req.cookies?.[REFRESH_TOKEN_COOKIE_NAME] ??
      (req.body as { refreshToken?: string })?.refreshToken;

    const userId = req.user?.id;

    await this.service.logout(token, userId);

    res.clearCookie(REFRESH_TOKEN_COOKIE_NAME, clearRefreshTokenCookieOptions);

    sendSuccess(res, {
      message: "Logged out successfully",
      data: null,
    });
  };

  getMe = async (
    req: AuthenticatedRequest,
    res: Response,
    _next: NextFunction
  ): Promise<void> => {
    const userId = req.user!.id;
    const user = await this.service.getMe(userId);

    sendSuccess(res, {
      message: "User profile fetched successfully",
      data: { user },
    });
  };

  changePassword = async (
    req: AuthenticatedRequest<ChangePasswordDto>,
    res: Response,
    _next: NextFunction
  ): Promise<void> => {
    const userId = req.user!.id;
    await this.service.changePassword(userId, req.body);

    res.clearCookie(REFRESH_TOKEN_COOKIE_NAME, clearRefreshTokenCookieOptions);

    sendSuccess(res, {
      message: "Password changed successfully. Please log in again.",
      data: null,
    });
  };

  resetPassword = async (
    req: AuthenticatedRequest<ResetPasswordDto>,
    res: Response,
    _next: NextFunction
  ): Promise<void> => {
    await this.service.resetPassword(req.body);

    res.clearCookie(REFRESH_TOKEN_COOKIE_NAME, clearRefreshTokenCookieOptions);

    sendSuccess(res, {
      message: "Password reset successfully. Please log in again.",
      data: null,
    });
  };

  verifyEmail = async (
    req: AuthenticatedRequest<VerifyEmailDto>,
    res: Response,
    _next: NextFunction
  ): Promise<void> => {
    const user = await this.service.verifyEmail(req.body.token);

    sendSuccess(res, {
      message: "Email verified successfully",
      data: { user },
    });
  };

  resendVerificationEmail = async (
    req: AuthenticatedRequest<ResendVerificationEmailDto>,
    res: Response,
    _next: NextFunction
  ): Promise<void> => {
    const { verificationToken } = await this.service.resendVerificationEmail(req.body.email);

    sendSuccess(res, {
      message: "Verification email token generated successfully",
      data: { verificationToken },
    });
  };
}

export const authController = new AuthController();
