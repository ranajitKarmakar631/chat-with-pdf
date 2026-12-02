import OpenAI from "openai";
import { pool } from "../database/db.js";
import { AppError } from "../../utils/helper/appError.js";
import { env } from "../../config/env.config.js";
import { ragService } from "./rag.service.js";
import type {
  SendMessageDto,
  MessageDto,
  MessageSourceDto,
  AssistantRunDto,
} from "./message.dto.js";

export class MessageService {
  private openai: OpenAI;

  constructor() {
    this.openai = new OpenAI({
      apiKey: env.OPENAI_API_KEY,
      ...(env.OPENAI_BASE_URL ? { baseURL: env.OPENAI_BASE_URL } : {}),
    });
  }

  async getMessages(userId: string, chatId: string): Promise<MessageDto[]> {
    const chatCheck = await pool.query<{ id: string }>(
      "SELECT id FROM chat_sessions WHERE id = $1 AND user_id = $2",
      [chatId, userId]
    );

    if (chatCheck.rowCount === 0) {
      throw AppError.notFound("Chat session not found");
    }

    const messagesResult = await pool.query<{
      id: string;
      chat_id: string;
      role: "user" | "assistant" | "system" | "tool";
      content: string;
      status: "pending" | "streaming" | "completed" | "failed";
      client_message_id: string | null;
      created_at: Date;
      updated_at: Date;
    }>(
      `SELECT id, chat_id, role, content, status, client_message_id, created_at, updated_at
       FROM messages
       WHERE chat_id = $1 AND user_id = $2
       ORDER BY created_at ASC`,
      [chatId, userId]
    );

    const messageIds = messagesResult.rows.map((m) => m.id);
    if (messageIds.length === 0) {
      return [];
    }

    const sourcesResult = await pool.query<{
      message_id: string;
      chunk_id: string;
      document_version_id: string;
      rank: number;
      similarity_score: number | null;
      content: string;
      page_start: number | null;
      page_end: number | null;
      document_title: string;
      original_filename: string;
    }>(
      `SELECT ms.message_id, ms.chunk_id, ms.document_version_id, ms.rank,
              ms.similarity_score, dc.content, dc.page_start, dc.page_end,
              d.title as document_title, dv.original_filename
       FROM message_sources ms
       JOIN document_chunks dc ON dc.id = ms.chunk_id
       JOIN document_versions dv ON dv.id = ms.document_version_id
       JOIN documents d ON d.id = dv.document_id
       WHERE ms.message_id = ANY($1::uuid[]) AND ms.user_id = $2
       ORDER BY ms.rank ASC`,
      [messageIds, userId]
    );

    const sourcesByMessage = new Map<string, MessageSourceDto[]>();
    for (const s of sourcesResult.rows) {
      const list = sourcesByMessage.get(s.message_id) ?? [];
      list.push({
        chunkId: s.chunk_id,
        documentVersionId: s.document_version_id,
        documentTitle: s.document_title,
        originalFilename: s.original_filename,
        rank: s.rank,
        similarityScore: s.similarity_score,
        pageStart: s.page_start,
        pageEnd: s.page_end,
        content: s.content,
      });
      sourcesByMessage.set(s.message_id, list);
    }

    const runsResult = await pool.query<{
      id: string;
      message_id: string;
      model: string;
      prompt_tokens: number;
      completion_tokens: number;
      total_tokens: number;
      latency_ms: number | null;
    }>(
      `SELECT id, message_id, model, prompt_tokens, completion_tokens, total_tokens, latency_ms
       FROM assistant_runs
       WHERE message_id = ANY($1::uuid[]) AND user_id = $2`,
      [messageIds, userId]
    );

    const runsByMessage = new Map<string, AssistantRunDto>();
    for (const r of runsResult.rows) {
      runsByMessage.set(r.message_id, {
        id: r.id,
        model: r.model,
        promptTokens: r.prompt_tokens,
        completionTokens: r.completion_tokens,
        totalTokens: r.total_tokens,
        latencyMs: r.latency_ms,
      });
    }

    return messagesResult.rows.map((m) => {
      const sources = sourcesByMessage.get(m.id);
      const run = runsByMessage.get(m.id);
      const resMsg: MessageDto = {
        id: m.id,
        chatId: m.chat_id,
        role: m.role,
        content: m.content,
        status: m.status,
        clientMessageId: m.client_message_id,
        createdAt: m.created_at,
        updatedAt: m.updated_at,
      };

      if (sources && sources.length > 0) {
        resMsg.sources = sources;
      }
      if (run) {
        resMsg.run = run;
      }

      return resMsg;
    });
  }

