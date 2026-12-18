import fs from "fs/promises";
import path from "path";
import crypto from "crypto";
import type { S3Client } from "@aws-sdk/client-s3";

const hasS3Config = Boolean(
  process.env.AWS_ACCESS_KEY_ID &&
  process.env.AWS_SECRET_ACCESS_KEY &&
  process.env.AWS_ENDPOINT_URL_S3
);

let cachedS3Client: S3Client | null = null;

async function getS3Client(): Promise<S3Client | null> {
  if (!hasS3Config) return null;
  if (cachedS3Client) return cachedS3Client;
  const { S3Client: S3ClientCtor } = await import("@aws-sdk/client-s3");
  cachedS3Client = new S3ClientCtor({
    endpoint: process.env.AWS_ENDPOINT_URL_S3,
    region: process.env.AWS_REGION || "ap-southeast-1",
    credentials: {
      accessKeyId: process.env.AWS_ACCESS_KEY_ID!,
      secretAccessKey: process.env.AWS_SECRET_ACCESS_KEY!,
    },
    forcePathStyle: true,
  });
  return cachedS3Client;
}

const LOCAL_STORAGE_DIR = path.join(process.cwd(), ".storage_temp");

let cachedBucketName: string | null = null;

export async function resolveBucketName(): Promise<string> {
  if (cachedBucketName) return cachedBucketName;

  const envBucket = process.env.STORAGE_BUCKET_NAME || "resume";
  const s3Client = await getS3Client();
  if (!s3Client) {
    cachedBucketName = envBucket;
    return envBucket;
  }

  try {
    const { ListBucketsCommand } = await import("@aws-sdk/client-s3");
    const res = await s3Client.send(new ListBucketsCommand({}));
    const found = res.Buckets?.find(
      (b) => b.Name === envBucket || b.Name === "resume" || b.Name === "resumes"
    );
    if (found?.Name) {
      cachedBucketName = found.Name;
      return cachedBucketName;
    }
  } catch (err) {
    console.warn("Could not list buckets to resolve name, defaulting to:", envBucket);
  }

  cachedBucketName = envBucket;
  return cachedBucketName;
}

async function ensureLocalDir() {
  try {
    await fs.mkdir(LOCAL_STORAGE_DIR, { recursive: true });
  } catch {
    // Ignore error if directory already exists
  }
}

export interface StorageResult {
  uploadUrl: string;
  storagePath: string;
  isLocal: boolean;
}

export async function createPresignedUploadUrl(
  userId: string,
  filename: string,
  contentType: string
): Promise<StorageResult> {
  const extension = path.extname(filename).toLowerCase();
  const uniqueId = crypto.randomUUID();
  // Namespace strictly by userId (Security Requirement §4)
  const storagePath = `resumes/${userId}/${uniqueId}${extension}`;

  const s3Client = await getS3Client();
  if (s3Client) {
    try {
      const [{ PutObjectCommand }, { getSignedUrl }, bucket] = await Promise.all([
        import("@aws-sdk/client-s3"),
        import("@aws-sdk/s3-request-presigner"),
        resolveBucketName(),
      ]);
      const command = new PutObjectCommand({
        Bucket: bucket,
        Key: storagePath,
        ContentType: contentType,
      });

      const uploadUrl = await getSignedUrl(s3Client, command, {
        expiresIn: 900, // 15 minutes
      });

      return {
        uploadUrl,
        storagePath,
        isLocal: false,
      };
    } catch (err) {
      console.warn("Failed to generate S3 presigned URL, using local fallback:", err);
    }
  }

  // Local fallback
  await ensureLocalDir();
  return {
    uploadUrl: `/api/upload-resume-direct?path=${encodeURIComponent(storagePath)}`,
    storagePath,
    isLocal: true,
  };
}

export async function saveLocalResumeBuffer(
  storagePath: string,
  buffer: Buffer,
  contentType?: string
): Promise<void> {
  await ensureLocalDir();
  const filePath = path.join(LOCAL_STORAGE_DIR, storagePath.replace(/\//g, "_"));
  await fs.writeFile(filePath, buffer);

  // If S3 is configured, also persist to S3 bucket from server side
  const s3Client = await getS3Client();
  if (s3Client) {
    try {
      const [{ PutObjectCommand }, bucket] = await Promise.all([
        import("@aws-sdk/client-s3"),
        resolveBucketName(),
      ]);
      const command = new PutObjectCommand({
        Bucket: bucket,
        Key: storagePath,
        Body: buffer,
        ContentType: contentType || "application/pdf",
      });
      await s3Client.send(command);
    } catch (s3Err) {
      console.warn("Could not mirror buffer to S3, local buffer retained:", s3Err);
    }
  }
}

export async function getResumeFileBuffer(storagePath: string): Promise<Buffer> {
  // Check local file first
  const localFilePath = path.join(LOCAL_STORAGE_DIR, storagePath.replace(/\//g, "_"));
  try {
    const data = await fs.readFile(localFilePath);
    return data;
  } catch {
    // Not found locally, attempt S3 download if configured
  }

  const s3Client = await getS3Client();
  if (s3Client) {
    const [{ GetObjectCommand }, bucket] = await Promise.all([
      import("@aws-sdk/client-s3"),
      resolveBucketName(),
    ]);
    const command = new GetObjectCommand({
      Bucket: bucket,
      Key: storagePath,
    });
    const response = await s3Client.send(command);
    if (!response.Body) {
      throw new Error(`Empty body returned from S3 for path: ${storagePath}`);
    }
    const byteArray = await response.Body.transformToByteArray();
    return Buffer.from(byteArray);
  }

  throw new Error(`Resume file not found at path: ${storagePath}`);
}

export async function deleteResumeFile(storagePath: string): Promise<void> {
  // 1. Delete local file if exists
  const localFilePath = path.join(LOCAL_STORAGE_DIR, storagePath.replace(/\//g, "_"));
  try {
    await fs.unlink(localFilePath);
  } catch {
    // Ignore if not present
  }

  // 2. Delete from S3 if configured (ADR-005, ADR-013)
  const s3Client = await getS3Client();
  if (s3Client) {
    try {
      const [{ DeleteObjectCommand }, bucket] = await Promise.all([
        import("@aws-sdk/client-s3"),
        resolveBucketName(),
      ]);
      const command = new DeleteObjectCommand({
        Bucket: bucket,
        Key: storagePath,
      });
      await s3Client.send(command);
    } catch (err) {
      console.error(`Failed to delete S3 resume file at ${storagePath}:`, err);
    }
  }
}
