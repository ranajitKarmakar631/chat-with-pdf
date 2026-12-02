import { Router } from "express";
import catchAsync from "../../utils/helper/catchAsync.js";
import { validate } from "../../utils/helper/validate.js";
import { authMiddleware } from "../../utils/middleware/auth.middleware.js";
import { uploadSinglePdf } from "./upload.middleware.js";
import { uploadController } from "./upload.controller.js";
import {
  uploadPdfSchema,
  uploadVersionParamsSchema,
  presignedUrlSchema,
} from "./upload.schema.js";

export const uploadRouter: Router = Router();

uploadRouter.use(authMiddleware);

uploadRouter.post(
  "/",
  uploadSinglePdf,
  validate(uploadPdfSchema),
  catchAsync(uploadController.uploadPdf)
);

uploadRouter.post(
  "/:documentId/version",
  uploadSinglePdf,
  validate({ params: uploadVersionParamsSchema }),
  catchAsync(uploadController.uploadVersion)
);

uploadRouter.post(
  "/presigned-url",
  validate(presignedUrlSchema),
  catchAsync(uploadController.getPresignedUrl)
);

export default uploadRouter;
