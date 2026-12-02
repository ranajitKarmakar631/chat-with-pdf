import { createHash } from "node:crypto";
import path from "node:path";
import { pool } from "../database/db.js";
import { storageService } from "../../utils/storage/index.js";
import { AppError } from "../../utils/helper/appError.js";
import { pdfProcessorService } from "../services/pdf-processor.service.js";
import type {
  UploadPdfDto,
  PresignedUrlDto,
  UploadedDocumentDto,
  UploadedDocumentVersionDto,
} from "./upload.dto.js";

export class UploadService {
  async uploadPdf(
    userId: string,
    file: Express.Multer.File | undefined,
    dto: UploadPdfDto
  ): Promise<UploadedDocumentDto> {
    if (!file || !file.buffer) {
      throw AppError.badRequest("No PDF file provided. Please attach a file under the 'file' field.");
    }

    const header = file.buffer.subarray(0, 5).toString("utf-8");
    if (!header.startsWith("%PDF")) {
      throw AppError.badRequest("Invalid file format. The file is missing the %PDF signature.");
    }

    const checksumSha256 = createHash("sha256").update(file.buffer).digest("hex");

    const cleanFilename = path.basename(file.originalname);
    const title =
      dto.title?.trim() || cleanFilename.replace(/\.pdf$/i, "").trim() || "Untitled Document";

    const client = await pool.connect();

    try {
      await client.query("BEGIN");

      const docResult = await client.query<{
        id: string;
        user_id: string;
        title: string;
        description: string | null;
        created_at: Date;
        updated_at: Date;
      }>(
        `INSERT INTO documents (user_id, title, description)
         VALUES ($1, $2, $3)
         RETURNING id, user_id, title, description, created_at, updated_at`,
        [userId, title, dto.description?.trim() ?? null]
      );

      const document = docResult.rows[0];
      if (!document) {
        throw AppError.internal("Failed to create document record.");
      }

      const versionNumber = 1;
      const sanitizedName = cleanFilename.replace(/[^a-zA-Z0-9._-]/g, "_");
      const storageKey = `users/${userId}/documents/${document.id}/v${versionNumber}/${Date.now()}_${sanitizedName}`;

      const versionResult = await client.query<UploadedDocumentVersionDto>(
        `INSERT INTO document_versions (
           document_id, user_id, version_number, original_filename,
           storage_provider, storage_key, checksum_sha256, mime_type,
           file_size_bytes, processing_status
         )
         VALUES ($1, $2, $3, $4, 's3', $5, $6, 'application/pdf', $7, 'pending')
         RETURNING id, document_id as "documentId", user_id as "userId",
                   version_number as "versionNumber", original_filename as "originalFilename",
                   storage_provider as "storageProvider", storage_key as "storageKey",
                   checksum_sha256 as "checksumSha256", mime_type as "mimeType",
                   file_size_bytes as "fileSizeBytes", page_count as "pageCount",
                   processing_status as "processingStatus", created_at as "createdAt"`,
        [
          document.id,
          userId,
          versionNumber,
          cleanFilename,
          storageKey,
          checksumSha256,
          file.size,
        ]
      );

      const version = versionResult.rows[0];
      if (!version) {
        throw AppError.internal("Failed to create document version record.");
      }

      const jobResult = await client.query<{ id: string }>(
        `INSERT INTO document_processing_jobs (
           document_version_id, user_id, job_type, status, stage, payload
         )
         VALUES ($1, $2, 'ingest_pdf', 'pending', 'download', $3)
         RETURNING id`,
        [
          version.id,
          userId,
          JSON.stringify({
            storageKey,
            filename: cleanFilename,
            fileSize: file.size,
          }),
        ]
      );

      await client.query("COMMIT");

      await storageService.uploadFile({
        objectName: storageKey,
        file: file.buffer,
        size: file.size,
        contentType: "application/pdf",
        metadata: {
          documentId: document.id,
          versionId: version.id,
          userId,
          originalName: cleanFilename,
        },
      });

      pdfProcessorService.processDocumentVersion(version.id, userId).catch(() => {});

      return {
        id: document.id,
        userId: document.user_id,
        title: document.title,
        description: document.description,
        createdAt: document.created_at,
        updatedAt: document.updated_at,
        version,
        jobId: jobResult.rows[0]?.id,
      };
    } catch (error) {
      await client.query("ROLLBACK");
      throw error;
    } finally {
      client.release();
    }
  }

