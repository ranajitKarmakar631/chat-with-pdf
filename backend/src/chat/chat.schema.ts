import { z } from "zod";

export const createChatSchema = z.object({
  title: z
    .string()
    .trim()
    .min(1, "Title cannot be empty")
    .max(255, "Title cannot exceed 255 characters")
    .optional(),
  documentIds: z.array(z.string().uuid("Invalid document ID")).optional(),
});

export const updateChatSchema = z.object({
  title: z
    .string()
    .trim()
    .min(1, "Title cannot be empty")
    .max(255, "Title cannot exceed 255 characters")
    .optional(),
  status: z.enum(["active", "archived"]).optional(),
});

export const chatIdParamSchema = z.object({
  id: z.string().uuid("Invalid chat ID"),
});

export const attachDocumentSchema = z.object({
  documentId: z.string().uuid("Invalid document ID"),
  documentVersionId: z.string().uuid("Invalid document version ID").optional(),
});

export const detachDocumentParamsSchema = z.object({
  id: z.string().uuid("Invalid chat ID"),
  documentId: z.string().uuid("Invalid document ID"),
});
