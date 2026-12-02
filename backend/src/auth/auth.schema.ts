import { z } from "zod";

export const registerSchema = z.object({
  email: z
    .string({ message: "Email is required" })
    .trim()
    .toLowerCase()
    .email("Invalid email address"),
  password: z
    .string({ message: "Password is required" })
    .min(8, "Password must be at least 8 characters long")
    .max(100, "Password cannot exceed 100 characters"),
  displayName: z
    .string()
    .trim()
    .min(1, "Display name cannot be empty")
    .max(150, "Display name cannot exceed 150 characters")
    .optional(),
});

export const loginSchema = z.object({
  email: z
    .string({ message: "Email is required" })
    .trim()
    .toLowerCase()
    .email("Invalid email address"),
  password: z
    .string({ message: "Password is required" })
    .min(1, "Password is required"),
});

export const refreshTokenSchema = z.object({
  refreshToken: z.string().optional(),
});

export const changePasswordSchema = z.object({
  oldPassword: z
    .string({ message: "Old password is required" })
    .min(1, "Old password is required"),
  newPassword: z
    .string({ message: "New password is required" })
    .min(8, "New password must be at least 8 characters long")
    .max(100, "New password cannot exceed 100 characters"),
});

export const resetPasswordSchema = z.object({
  token: z
    .string({ message: "Reset token is required" })
    .min(1, "Reset token is required"),
  newPassword: z
    .string({ message: "New password is required" })
    .min(8, "New password must be at least 8 characters long")
    .max(100, "New password cannot exceed 100 characters"),
});

export const verifyEmailSchema = z.object({
  token: z
    .string({ message: "Verification token is required" })
    .min(1, "Verification token is required"),
});

export const resendVerificationEmailSchema = z.object({
  email: z
    .string({ message: "Email is required" })
    .trim()
    .toLowerCase()
    .email("Invalid email address"),
});