  async uploadVersion(
    userId: string,
    documentId: string,
    file: Express.Multer.File | undefined
  ): Promise<UploadedDocumentDto> {
    if (!file || !file.buffer) {
      throw AppError.badRequest("No PDF file provided. Please attach a file under the 'file' field.");
    }

    const header = file.buffer.subarray(0, 5).toString("utf-8");
    if (!header.startsWith("%PDF")) {
      throw AppError.badRequest("Invalid file format. The file is missing the %PDF signature.");
    }

    const checksumSha256 = createHash("sha256").update(file.buffer).digest("hex");
    const cleanFilename = path.basename(file.originalname);

    const client = await pool.connect();

    try {
      await client.query("BEGIN");

      const docResult = await client.query<{
        id: string;
        user_id: string;
        title: string;
        description: string | null;
        created_at: Date;
        updated_at: Date;
      }>(
        "SELECT id, user_id, title, description, created_at, updated_at FROM documents WHERE id = $1 AND user_id = $2 AND deleted_at IS NULL",
        [documentId, userId]
      );

      const document = docResult.rows[0];
      if (!document) {
        throw AppError.notFound("Document not found or you do not have permission to access it.");
      }

      const maxVersionResult = await client.query<{ max_version: number | null }>(
        "SELECT MAX(version_number) as max_version FROM document_versions WHERE document_id = $1",
        [documentId]
      );

      const nextVersion = (maxVersionResult.rows[0]?.max_version ?? 0) + 1;
      const sanitizedName = cleanFilename.replace(/[^a-zA-Z0-9._-]/g, "_");
      const storageKey = `users/${userId}/documents/${documentId}/v${nextVersion}/${Date.now()}_${sanitizedName}`;

      const versionResult = await client.query<UploadedDocumentVersionDto>(
        `INSERT INTO document_versions (
           document_id, user_id, version_number, original_filename,
           storage_provider, storage_key, checksum_sha256, mime_type,
           file_size_bytes, processing_status
         )
         VALUES ($1, $2, $3, $4, 's3', $5, $6, 'application/pdf', $7, 'pending')
         RETURNING id, document_id as "documentId", user_id as "userId",
                   version_number as "versionNumber", original_filename as "originalFilename",
                   storage_provider as "storageProvider", storage_key as "storageKey",
                   checksum_sha256 as "checksumSha256", mime_type as "mimeType",
                   file_size_bytes as "fileSizeBytes", page_count as "pageCount",
                   processing_status as "processingStatus", created_at as "createdAt"`,
        [documentId, userId, nextVersion, cleanFilename, storageKey, checksumSha256, file.size]
      );

      const version = versionResult.rows[0];
      if (!version) {
        throw AppError.internal("Failed to create document version.");
      }

      const jobResult = await client.query<{ id: string }>(
        `INSERT INTO document_processing_jobs (
           document_version_id, user_id, job_type, status, stage, payload
         )
         VALUES ($1, $2, 'ingest_pdf', 'pending', 'download', $3)
         RETURNING id`,
        [
          version.id,
          userId,
          JSON.stringify({
            storageKey,
            filename: cleanFilename,
            fileSize: file.size,
          }),
        ]
      );

      await client.query("UPDATE documents SET updated_at = NOW() WHERE id = $1", [documentId]);

      await client.query("COMMIT");

      await storageService.uploadFile({
        objectName: storageKey,
        file: file.buffer,
        size: file.size,
        contentType: "application/pdf",
        metadata: {
          documentId,
          versionId: version.id,
          userId,
          originalName: cleanFilename,
        },
      });

      pdfProcessorService.processDocumentVersion(version.id, userId).catch(() => {});

      return {
        id: document.id,
        userId: document.user_id,
        title: document.title,
        description: document.description,
        createdAt: document.created_at,
        updatedAt: new Date(),
        version,
        jobId: jobResult.rows[0]?.id,
      };
    } catch (error) {
      await client.query("ROLLBACK");
      throw error;
    } finally {
      client.release();
    }
  }

  async getPresignedUploadUrl(
    userId: string,
    dto: PresignedUrlDto
  ): Promise<{
    uploadUrl: string;
    storageKey: string;
    documentId: string;
    versionNumber: number;
    expiresInSeconds: number;
  }> {
    const documentId = dto.documentId ?? (await this.createDocumentPlaceholder(userId, dto.filename));
    const versionNumber = 1;
    const sanitizedName = path.basename(dto.filename).replace(/[^a-zA-Z0-9._-]/g, "_");
    const storageKey = `users/${userId}/documents/${documentId}/v${versionNumber}/${Date.now()}_${sanitizedName}`;

    const expiresInSeconds = 900;
    const uploadUrl = await storageService.getPresignedUploadUrl(storageKey, expiresInSeconds);

    return {
      uploadUrl,
      storageKey,
      documentId,
      versionNumber,
      expiresInSeconds,
    };
  }

  private async createDocumentPlaceholder(userId: string, filename: string): Promise<string> {
    const title = path.basename(filename).replace(/\.pdf$/i, "").trim() || "Untitled Document";
    const result = await pool.query<{ id: string }>(
      "INSERT INTO documents (user_id, title) VALUES ($1, $2) RETURNING id",
      [userId, title]
    );
    const doc = result.rows[0];
    if (!doc) {
      throw AppError.internal("Failed to initialize document placeholder.");
    }
    return doc.id;
  }
}

export const uploadService = new UploadService();
