import type { Readable } from "node:stream";
import type { BucketItemStat } from "minio";
import { minioClient, DEFAULT_BUCKET } from "./storage.client.js";

export interface UploadOptions {
  bucketName?: string;
  objectName: string;
  file: Buffer | Readable | string;
  size?: number;
  contentType?: string;
  metadata?: Record<string, string>;
}

export interface UploadResult {
  etag: string;
  versionId: string | null;
}

export class StorageService {
  constructor(
    private readonly client = minioClient,
    private readonly defaultBucket = DEFAULT_BUCKET
  ) {}

  async ensureBucketExists(bucketName: string = this.defaultBucket): Promise<void> {
    const exists = await this.client.bucketExists(bucketName);
    if (!exists) {
      await this.client.makeBucket(bucketName);
    }
  }

  async uploadFile({
    bucketName = this.defaultBucket,
    objectName,
    file,
    size,
    contentType = "application/pdf",
    metadata = {},
  }: UploadOptions): Promise<UploadResult> {
    await this.ensureBucketExists(bucketName);

    const metaData: Record<string, string> = {
      "Content-Type": contentType,
      ...metadata,
    };

    let calculatedSize = size;
    if (calculatedSize === undefined) {
      if (Buffer.isBuffer(file)) {
        calculatedSize = file.length;
      } else if (typeof file === "string") {
        calculatedSize = Buffer.byteLength(file, "utf8");
      }
    }

    const result = await this.client.putObject(
      bucketName,
      objectName,
      file,
      calculatedSize,
      metaData
    );

    return {
      etag: result.etag,
      versionId: result.versionId ?? null,
    };
  }

  async getFileStream(
    objectName: string,
    bucketName: string = this.defaultBucket
  ): Promise<Readable> {
    return (await this.client.getObject(bucketName, objectName)) as unknown as Readable;
  }

  async getFileBuffer(
    objectName: string,
    bucketName: string = this.defaultBucket
  ): Promise<Buffer> {
    const stream = await this.getFileStream(objectName, bucketName);
    const chunks: Buffer[] = [];

    return new Promise<Buffer>((resolve, reject) => {
      stream.on("data", (chunk: Buffer | Uint8Array) => chunks.push(Buffer.from(chunk)));
      stream.on("error", (err) => reject(err));
      stream.on("end", () => resolve(Buffer.concat(chunks)));
    });
  }

  async getPresignedDownloadUrl(
    objectName: string,
    expirySeconds: number = 3600,
    bucketName: string = this.defaultBucket
  ): Promise<string> {
    return await this.client.presignedGetObject(bucketName, objectName, expirySeconds);
  }

  async getPresignedUploadUrl(
    objectName: string,
    expirySeconds: number = 900,
    bucketName: string = this.defaultBucket
  ): Promise<string> {
    return await this.client.presignedPutObject(bucketName, objectName, expirySeconds);
  }

  async deleteFile(
    objectName: string,
    bucketName: string = this.defaultBucket
  ): Promise<void> {
    await this.client.removeObject(bucketName, objectName);
  }

  async getFileStat(
    objectName: string,
    bucketName: string = this.defaultBucket
  ): Promise<BucketItemStat> {
    return await this.client.statObject(bucketName, objectName);
  }

  async fileExists(
    objectName: string,
    bucketName: string = this.defaultBucket
  ): Promise<boolean> {
    try {
      await this.getFileStat(objectName, bucketName);
      return true;
    } catch (error: unknown) {
      const minioError = error as { code?: string };
      if (minioError.code === "NotFound" || minioError.code === "NoSuchKey") {
        return false;
      }
      throw error;
    }
  }
}

export const storageService = new StorageService();

export default storageService;
