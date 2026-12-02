import { Client } from "minio";
import { env } from "../../config/env.config.js";

export function parseS3Endpoint(endpointStr: string): {
  endPoint: string;
  port: number;
  useSSL: boolean;
} {
  const normalized = endpointStr.includes("://") ? endpointStr : `http://${endpointStr}`;
  const url = new URL(normalized);

  const useSSL = url.protocol === "https:";
  const port = url.port ? parseInt(url.port, 10) : (useSSL ? 443 : 80);
  const endPoint = url.hostname;

  return { endPoint, port, useSSL };
}

const { endPoint, port, useSSL } = parseS3Endpoint(env.S3_ENDPOINT);

export const minioClient = new Client({
  endPoint,
  port,
  useSSL,
  accessKey: env.S3_ACCESS_KEY,
  secretKey: env.S3_SECRET_KEY,
  region: env.S3_REGION,
  pathStyle: env.S3_FORCE_PATH_STYLE,
});

export const DEFAULT_BUCKET: string = env.S3_BUCKET;

export default minioClient;
