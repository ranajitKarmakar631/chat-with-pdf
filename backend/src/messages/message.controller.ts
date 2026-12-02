import type { Response, NextFunction } from "express";
import OpenAI from "openai";
import { pool } from "../database/db.js";
import { env } from "../../config/env.config.js";
import { AppError } from "../../utils/helper/appError.js";
import { sendSuccess, sendNoContent } from "../../utils/helper/apiResponse.js";
import type { AuthenticatedRequest } from "../../utils/helper/apiResponse.js";
import { messageService, MessageService } from "./message.service.js";
import { ragService } from "./rag.service.js";
import type { SendMessageDto, MessageSourceDto } from "./message.dto.js";

export class MessageController {
  private openai: OpenAI;

  constructor(private readonly service: MessageService = messageService) {
    this.openai = new OpenAI({
      apiKey: env.OPENAI_API_KEY,
      ...(env.OPENAI_BASE_URL ? { baseURL: env.OPENAI_BASE_URL } : {}),
    });
  }

  getMessages = async (
    req: AuthenticatedRequest<unknown, { chatId: string }>,
    res: Response,
    _next: NextFunction
  ): Promise<void> => {
    const userId = req.user!.id;
    const messages = await this.service.getMessages(userId, req.params.chatId);

    sendSuccess(res, {
      message: "Chat messages fetched successfully",
      data: { messages },
    });
  };

  sendMessage = async (
    req: AuthenticatedRequest<SendMessageDto>,
    res: Response,
    next: NextFunction
  ): Promise<void> => {
    const userId = req.user!.id;
    const { chatId, content, stream, clientMessageId } = req.body;

    if (stream === false) {
      const result = await this.service.sendMessageNonStreaming(userId, req.body);
      sendSuccess(res, {
        message: "Message processed successfully",
        data: result,
      });
      return;
    }

    const chatCheck = await pool.query<{ id: string }>(
      "SELECT id FROM chat_sessions WHERE id = $1 AND user_id = $2",
      [chatId, userId]
    );

    if (chatCheck.rowCount === 0) {
      throw AppError.notFound("Chat session not found");
    }

    const client = await pool.connect();
    let userMsgId = "";
    try {
      await client.query("BEGIN");

      const userMsgResult = await client.query<{ id: string }>(
        `INSERT INTO messages (chat_id, user_id, sender_id, role, content, status, client_message_id)
         VALUES ($1, $2, $2, 'user', $3, 'completed', $4)
         RETURNING id`,
        [chatId, userId, content.trim(), clientMessageId ?? null]
      );

      userMsgId = userMsgResult.rows[0]?.id ?? "";

      await client.query(
        "UPDATE chat_sessions SET last_message_at = NOW(), updated_at = NOW() WHERE id = $1",
        [chatId]
      );

      await client.query("COMMIT");
    } catch (err) {
      await client.query("ROLLBACK");
      client.release();
      return next(err);
    } finally {
      client.release();
    }

    res.setHeader("Content-Type", "text/event-stream");
    res.setHeader("Cache-Control", "no-cache");
    res.setHeader("Connection", "keep-alive");
    if (typeof res.flushHeaders === "function") {
      res.flushHeaders();
    }

    try {
      const startTime = Date.now();
      const context = await ragService.retrieveContext(userId, chatId, content.trim());
      const history = await ragService.getRecentChatHistory(chatId, 8);

      const uniqueSources: MessageSourceDto[] = [];
      const seenChunks = new Set<string>();
      for (const s of context.sources) {
        if (!seenChunks.has(s.chunkId)) {
          seenChunks.add(s.chunkId);
          uniqueSources.push(s);
        }
      }

      res.write(
        `data: ${JSON.stringify({
          event: "start",
          userMessageId: userMsgId,
          sources: uniqueSources,
        })}\n\n`
      );

      const openAiMessages: Array<{ role: "system" | "user" | "assistant"; content: string }> = [
        { role: "system", content: context.systemPrompt },
        ...history,
        { role: "user", content: content.trim() },
      ];

      const completionStream = await this.openai.chat.completions.create({
        model: env.OPENAI_CHAT_MODEL,
        messages: openAiMessages,
        stream: true,
        stream_options: { include_usage: true },
      });

      let fullAssistantText = "";
      let promptTokens = 0;
      let completionTokens = 0;
      let totalTokens = 0;

      for await (const chunk of completionStream) {
        const delta = chunk.choices[0]?.delta?.content ?? "";
        if (delta) {
          fullAssistantText += delta;
          res.write(`data: ${JSON.stringify({ event: "token", token: delta })}\n\n`);
        }
        if (chunk.usage) {
          promptTokens = chunk.usage.prompt_tokens ?? 0;
          completionTokens = chunk.usage.completion_tokens ?? 0;
          totalTokens = chunk.usage.total_tokens ?? 0;
        }
      }

      const latencyMs = Date.now() - startTime;
      const saveClient = await pool.connect();
      let assistantMsgId = "";

      try {
        await saveClient.query("BEGIN");

        const assistantMsgResult = await saveClient.query<{ id: string }>(
          `INSERT INTO messages (chat_id, user_id, sender_id, role, content, status)
           VALUES ($1, $2, NULL, 'assistant', $3, 'completed')
           RETURNING id`,
          [chatId, userId, fullAssistantText || "I am unable to answer at this time."]
        );

        assistantMsgId = assistantMsgResult.rows[0]?.id ?? "";

        const provider = env.OPENAI_BASE_URL?.includes("generativelanguage.googleapis.com")
          ? "gemini"
          : "openai";

        await saveClient.query(
          `INSERT INTO assistant_runs (
             message_id, user_id, provider, model, prompt_tokens,
             completion_tokens, total_tokens, latency_ms, status
           )
           VALUES ($1, $2, $3, $4, $5, $6, $7, $8, 'completed')`,
          [
            assistantMsgId,
            userId,
            provider,
            env.OPENAI_CHAT_MODEL,
            promptTokens,
            completionTokens,
            totalTokens,
            latencyMs,
          ]
        );

        for (let rank = 1; rank <= uniqueSources.length; rank++) {
          const s = uniqueSources[rank - 1]!;
          await saveClient.query(
            `INSERT INTO message_sources (
               message_id, chat_id, document_version_id, chunk_id,
               user_id, rank, similarity_score, citation_metadata
             )
             VALUES ($1, $2, $3, $4, $5, $6, $7, $8)`,
            [
              assistantMsgId,
              chatId,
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

        await saveClient.query(
          "UPDATE chat_sessions SET last_message_at = NOW(), updated_at = NOW() WHERE id = $1",
          [chatId]
        );

        await saveClient.query("COMMIT");
      } catch (saveErr) {
        await saveClient.query("ROLLBACK");
        throw saveErr;
      } finally {
        saveClient.release();
      }

      res.write(
        `data: ${JSON.stringify({
          event: "done",
          messageId: assistantMsgId,
          content: fullAssistantText,
        })}\n\n`
      );
      res.end();
    } catch (streamError) {
      const errMsg = streamError instanceof Error ? streamError.message : "Error streaming response";
      res.write(`data: ${JSON.stringify({ event: "error", error: errMsg })}\n\n`);
      res.end();
    }
  };

  deleteMessage = async (
    req: AuthenticatedRequest<unknown, { id: string }>,
    res: Response,
    _next: NextFunction
  ): Promise<void> => {
    const userId = req.user!.id;
    await this.service.deleteMessage(userId, req.params.id);

    sendNoContent(res);
  };
}

export const messageController = new MessageController();
