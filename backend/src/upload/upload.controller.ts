import type { Response, NextFunction } from "express";
import { uploadService, UploadService } from "./upload.service.js";
import { sendCreated, sendSuccess } from "../../utils/helper/apiResponse.js";
import type { AuthenticatedRequest } from "../../utils/helper/apiResponse.js";
import type { UploadPdfDto, PresignedUrlDto } from "./upload.dto.js";

export class UploadController {
  constructor(private readonly service: UploadService = uploadService) {}

  uploadPdf = async (
    req: AuthenticatedRequest<UploadPdfDto>,
    res: Response,
    _next: NextFunction
  ): Promise<void> => {
    const userId = req.user!.id;
    const document = await this.service.uploadPdf(userId, req.file, req.body);

    sendCreated(res, {
      message: "Document uploaded successfully and queued for processing",
      data: { document },
    });
  };

  uploadVersion = async (
    req: AuthenticatedRequest<unknown, { documentId: string }>,
    res: Response,
    _next: NextFunction
  ): Promise<void> => {
    const userId = req.user!.id;
    const { documentId } = req.params;
    const document = await this.service.uploadVersion(userId, documentId, req.file);

    sendCreated(res, {
      message: "New document version uploaded successfully and queued for processing",
      data: { document },
    });
  };

  getPresignedUrl = async (
    req: AuthenticatedRequest<PresignedUrlDto>,
    res: Response,
    _next: NextFunction
  ): Promise<void> => {
    const userId = req.user!.id;
    const data = await this.service.getPresignedUploadUrl(userId, req.body);

    sendSuccess(res, {
      message: "Presigned upload URL generated successfully",
      data,
    });
  };
}

export const uploadController = new UploadController();
