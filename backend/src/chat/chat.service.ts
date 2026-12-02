import { pool } from "../database/db.js";
import { AppError } from "../../utils/helper/appError.js";
import type {
  CreateChatDto,
  UpdateChatDto,
  AttachDocumentDto,
  ChatSessionDto,
  ChatDocumentItemDto,
} from "./chat.dto.js";

export class ChatService {
  async createChat(userId: string, dto: CreateChatDto): Promise<ChatSessionDto> {
    const client = await pool.connect();
    try {
      await client.query("BEGIN");

      let defaultTitle = dto.title?.trim();

      if (!defaultTitle && dto.documentIds && dto.documentIds.length > 0) {
        const firstDoc = await client.query<{ title: string }>(
          "SELECT title FROM documents WHERE id = $1 AND user_id = $2 AND deleted_at IS NULL",
          [dto.documentIds[0], userId]
        );
        if (firstDoc.rows[0]) {
          defaultTitle = `Chat with ${firstDoc.rows[0].title}`;
        }
      }

      const title = defaultTitle || "New Chat";

      const chatResult = await client.query<{
        id: string;
        user_id: string;
        title: string;
        status: "active" | "archived";
        last_message_at: Date | null;
        created_at: Date;
        updated_at: Date;
      }>(
        `INSERT INTO chat_sessions (user_id, title)
         VALUES ($1, $2)
         RETURNING id, user_id, title, status, last_message_at, created_at, updated_at`,
        [userId, title]
      );

      const chat = chatResult.rows[0];
      if (!chat) {
        throw AppError.internal("Failed to create chat session");
      }

      const attachedDocs: ChatDocumentItemDto[] = [];

      if (dto.documentIds && dto.documentIds.length > 0) {
        for (const docId of dto.documentIds) {
          const versionResult = await client.query<{
            id: string;
            document_id: string;
            version_number: number;
            original_filename: string;
            title: string;
          }>(
            `SELECT v.id, v.document_id, v.version_number, v.original_filename, d.title
             FROM document_versions v
             JOIN documents d ON d.id = v.document_id
             WHERE v.document_id = $1 AND v.user_id = $2 AND d.deleted_at IS NULL
             ORDER BY v.version_number DESC
             LIMIT 1`,
            [docId, userId]
          );

          const version = versionResult.rows[0];
          if (version) {
            await client.query(
              `INSERT INTO chat_documents (chat_id, document_version_id, user_id)
               VALUES ($1, $2, $3)
               ON CONFLICT (chat_id, document_version_id) DO NOTHING`,
              [chat.id, version.id, userId]
            );

            attachedDocs.push({
              documentId: version.document_id,
              documentVersionId: version.id,
              title: version.title,
              filename: version.original_filename,
              versionNumber: version.version_number,
              addedAt: new Date(),
            });
          }
        }
      }

      await client.query("COMMIT");

      return {
        id: chat.id,
        userId: chat.user_id,
        title: chat.title,
        status: chat.status,
        lastMessageAt: chat.last_message_at,
        createdAt: chat.created_at,
        updatedAt: chat.updated_at,
        documents: attachedDocs,
      };
    } catch (error) {
      await client.query("ROLLBACK");
      throw error;
    } finally {
      client.release();
    }
  }

  async listChats(userId: string): Promise<ChatSessionDto[]> {
    const chatsResult = await pool.query<{
      id: string;
      user_id: string;
      title: string;
      status: "active" | "archived";
      last_message_at: Date | null;
      created_at: Date;
      updated_at: Date;
    }>(
      `SELECT id, user_id, title, status, last_message_at, created_at, updated_at
       FROM chat_sessions
       WHERE user_id = $1
       ORDER BY last_message_at DESC NULLS LAST, created_at DESC`,
      [userId]
    );

    const chatIds = chatsResult.rows.map((c) => c.id);
    if (chatIds.length === 0) {
      return [];
    }

    const docsResult = await pool.query<{
      chat_id: string;
      document_id: string;
      document_version_id: string;
      title: string;
      original_filename: string;
      version_number: number;
      added_at: Date;
    }>(
      `SELECT cd.chat_id, cd.document_version_id, cd.added_at,
              dv.document_id, dv.original_filename, dv.version_number,
              d.title
       FROM chat_documents cd
       JOIN document_versions dv ON dv.id = cd.document_version_id
       JOIN documents d ON d.id = dv.document_id
       WHERE cd.chat_id = ANY($1::uuid[]) AND cd.user_id = $2`,
      [chatIds, userId]
    );

    const docsByChat = new Map<string, ChatDocumentItemDto[]>();
    for (const row of docsResult.rows) {
      const list = docsByChat.get(row.chat_id) ?? [];
      list.push({
        documentId: row.document_id,
        documentVersionId: row.document_version_id,
        title: row.title,
        filename: row.original_filename,
        versionNumber: row.version_number,
        addedAt: row.added_at,
      });
      docsByChat.set(row.chat_id, list);
    }

    return chatsResult.rows.map((c) => ({
      id: c.id,
      userId: c.user_id,
      title: c.title,
      status: c.status,
      lastMessageAt: c.last_message_at,
      createdAt: c.created_at,
      updatedAt: c.updated_at,
      documents: docsByChat.get(c.id) ?? [],
    }));
  }