  async sendMessageNonStreaming(
    userId: string,
    dto: SendMessageDto
  ): Promise<{ userMessage: MessageDto; assistantMessage: MessageDto }> {
    const chatCheck = await pool.query<{ id: string }>(
      "SELECT id FROM chat_sessions WHERE id = $1 AND user_id = $2",
      [dto.chatId, userId]
    );

    if (chatCheck.rowCount === 0) {
      throw AppError.notFound("Chat session not found");
    }

    const client = await pool.connect();
    try {
      await client.query("BEGIN");

      const userMsgResult = await client.query<{
        id: string;
        chat_id: string;
        role: "user";
        content: string;
        status: "completed";
        client_message_id: string | null;
        created_at: Date;
        updated_at: Date;
      }>(
        `INSERT INTO messages (chat_id, user_id, sender_id, role, content, status, client_message_id)
         VALUES ($1, $2, $2, 'user', $3, 'completed', $4)
         RETURNING id, chat_id, role, content, status, client_message_id, created_at, updated_at`,
        [dto.chatId, userId, dto.content.trim(), dto.clientMessageId ?? null]
      );

      const userMsg = userMsgResult.rows[0];
      if (!userMsg) {
        throw AppError.internal("Failed to save user message");
      }

      await client.query(
        "UPDATE chat_sessions SET last_message_at = NOW(), updated_at = NOW() WHERE id = $1",
        [dto.chatId]
      );

      await client.query("COMMIT");

      const startTime = Date.now();
      const context = await ragService.retrieveContext(userId, dto.chatId, dto.content.trim());
      const history = await ragService.getRecentChatHistory(dto.chatId, 8);

      const openAiMessages: Array<{ role: "system" | "user" | "assistant"; content: string }> = [
        { role: "system", content: context.systemPrompt },
        ...history,
        { role: "user", content: dto.content.trim() },
      ];

      const completion = await this.openai.chat.completions.create({
        model: env.OPENAI_CHAT_MODEL,
        messages: openAiMessages,
      });

      const latencyMs = Date.now() - startTime;
      const assistantText = completion.choices[0]?.message?.content || "I am unable to answer at this time.";

      await client.query("BEGIN");

      const assistantMsgResult = await client.query<{
        id: string;
        chat_id: string;
        role: "assistant";
        content: string;
        status: "completed";
        client_message_id: string | null;
        created_at: Date;
        updated_at: Date;
      }>(
        `INSERT INTO messages (chat_id, user_id, sender_id, role, content, status)
         VALUES ($1, $2, NULL, 'assistant', $3, 'completed')
         RETURNING id, chat_id, role, content, status, client_message_id, created_at, updated_at`,
        [dto.chatId, userId, assistantText]
      );

      const assistantMsg = assistantMsgResult.rows[0];
      if (!assistantMsg) {
        throw AppError.internal("Failed to save assistant message");
      }

      const promptTokens = completion.usage?.prompt_tokens ?? 0;
      const completionTokens = completion.usage?.completion_tokens ?? 0;
      const totalTokens = completion.usage?.total_tokens ?? 0;

      const provider = env.OPENAI_BASE_URL?.includes("generativelanguage.googleapis.com")
        ? "gemini"
        : "openai";

      const runResult = await client.query<{ id: string }>(
        `INSERT INTO assistant_runs (
           message_id, user_id, provider, model, prompt_tokens,
           completion_tokens, total_tokens, latency_ms, status
         )
         VALUES ($1, $2, $3, $4, $5, $6, $7, $8, 'completed')
         RETURNING id`,
        [
          assistantMsg.id,
          userId,
          provider,
          env.OPENAI_CHAT_MODEL,
          promptTokens,
          completionTokens,
          totalTokens,
          latencyMs,
        ]
      );

      const uniqueSources: MessageSourceDto[] = [];
      const seenChunks = new Set<string>();

      for (const s of context.sources) {
        if (!seenChunks.has(s.chunkId)) {
          seenChunks.add(s.chunkId);
          uniqueSources.push(s);
        }
      }

      for (let rank = 1; rank <= uniqueSources.length; rank++) {
        const s = uniqueSources[rank - 1]!;
        await client.query(
          `INSERT INTO message_sources (
             message_id, chat_id, document_version_id, chunk_id,
             user_id, rank, similarity_score, citation_metadata
           )
           VALUES ($1, $2, $3, $4, $5, $6, $7, $8)`,
          [
            assistantMsg.id,
            dto.chatId,
            s.documentVersionId,
            s.chunkId,
            userId,
            rank,
            s.similarityScore,
            JSON.stringify({
              title: s.documentTitle,
              filename: s.originalFilename,
              pageStart: s.pageStart,
              pageEnd: s.pageEnd,
            }),
          ]
        );
      }

      await client.query(
        "UPDATE chat_sessions SET last_message_at = NOW(), updated_at = NOW() WHERE id = $1",
        [dto.chatId]
      );

      await client.query("COMMIT");

      const userMessageDto: MessageDto = {
        id: userMsg.id,
        chatId: userMsg.chat_id,
        role: userMsg.role,
        content: userMsg.content,
        status: userMsg.status,
        clientMessageId: userMsg.client_message_id,
        createdAt: userMsg.created_at,
        updatedAt: userMsg.updated_at,
      };

      const assistantMessageDto: MessageDto = {
        id: assistantMsg.id,
        chatId: assistantMsg.chat_id,
        role: assistantMsg.role,
        content: assistantMsg.content,
        status: assistantMsg.status,
        clientMessageId: assistantMsg.client_message_id,
        createdAt: assistantMsg.created_at,
        updatedAt: assistantMsg.updated_at,
        sources: uniqueSources,
        run: {
          id: runResult.rows[0]?.id ?? "",
          model: env.OPENAI_CHAT_MODEL,
          promptTokens,
          completionTokens,
          totalTokens,
          latencyMs,
        },
      };

      return {
        userMessage: userMessageDto,
        assistantMessage: assistantMessageDto,
      };
    } catch (err) {
      await client.query("ROLLBACK");
      throw err;
    } finally {
      client.release();
    }
  }

  async deleteMessage(userId: string, messageId: string): Promise<void> {
    const result = await pool.query(
      "DELETE FROM messages WHERE id = $1 AND user_id = $2",
      [messageId, userId]
    );

    if (result.rowCount === 0) {
      throw AppError.notFound("Message not found");
    }
  }
}

export const messageService = new MessageService();
