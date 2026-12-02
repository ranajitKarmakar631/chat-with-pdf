import type { z } from "zod";
import type {
  registerSchema,
  loginSchema,
  refreshTokenSchema,
  changePasswordSchema,
  resetPasswordSchema,
  verifyEmailSchema,
  resendVerificationEmailSchema,
} from "./auth.schema.js";
import type { ApiSuccessResponse } from "../../utils/helper/apiResponse.js";

export type RegisterDto = z.infer<typeof registerSchema>;
export type LoginDto = z.infer<typeof loginSchema>;
export type RefreshTokenDto = z.infer<typeof refreshTokenSchema>;
export type ChangePasswordDto = z.infer<typeof changePasswordSchema>;
export type ResetPasswordDto = z.infer<typeof resetPasswordSchema>;
export type VerifyEmailDto = z.infer<typeof verifyEmailSchema>;
export type ResendVerificationEmailDto = z.infer<typeof resendVerificationEmailSchema>;

export interface UserResponseDto {
  id: string;
  email: string;
  displayName: string | null;
  emailVerifiedAt: Date | null;
  createdAt: Date;
  updatedAt: Date;
}

export interface AuthTokensDto {
  accessToken: string;
  refreshToken: string;
}

export type RegisterResponseDto = ApiSuccessResponse<{
  user: UserResponseDto;
  tokens: AuthTokensDto;
}>;

export type LoginResponseDto = ApiSuccessResponse<{
  user: UserResponseDto;
  tokens: AuthTokensDto;
}>;

export type RefreshTokenResponseDto = ApiSuccessResponse<{
  accessToken: string;
  refreshToken: string;
}>;

export type UserProfileResponseDto = ApiSuccessResponse<{
  user: UserResponseDto;
}>;
