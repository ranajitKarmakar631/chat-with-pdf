import { z } from "zod";

export const uploadPdfSchema = z.object({
  title: z
    .string()
    .trim()
    .min(1, "Title cannot be empty")
    .max(255, "Title cannot exceed 255 characters")
    .optional(),
  description: z
    .string()
    .trim()
    .max(2000, "Description cannot exceed 2000 characters")
    .optional(),
});

export const uploadVersionParamsSchema = z.object({
  documentId: z.string().uuid("Invalid document ID format"),
});

export const presignedUrlSchema = z.object({
  filename: z
    .string({ message: "Filename is required" })
    .trim()
    .min(1, "Filename cannot be empty")
    .max(255, "Filename cannot exceed 255 characters")
    .refine((name) => name.toLowerCase().endsWith(".pdf"), {
      message: "Only PDF files are supported (.pdf extension required)",
    }),
  fileSizeBytes: z
    .coerce
    .number({ message: "File size is required" })
    .int()
    .positive("File size must be positive"),
  documentId: z.string().uuid("Invalid document ID format").optional(),
});