  async getChat(userId: string, chatId: string): Promise<ChatSessionDto> {
    const chatResult = await pool.query<{
      id: string;
      user_id: string;
      title: string;
      status: "active" | "archived";
      last_message_at: Date | null;
      created_at: Date;
      updated_at: Date;
    }>(
      `SELECT id, user_id, title, status, last_message_at, created_at, updated_at
       FROM chat_sessions
       WHERE id = $1 AND user_id = $2
       LIMIT 1`,
      [chatId, userId]
    );

    const chat = chatResult.rows[0];
    if (!chat) {
      throw AppError.notFound("Chat session not found");
    }

    const docsResult = await pool.query<{
      document_id: string;
      document_version_id: string;
      title: string;
      original_filename: string;
      version_number: number;
      added_at: Date;
    }>(
      `SELECT cd.document_version_id, cd.added_at,
              dv.document_id, dv.original_filename, dv.version_number,
              d.title
       FROM chat_documents cd
       JOIN document_versions dv ON dv.id = cd.document_version_id
       JOIN documents d ON d.id = dv.document_id
       WHERE cd.chat_id = $1 AND cd.user_id = $2`,
      [chatId, userId]
    );

    const documents: ChatDocumentItemDto[] = docsResult.rows.map((row) => ({
      documentId: row.document_id,
      documentVersionId: row.document_version_id,
      title: row.title,
      filename: row.original_filename,
      versionNumber: row.version_number,
      addedAt: row.added_at,
    }));

    return {
      id: chat.id,
      userId: chat.user_id,
      title: chat.title,
      status: chat.status,
      lastMessageAt: chat.last_message_at,
      createdAt: chat.created_at,
      updatedAt: chat.updated_at,
      documents,
    };
  }

  async updateChat(userId: string, chatId: string, dto: UpdateChatDto): Promise<ChatSessionDto> {
    const fields: string[] = [];
    const values: unknown[] = [chatId, userId];

    if (dto.title !== undefined) {
      values.push(dto.title);
      fields.push(`title = $${values.length}`);
    }

    if (dto.status !== undefined) {
      values.push(dto.status);
      fields.push(`status = $${values.length}`);
    }

    if (fields.length > 0) {
      fields.push("updated_at = NOW()");
      const updateQuery = `
        UPDATE chat_sessions
        SET ${fields.join(", ")}
        WHERE id = $1 AND user_id = $2
      `;
      const result = await pool.query(updateQuery, values);
      if (result.rowCount === 0) {
        throw AppError.notFound("Chat session not found");
      }
    }

    return this.getChat(userId, chatId);
  }

  async deleteChat(userId: string, chatId: string): Promise<void> {
    const result = await pool.query(
      "DELETE FROM chat_sessions WHERE id = $1 AND user_id = $2",
      [chatId, userId]
    );

    if (result.rowCount === 0) {
      throw AppError.notFound("Chat session not found");
    }
  }

  async attachDocument(
    userId: string,
    chatId: string,
    dto: AttachDocumentDto
  ): Promise<ChatSessionDto> {
    await this.getChat(userId, chatId);

    let versionId = dto.documentVersionId;

    if (!versionId) {
      const vResult = await pool.query<{ id: string }>(
        `SELECT id
         FROM document_versions
         WHERE document_id = $1 AND user_id = $2
         ORDER BY version_number DESC
         LIMIT 1`,
        [dto.documentId, userId]
      );
      if (!vResult.rows[0]) {
        throw AppError.notFound("Document not found");
      }
      versionId = vResult.rows[0].id;
    }

    await pool.query(
      `INSERT INTO chat_documents (chat_id, document_version_id, user_id)
       VALUES ($1, $2, $3)
       ON CONFLICT (chat_id, document_version_id) DO NOTHING`,
      [chatId, versionId, userId]
    );

    return this.getChat(userId, chatId);
  }

  async detachDocument(userId: string, chatId: string, documentId: string): Promise<ChatSessionDto> {
    await this.getChat(userId, chatId);

    await pool.query(
      `DELETE FROM chat_documents
       WHERE chat_id = $1 AND user_id = $2 AND document_version_id IN (
         SELECT id FROM document_versions WHERE document_id = $3 AND user_id = $2
       )`,
      [chatId, userId, documentId]
    );

    return this.getChat(userId, chatId);
  }
}

export const chatService = new ChatService();
