import { pool } from "../database/db.js";
import { storageService } from "../../utils/storage/index.js";
import { AppError } from "../../utils/helper/appError.js";
import { pdfProcessorService } from "../services/pdf-processor.service.js";
import type {
  ListDocumentsQueryDto,
  UpdateDocumentDto,
  DocumentItemDto,
  DocumentDetailDto,
  DocumentVersionItemDto,
  PaginatedDocumentsDto,
} from "./document.dto.js";

export class DocumentService {
  async listDocuments(
    userId: string,
    query: ListDocumentsQueryDto
  ): Promise<PaginatedDocumentsDto> {
    const page = query.page ?? 1;
    const limit = query.limit ?? 20;
    const offset = (page - 1) * limit;

    const conditions: string[] = ["d.user_id = $1", "d.deleted_at IS NULL"];
    const params: unknown[] = [userId];

    if (!query.includeArchived) {
      conditions.push("d.archived_at IS NULL");
    }

    if (query.search) {
      params.push(`%${query.search.toLowerCase()}%`);
      conditions.push(`LOWER(d.title) LIKE $${params.length}`);
    }

    const whereClause = conditions.join(" AND ");

    const countResult = await pool.query<{ count: string }>(
      `SELECT COUNT(*)::text as count
       FROM documents d
       WHERE ${whereClause}`,
      params
    );

    const total = parseInt(countResult.rows[0]?.count ?? "0", 10);
    const totalPages = Math.ceil(total / limit);

    params.push(limit);
    const limitParam = params.length;
    params.push(offset);
    const offsetParam = params.length;

    const docsResult = await pool.query<{
      id: string;
      user_id: string;
      title: string;
      description: string | null;
      archived_at: Date | null;
      created_at: Date;
      updated_at: Date;
      v_id: string | null;
      v_version_number: number | null;
      v_original_filename: string | null;
      v_storage_key: string | null;
      v_checksum_sha256: string | null;
      v_mime_type: string | null;
      v_file_size_bytes: string | null;
      v_page_count: number | null;
      v_processing_status: string | null;
      v_error_message: string | null;
      v_created_at: Date | null;
    }>(
      `SELECT d.id, d.user_id, d.title, d.description, d.archived_at, d.created_at, d.updated_at,
              v.id as v_id, v.version_number as v_version_number, v.original_filename as v_original_filename,
              v.storage_key as v_storage_key, v.checksum_sha256 as v_checksum_sha256,
              v.mime_type as v_mime_type, v.file_size_bytes::text as v_file_size_bytes,
              v.page_count as v_page_count, v.processing_status as v_processing_status,
              v.error_message as v_error_message, v.created_at as v_created_at
       FROM documents d
       LEFT JOIN LATERAL (
         SELECT *
         FROM document_versions
         WHERE document_id = d.id
         ORDER BY version_number DESC
         LIMIT 1
       ) v ON true
       WHERE ${whereClause}
       ORDER BY d.created_at DESC
       LIMIT $${limitParam} OFFSET $${offsetParam}`,
      params
    );

    const documents: DocumentItemDto[] = docsResult.rows.map((row) => ({
      id: row.id,
      userId: row.user_id,
      title: row.title,
      description: row.description,
      archivedAt: row.archived_at,
      createdAt: row.created_at,
      updatedAt: row.updated_at,
      latestVersion: row.v_id
        ? {
            id: row.v_id,
            versionNumber: row.v_version_number!,
            originalFilename: row.v_original_filename!,
            storageKey: row.v_storage_key!,
            checksumSha256: row.v_checksum_sha256!,
            mimeType: row.v_mime_type!,
            fileSizeBytes: parseInt(row.v_file_size_bytes ?? "0", 10),
            pageCount: row.v_page_count,
            processingStatus: row.v_processing_status!,
            errorMessage: row.v_error_message,
            createdAt: row.v_created_at!,
          }
        : null,
    }));

    return {
      documents,
      total,
      page,
      limit,
      totalPages,
    };
  }

