import { PDFParse } from "pdf-parse";
import OpenAI from "openai";
import pgvector from "pgvector";
import { pool } from "../database/db.js";
import { storageService } from "../../utils/storage/index.js";
import { env } from "../../config/env.config.js";

export interface GeneratedChunk {
  chunkIndex: number;
  content: string;
  pageStart: number;
  pageEnd: number;
  tokenCount: number;
  charStart: number;
  charEnd: number;
}

export class PdfProcessorService {
  private openai: OpenAI;

  constructor() {
    this.openai = new OpenAI({
      apiKey: env.OPENAI_API_KEY,
      ...(env.OPENAI_BASE_URL ? { baseURL: env.OPENAI_BASE_URL } : {}),
    });
  }

  async processDocumentVersion(versionId: string, userId: string): Promise<void> {
    const versionResult = await pool.query<{
      id: string;
      document_id: string;
      user_id: string;
      storage_key: string;
      original_filename: string;
    }>(
      `SELECT id, document_id, user_id, storage_key, original_filename
       FROM document_versions
       WHERE id = $1 AND user_id = $2
       LIMIT 1`,
      [versionId, userId]
    );

    const version = versionResult.rows[0];
    if (!version) {
      throw new Error(`Document version ${versionId} not found for user ${userId}`);
    }

    await pool.query(
      `UPDATE document_versions
       SET processing_status = 'processing', error_message = NULL
       WHERE id = $1`,
      [versionId]
    );

    await pool.query(
      `UPDATE document_processing_jobs
       SET status = 'running', stage = 'download', started_at = NOW(), attempt_count = attempt_count + 1, updated_at = NOW()
       WHERE document_version_id = $1 AND status IN ('pending', 'failed')`,
      [versionId]
    );

    try {
      const fileBuffer = await storageService.getFileBuffer(version.storage_key);

      await pool.query(
        `UPDATE document_processing_jobs
         SET stage = 'extract_text', updated_at = NOW()
         WHERE document_version_id = $1`,
        [versionId]
      );

      const parser = new PDFParse({ data: fileBuffer });
      const textResult = await parser.getText();
      await parser.destroy();

      const pageCount = textResult.total || textResult.pages.length || 1;

      await pool.query(
        `UPDATE document_versions
         SET page_count = $1
         WHERE id = $2`,
        [pageCount, versionId]
      );

      await pool.query(
        `UPDATE document_processing_jobs
         SET stage = 'chunk', updated_at = NOW()
         WHERE document_version_id = $1`,
        [versionId]
      );

      const chunks = this.createChunksFromPages(textResult.pages, env.CHUNK_SIZE, env.CHUNK_OVERLAP);

      if (chunks.length > 0) {
        await pool.query(
          `UPDATE document_processing_jobs
           SET stage = 'embed', updated_at = NOW()
           WHERE document_version_id = $1`,
          [versionId]
        );

        const client = await pool.connect();
        try {
          await client.query("BEGIN");

          await client.query(
            "DELETE FROM document_chunks WHERE document_version_id = $1 AND user_id = $2",
            [versionId, userId]
          );

          const insertedChunks: { id: string; chunkIndex: number; content: string }[] = [];

          for (const chunk of chunks) {
            const chunkInsert = await client.query<{ id: string; chunk_index: number }>(
              `INSERT INTO document_chunks (
                 document_version_id, user_id, chunk_index, content,
                 page_start, page_end, token_count, char_start, char_end, metadata
               )
               VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10)
               RETURNING id, chunk_index`,
              [
                versionId,
                userId,
                chunk.chunkIndex,
                chunk.content,
                chunk.pageStart,
                chunk.pageEnd,
                chunk.tokenCount,
                chunk.charStart,
                chunk.charEnd,
                JSON.stringify({
                  pageStart: chunk.pageStart,
                  pageEnd: chunk.pageEnd,
                  charLength: chunk.content.length,
                }),
              ]
            );

            const inserted = chunkInsert.rows[0];
            if (inserted) {
              insertedChunks.push({
                id: inserted.id,
                chunkIndex: inserted.chunk_index,
                content: chunk.content,
              });
            }
          }

          const batchSize = 64;
          for (let i = 0; i < insertedChunks.length; i += batchSize) {
            const batch = insertedChunks.slice(i, i + batchSize);
            const texts = batch.map((c) => c.content);

            const embeddingResponse = await this.openai.embeddings.create({
              model: env.OPENAI_EMBEDDING_MODEL,
              input: texts,
              dimensions: env.EMBEDDING_DIMENSIONS,
            });

            for (let j = 0; j < batch.length; j++) {
              const currentChunk = batch[j];
              const embeddingData = embeddingResponse.data[j];

              if (currentChunk && embeddingData) {
                const vectorSql = pgvector.toSql(embeddingData.embedding);
                await client.query(
                  `INSERT INTO chunk_embeddings (
                     chunk_id, user_id, embedding_model, embedding
                   )
                   VALUES ($1, $2, $3, $4::vector)
                   ON CONFLICT (chunk_id, embedding_model)
                   DO UPDATE SET embedding = EXCLUDED.embedding`,
                  [
                    currentChunk.id,
                    userId,
                    env.OPENAI_EMBEDDING_MODEL,
                    vectorSql,
                  ]
                );
              }
            }
          }

          await client.query("COMMIT");
        } catch (dbError) {
          await client.query("ROLLBACK");
          throw dbError;
        } finally {
          client.release();
        }
      }

      await pool.query(
        `UPDATE document_versions
         SET processing_status = 'ready', error_message = NULL
         WHERE id = $1`,
        [versionId]
      );

      await pool.query(
        `UPDATE document_processing_jobs
         SET status = 'completed', stage = 'finalize', finished_at = NOW(), updated_at = NOW()
         WHERE document_version_id = $1`,
        [versionId]
      );
    } catch (error) {
      const errorMessage = error instanceof Error ? error.message : "Unknown error during PDF processing";

      await pool.query(
        `UPDATE document_versions
         SET processing_status = 'failed', error_message = $1
         WHERE id = $2`,
        [errorMessage, versionId]
      );

      await pool.query(
        `UPDATE document_processing_jobs
         SET status = 'failed', error_message = $1, finished_at = NOW(), updated_at = NOW()
         WHERE document_version_id = $2`,
        [errorMessage, versionId]
      );

      throw error;
    }
  }

  private createChunksFromPages(
    pages: Array<{ num: number; text: string }>,
    chunkSize: number,
    chunkOverlap: number
  ): GeneratedChunk[] {
    const chunks: GeneratedChunk[] = [];
    let runningIndex = 0;

    for (const page of pages) {
      const pageText = page.text.trim();
      if (!pageText) continue;

      if (pageText.length <= chunkSize) {
        chunks.push({
          chunkIndex: runningIndex++,
          content: pageText,
          pageStart: page.num,
          pageEnd: page.num,
          tokenCount: Math.ceil(pageText.length / 4),
          charStart: 0,
          charEnd: pageText.length,
        });
        continue;
      }

      const step = chunkSize - chunkOverlap;
      for (let offset = 0; offset < pageText.length; offset += step) {
        const slice = pageText.slice(offset, offset + chunkSize).trim();
        if (slice.length > 0) {
          chunks.push({
            chunkIndex: runningIndex++,
            content: slice,
            pageStart: page.num,
            pageEnd: page.num,
            tokenCount: Math.ceil(slice.length / 4),
            charStart: offset,
            charEnd: offset + slice.length,
          });
        }
      }
    }

    return chunks;
  }
}

export const pdfProcessorService = new PdfProcessorService();
export default pdfProcessorService;
