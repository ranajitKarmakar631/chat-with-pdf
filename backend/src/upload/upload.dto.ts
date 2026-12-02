import type { z } from "zod";
import type {
  uploadPdfSchema,
  uploadVersionParamsSchema,
  presignedUrlSchema,
} from "./upload.schema.js";
import type { ApiSuccessResponse } from "../../utils/helper/apiResponse.js";

export type UploadPdfDto = z.infer<typeof uploadPdfSchema>;
export type UploadVersionParamsDto = z.infer<typeof uploadVersionParamsSchema>;
export type PresignedUrlDto = z.infer<typeof presignedUrlSchema>;

export interface UploadedDocumentVersionDto {
  id: string;
  documentId: string;
  userId: string;
  versionNumber: number;
  originalFilename: string;
  storageProvider: string;
  storageKey: string;
  checksumSha256: string;
  mimeType: string;
  fileSizeBytes: number;
  pageCount: number | null;
  processingStatus: string;
  createdAt: Date;
}

export interface UploadedDocumentDto {
  id: string;
  userId: string;
  title: string;
  description: string | null;
  createdAt: Date;
  updatedAt: Date;
  version: UploadedDocumentVersionDto;
  jobId?: string | undefined;
}

export type UploadResponseDto = ApiSuccessResponse<{
  document: UploadedDocumentDto;
}>;

export type PresignedUrlResponseDto = ApiSuccessResponse<{
  uploadUrl: string;
  storageKey: string;
  documentId: string;
  versionNumber: number;
  expiresInSeconds: number;
}>;
