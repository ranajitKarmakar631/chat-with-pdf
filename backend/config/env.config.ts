import dotenv from "dotenv";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { z } from "zod";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

dotenv.config({ path: path.resolve(__dirname, "../.env") });
dotenv.config();

const booleanSchema = z.preprocess((val) => {
  if (typeof val === "boolean") return val;
  if (typeof val === "string") {
    const trimmed = val.trim().toLowerCase();
    if (trimmed === "true" || trimmed === "1") return true;
    if (trimmed === "false" || trimmed === "0") return false;
  }
  return val;
}, z.boolean());

export const envSchema = z.preprocess(
  (raw) => {
    if (typeof raw !== "object" || raw === null) return raw;
    const copy = { ...(raw as Record<string, unknown>) };
    const geminiKey = typeof copy.GEMINI_API_KEY === "string" ? copy.GEMINI_API_KEY.trim() : "";
    const openaiKey = typeof copy.OPENAI_API_KEY === "string" ? copy.OPENAI_API_KEY.trim() : "";

    if (geminiKey) {
      if (!openaiKey || openaiKey === "replace_me") {
        copy.OPENAI_API_KEY = geminiKey;
      }
      if (!copy.OPENAI_BASE_URL) {
        copy.OPENAI_BASE_URL = "https://generativelanguage.googleapis.com/v1beta/openai/";
      }
      if (!copy.OPENAI_CHAT_MODEL || copy.OPENAI_CHAT_MODEL === "gpt-4o-mini") {
        copy.OPENAI_CHAT_MODEL = "gemini-3.5-flash";
      }
      if (!copy.OPENAI_EMBEDDING_MODEL || copy.OPENAI_EMBEDDING_MODEL === "text-embedding-3-small") {
        copy.OPENAI_EMBEDDING_MODEL = "gemini-embedding-001";
      }
    }
    return copy;
  },
  z
    .object({
      NODE_ENV: z.enum(["development", "test", "production"]).default("development"),
      PORT: z.coerce.number().int().positive().default(3000),
      HOST: z.string().default("0.0.0.0"),
      CORS_ORIGIN: z.string().default("*"),
      DATABASE_URL: z.string().min(1, "DATABASE_URL cannot be empty"),
      REDIS_URL: z.string().min(1, "REDIS_URL cannot be empty").default("redis://localhost:6379"),
      JWT_ACCESS_SECRET: z.string().default("dev_jwt_access_secret_key_change_in_production"),
      JWT_ACCESS_EXPIRES_IN: z.string().default("15m"),
      JWT_REFRESH_SECRET: z.string().default("dev_jwt_refresh_secret_key_change_in_production"),
      JWT_REFRESH_EXPIRES_IN: z.string().default("7d"),
      GEMINI_API_KEY: z.string().optional(),
      OPENAI_API_KEY: z.string().min(1, "OPENAI_API_KEY or GEMINI_API_KEY cannot be empty"),
      OPENAI_BASE_URL: z.string().optional(),
      OPENAI_CHAT_MODEL: z.string().default("gpt-4o-mini"),
      OPENAI_EMBEDDING_MODEL: z.string().default("text-embedding-3-small"),
      EMBEDDING_DIMENSIONS: z.coerce.number().int().positive().default(1536),
      S3_ENDPOINT: z.string().min(1, "S3_ENDPOINT cannot be empty"),
      S3_REGION: z.string().default("us-east-1"),
      S3_BUCKET: z.string().min(1, "S3_BUCKET cannot be empty").default("docmind-documents"),
      S3_ACCESS_KEY: z.string().min(1, "S3_ACCESS_KEY cannot be empty").default("minioadmin"),
      S3_SECRET_KEY: z.string().min(1, "S3_SECRET_KEY cannot be empty").default("minioadmin_local_only"),
      S3_FORCE_PATH_STYLE: booleanSchema.default(true),
      MAX_UPLOAD_MB: z.coerce.number().int().positive().default(25),
      CHUNK_SIZE: z.coerce.number().int().positive().default(900),
      CHUNK_OVERLAP: z.coerce.number().int().nonnegative().default(150),
      RETRIEVAL_TOP_K: z.coerce.number().int().positive().default(6),
    })
    .refine((data) => data.CHUNK_OVERLAP < data.CHUNK_SIZE, {
      message: "CHUNK_OVERLAP must be strictly less than CHUNK_SIZE",
      path: ["CHUNK_OVERLAP"],
    })
    .refine(
      (data) => {
        if (data.NODE_ENV === "production" && data.OPENAI_API_KEY === "replace_me") {
          return false;
        }
        return true;
      },
      {
        message: "OPENAI_API_KEY or GEMINI_API_KEY cannot be 'replace_me' in production mode",
        path: ["OPENAI_API_KEY"],
      }
    )
);

export type Env = z.infer<typeof envSchema>;

export function validateEnv(envInput: Record<string, unknown> = process.env): Env {
  const result = envSchema.safeParse(envInput);

  if (!result.success) {
    const errorDetails = result.error.issues
      .map((issue) => `  - [${issue.path.join(".") || "root"}]: ${issue.message}`)
      .join("\n");

    const message = `Invalid configuration:\n${errorDetails}`;
    throw new Error(message);
  }

  return result.data;
}

export const env: Env = validateEnv();

export const isProduction = env.NODE_ENV === "production";
export const isDevelopment = env.NODE_ENV === "development";
export const isTest = env.NODE_ENV === "test";

export default env;