  async getDocument(userId: string, documentId: string): Promise<DocumentDetailDto> {
    const docResult = await pool.query<{
      id: string;
      user_id: string;
      title: string;
      description: string | null;
      archived_at: Date | null;
      created_at: Date;
      updated_at: Date;
    }>(
      `SELECT id, user_id, title, description, archived_at, created_at, updated_at
       FROM documents
       WHERE id = $1 AND user_id = $2 AND deleted_at IS NULL
       LIMIT 1`,
      [documentId, userId]
    );

    const doc = docResult.rows[0];
    if (!doc) {
      throw AppError.notFound("Document not found");
    }

    const versionsResult = await pool.query<{
      id: string;
      version_number: number;
      original_filename: string;
      storage_key: string;
      checksum_sha256: string;
      mime_type: string;
      file_size_bytes: string;
      page_count: number | null;
      processing_status: string;
      error_message: string | null;
      created_at: Date;
    }>(
      `SELECT id, version_number, original_filename, storage_key,
              checksum_sha256, mime_type, file_size_bytes::text,
              page_count, processing_status, error_message, created_at
       FROM document_versions
       WHERE document_id = $1 AND user_id = $2
       ORDER BY version_number DESC`,
      [documentId, userId]
    );

    const versions: DocumentVersionItemDto[] = versionsResult.rows.map((v) => ({
      id: v.id,
      versionNumber: v.version_number,
      originalFilename: v.original_filename,
      storageKey: v.storage_key,
      checksumSha256: v.checksum_sha256,
      mimeType: v.mime_type,
      fileSizeBytes: parseInt(v.file_size_bytes, 10),
      pageCount: v.page_count,
      processingStatus: v.processing_status,
      errorMessage: v.error_message,
      createdAt: v.created_at,
    }));

    return {
      id: doc.id,
      userId: doc.user_id,
      title: doc.title,
      description: doc.description,
      archivedAt: doc.archived_at,
      createdAt: doc.created_at,
      updatedAt: doc.updated_at,
      versions,
    };
  }

  async updateDocument(
    userId: string,
    documentId: string,
    dto: UpdateDocumentDto
  ): Promise<DocumentDetailDto> {
    const fields: string[] = [];
    const values: unknown[] = [documentId, userId];

    if (dto.title !== undefined) {
      values.push(dto.title);
      fields.push(`title = $${values.length}`);
    }

    if (dto.description !== undefined) {
      values.push(dto.description);
      fields.push(`description = $${values.length}`);
    }

    if (dto.isArchived !== undefined) {
      if (dto.isArchived) {
        fields.push("archived_at = NOW()");
      } else {
        fields.push("archived_at = NULL");
      }
    }

    if (fields.length > 0) {
      fields.push("updated_at = NOW()");
      const updateQuery = `
        UPDATE documents
        SET ${fields.join(", ")}
        WHERE id = $1 AND user_id = $2 AND deleted_at IS NULL
      `;
      await pool.query(updateQuery, values);
    }

    return this.getDocument(userId, documentId);
  }

  async deleteDocument(userId: string, documentId: string): Promise<void> {
    const result = await pool.query(
      `UPDATE documents
       SET deleted_at = NOW(), updated_at = NOW()
       WHERE id = $1 AND user_id = $2 AND deleted_at IS NULL`,
      [documentId, userId]
    );

    if (result.rowCount === 0) {
      throw AppError.notFound("Document not found");
    }
  }

  async getDownloadUrl(
    userId: string,
    documentId: string,
    versionNumber?: number
  ): Promise<{ downloadUrl: string; filename: string; expiresInSeconds: number }> {
    let versionQuery = `
      SELECT id, storage_key, original_filename
      FROM document_versions
      WHERE document_id = $1 AND user_id = $2
    `;
    const params: unknown[] = [documentId, userId];

    if (versionNumber) {
      params.push(versionNumber);
      versionQuery += ` AND version_number = $${params.length}`;
    } else {
      versionQuery += " ORDER BY version_number DESC LIMIT 1";
    }

    const versionResult = await pool.query<{
      id: string;
      storage_key: string;
      original_filename: string;
    }>(versionQuery, params);

    const version = versionResult.rows[0];
    if (!version) {
      throw AppError.notFound("Requested document version not found");
    }

    const expiresInSeconds = 3600;
    const downloadUrl = await storageService.getPresignedDownloadUrl(version.storage_key, expiresInSeconds);

    return {
      downloadUrl,
      filename: version.original_filename,
      expiresInSeconds,
    };
  }

  async reprocessDocument(userId: string, documentId: string, versionId?: string): Promise<void> {
    let query = `
      SELECT id
      FROM document_versions
      WHERE document_id = $1 AND user_id = $2
    `;
    const params: unknown[] = [documentId, userId];

    if (versionId) {
      params.push(versionId);
      query += ` AND id = $${params.length}`;
    } else {
      query += " ORDER BY version_number DESC LIMIT 1";
    }

    const result = await pool.query<{ id: string }>(query, params);
    const target = result.rows[0];

    if (!target) {
      throw AppError.notFound("Document version not found to reprocess");
    }

    await pdfProcessorService.processDocumentVersion(target.id, userId);
  }
}

export const documentService = new DocumentService();
