import type { z } from "zod";
import type {
  createChatSchema,
  updateChatSchema,
  chatIdParamSchema,
  attachDocumentSchema,
  detachDocumentParamsSchema,
} from "./chat.schema.js";
import type { ApiSuccessResponse } from "../../utils/helper/apiResponse.js";

export type CreateChatDto = z.infer<typeof createChatSchema>;
export type UpdateChatDto = z.infer<typeof updateChatSchema>;
export type ChatIdParamDto = z.infer<typeof chatIdParamSchema>;
export type AttachDocumentDto = z.infer<typeof attachDocumentSchema>;
export type DetachDocumentParamsDto = z.infer<typeof detachDocumentParamsSchema>;

export interface ChatDocumentItemDto {
  documentId: string;
  documentVersionId: string;
  title: string;
  filename: string;
  versionNumber: number;
  addedAt: Date;
}

export interface ChatSessionDto {
  id: string;
  userId: string;
  title: string;
  status: "active" | "archived";
  lastMessageAt: Date | null;
  createdAt: Date;
  updatedAt: Date;
  documents: ChatDocumentItemDto[];
}

export type ChatSessionResponseDto = ApiSuccessResponse<{ chat: ChatSessionDto }>;
export type ChatSessionListResponseDto = ApiSuccessResponse<{ chats: ChatSessionDto[] }>;
