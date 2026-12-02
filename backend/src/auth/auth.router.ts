import { Router } from "express";
import catchAsync from "../../utils/helper/catchAsync.js";
import { validate } from "../../utils/helper/validate.js";
import { authMiddleware } from "../../utils/middleware/auth.middleware.js";
import { authController } from "./auth.controller.js";
import {
  registerSchema,
  loginSchema,
  changePasswordSchema,
  resetPasswordSchema,
  verifyEmailSchema,
  resendVerificationEmailSchema,
} from "./auth.schema.js";

export const authRouter: Router = Router();

authRouter.post("/register", validate(registerSchema), catchAsync(authController.register));
authRouter.post("/login", validate(loginSchema), catchAsync(authController.login));
authRouter.post("/refresh", catchAsync(authController.refresh));
authRouter.post("/logout", catchAsync(authController.logout));
authRouter.post("/reset-password", validate(resetPasswordSchema), catchAsync(authController.resetPassword));
authRouter.post("/verify-email", validate(verifyEmailSchema), catchAsync(authController.verifyEmail));
authRouter.post(
  "/resend-verification-email",
  validate(resendVerificationEmailSchema),
  catchAsync(authController.resendVerificationEmail)
);

authRouter.get("/me", authMiddleware, catchAsync(authController.getMe));
authRouter.post(
  "/change-password",
  authMiddleware,
  validate(changePasswordSchema),
  catchAsync(authController.changePassword)
);

export default authRouter;
