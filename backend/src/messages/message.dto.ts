import type { z } from "zod";
import type {
  sendMessageSchema,
  getMessagesParamSchema,
  messageIdParamSchema,
} from "./message.schema.js";
import type { ApiSuccessResponse } from "../../utils/helper/apiResponse.js";

export type SendMessageDto = z.infer<typeof sendMessageSchema>;
export type GetMessagesParamDto = z.infer<typeof getMessagesParamSchema>;
export type MessageIdParamDto = z.infer<typeof messageIdParamSchema>;

export interface MessageSourceDto {
  chunkId: string;
  documentVersionId: string;
  documentTitle: string;
  originalFilename: string;
  rank: number;
  similarityScore: number | null;
  pageStart: number | null;
  pageEnd: number | null;
  content: string;
}

export interface AssistantRunDto {
  id: string;
  model: string;
  promptTokens: number;
  completionTokens: number;
  totalTokens: number;
  latencyMs: number | null;
}

export interface MessageDto {
  id: string;
  chatId: string;
  role: "user" | "assistant" | "system" | "tool";
  content: string;
  status: "pending" | "streaming" | "completed" | "failed";
  clientMessageId: string | null;
  createdAt: Date;
  updatedAt: Date;
  sources?: MessageSourceDto[];
  run?: AssistantRunDto;
}

export type MessagesListResponseDto = ApiSuccessResponse<{
  messages: MessageDto[];
}>;

export type SendMessageResponseDto = ApiSuccessResponse<{
  userMessage: MessageDto;
  assistantMessage: MessageDto;
}>;
