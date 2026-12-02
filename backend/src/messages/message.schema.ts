import { z } from "zod";

export const sendMessageSchema = z.object({
  chatId: z.string().uuid("Invalid chat ID"),
  content: z
    .string({ message: "Content is required" })
    .trim()
    .min(1, "Message content cannot be empty")
    .max(10000, "Message content cannot exceed 10000 characters"),
  stream: z.boolean().default(true),
  clientMessageId: z.string().uuid().optional(),
});

export const getMessagesParamSchema = z.object({
  chatId: z.string().uuid("Invalid chat ID"),
});

export const messageIdParamSchema = z.object({
  id: z.string().uuid("Invalid message ID"),
});
