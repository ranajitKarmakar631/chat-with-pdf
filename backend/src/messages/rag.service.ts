import OpenAI from "openai";
import pgvector from "pgvector";
import { pool } from "../database/db.js";
import { env } from "../../config/env.config.js";
import type { MessageSourceDto } from "./message.dto.js";

export interface RetrievedContext {
  sources: MessageSourceDto[];
  systemPrompt: string;
}

export class RagService {
  private openai: OpenAI;

  constructor() {
    this.openai = new OpenAI({
      apiKey: env.OPENAI_API_KEY,
      ...(env.OPENAI_BASE_URL ? { baseURL: env.OPENAI_BASE_URL } : {}),
    });
  }

  async retrieveContext(userId: string, chatId: string, query: string): Promise<RetrievedContext> {
    const docsResult = await pool.query<{ document_version_id: string }>(
      `SELECT document_version_id
       FROM chat_documents
       WHERE chat_id = $1 AND user_id = $2`,
      [chatId, userId]
    );

    const versionIds = docsResult.rows.map((r) => r.document_version_id);

    if (versionIds.length === 0) {
      return {
        sources: [],
        systemPrompt:
          "You are DocMind AI, a helpful and precise assistant. There are no documents attached to this chat session yet. Answer general questions politely or encourage the user to attach documents to ask specific questions about them.",
      };
    }

    const embeddingResponse = await this.openai.embeddings.create({
      model: env.OPENAI_EMBEDDING_MODEL,
      input: query,
      dimensions: env.EMBEDDING_DIMENSIONS,
    });

    const queryEmbedding = embeddingResponse.data[0]?.embedding;
    if (!queryEmbedding) {
      return {
        sources: [],
        systemPrompt: "You are DocMind AI, a helpful and precise assistant.",
      };
    }

    const vectorSql = pgvector.toSql(queryEmbedding);

    const chunksResult = await pool.query<{
      chunk_id: string;
      document_version_id: string;
      content: string;
      page_start: number | null;
      page_end: number | null;
      document_title: string;
      original_filename: string;
      similarity: number;
    }>(
      `SELECT c.id as chunk_id,
              c.document_version_id,
              c.content,
              c.page_start,
              c.page_end,
              d.title as document_title,
              dv.original_filename,
              (1 - (e.embedding <=> $1::vector)) as similarity
       FROM chunk_embeddings e
       JOIN document_chunks c ON c.id = e.chunk_id
       JOIN document_versions dv ON dv.id = c.document_version_id
       JOIN documents d ON d.id = dv.document_id
       WHERE e.user_id = $2
         AND c.document_version_id = ANY($3::uuid[])
       ORDER BY e.embedding <=> $1::vector
       LIMIT $4`,
      [vectorSql, userId, versionIds, env.RETRIEVAL_TOP_K]
    );

    const sources: MessageSourceDto[] = chunksResult.rows.map((row, index) => ({
      chunkId: row.chunk_id,
      documentVersionId: row.document_version_id,
      documentTitle: row.document_title,
      originalFilename: row.original_filename,
      rank: index + 1,
      similarityScore: Number(row.similarity.toFixed(4)),
      pageStart: row.page_start,
      pageEnd: row.page_end,
      content: row.content,
    }));

    let contextSection = "";
    if (sources.length > 0) {
      contextSection = sources
        .map(
          (s) =>
            `[Source ${s.rank}: "${s.documentTitle}" (${s.originalFilename}), Page ${s.pageStart ?? 1}]\n${s.content}`
        )
        .join("\n\n---\n\n");
    }

    const systemPrompt = `You are DocMind AI, an intelligent document analysis and question-answering assistant.
Your goal is to answer the user's questions accurately, thoroughly, and factually based on the provided document excerpts.

Rules:
1. Ground your answers primarily in the provided document excerpts.
2. Cite the source document title and page number when stating facts or findings (e.g., "[Doc Title, p. 3]").
3. If the excerpts do not contain enough information to fully answer the query, clearly explain what is provided and what is missing.
4. Format your response cleanly using Markdown (lists, tables, bold text, headings).

---
Document Excerpts:
${contextSection || "No matching excerpts found for this query."}
---`;

    return {
      sources,
      systemPrompt,
    };
  }

  async getRecentChatHistory(chatId: string, limit: number = 10): Promise<Array<{ role: "user" | "assistant" | "system"; content: string }>> {
    const historyResult = await pool.query<{ role: "user" | "assistant" | "system"; content: string }>(
      `SELECT role, content
       FROM messages
       WHERE chat_id = $1 AND role IN ('user', 'assistant') AND status = 'completed'
       ORDER BY created_at DESC
       LIMIT $2`,
      [chatId, limit]
    );

    return historyResult.rows.reverse();
  }
}

export const ragService = new RagService();
