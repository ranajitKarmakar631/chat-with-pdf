import type { z } from "zod";
import type {
  listDocumentsQuerySchema,
  documentIdParamSchema,
  updateDocumentSchema,
  downloadDocumentQuerySchema,
} from "./document.schema.js";
import type { ApiSuccessResponse } from "../../utils/helper/apiResponse.js";

export type ListDocumentsQueryDto = z.infer<typeof listDocumentsQuerySchema>;
export type DocumentIdParamDto = z.infer<typeof documentIdParamSchema>;
export type UpdateDocumentDto = z.infer<typeof updateDocumentSchema>;
export type DownloadDocumentQueryDto = z.infer<typeof downloadDocumentQuerySchema>;

export interface DocumentVersionItemDto {
  id: string;
  versionNumber: number;
  originalFilename: string;
  storageKey: string;
  checksumSha256: string;
  mimeType: string;
  fileSizeBytes: number;
  pageCount: number | null;
  processingStatus: string;
  errorMessage: string | null;
  createdAt: Date;
}

export interface DocumentItemDto {
  id: string;
  userId: string;
  title: string;
  description: string | null;
  archivedAt: Date | null;
  createdAt: Date;
  updatedAt: Date;
  latestVersion: DocumentVersionItemDto | null;
}

export interface DocumentDetailDto {
  id: string;
  userId: string;
  title: string;
  description: string | null;
  archivedAt: Date | null;
  createdAt: Date;
  updatedAt: Date;
  versions: DocumentVersionItemDto[];
}

export interface PaginatedDocumentsDto {
  documents: DocumentItemDto[];
  total: number;
  page: number;
  limit: number;
  totalPages: number;
}

export type DocumentListResponseDto = ApiSuccessResponse<PaginatedDocumentsDto>;
export type DocumentDetailResponseDto = ApiSuccessResponse<{ document: DocumentDetailDto }>;
export type DocumentDownloadResponseDto = ApiSuccessResponse<{
  downloadUrl: string;
  filename: string;
  expiresInSeconds: number;
}>;
