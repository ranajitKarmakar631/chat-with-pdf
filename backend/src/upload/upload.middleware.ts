import multer from "multer";
import type { Request, Response, NextFunction, RequestHandler } from "express";
import { env } from "../../config/env.config.js";
import { AppError } from "../../utils/helper/appError.js";

const storage = multer.memoryStorage();

const maxSizeBytes = env.MAX_UPLOAD_MB * 1024 * 1024;

const uploader = multer({
  storage,
  limits: {
    fileSize: maxSizeBytes,
    files: 1,
  },
  fileFilter: (_req, file, cb) => {
    const isPdfMime = file.mimetype === "application/pdf";
    const isPdfExt = file.originalname.toLowerCase().endsWith(".pdf");

    if (isPdfMime || isPdfExt) {
      cb(null, true);
    } else {
      cb(
        AppError.badRequest(
          `Invalid file type. Only PDF documents are allowed. Received: ${file.mimetype || file.originalname}`
        )
      );
    }
  },
});

export const uploadSinglePdf: RequestHandler = (
  req: Request,
  res: Response,
  next: NextFunction
): void => {
  uploader.single("file")(req, res, (err: unknown) => {
    if (err) {
      if (err instanceof multer.MulterError) {
        if (err.code === "LIMIT_FILE_SIZE") {
          return next(
            AppError.badRequest(
              `File is too large. Maximum allowed upload size is ${env.MAX_UPLOAD_MB}MB.`
            )
          );
        }
        return next(AppError.badRequest(`Upload error: ${err.message}`));
      }
      return next(err);
    }
    next();
  });
};

export default uploadSinglePdf;
