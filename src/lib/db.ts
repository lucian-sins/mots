import { DynamoDBClient } from "@aws-sdk/client-dynamodb";
import { DynamoDBDocumentClient } from "@aws-sdk/lib-dynamodb";
import { AWS_REGION, TABLE } from "./config";

export { DynamoDBDocumentClient };

/**
 * Create a DynamoDB Document client.
 *
 * On Amazon Amplify, AWS credentials are picked up automatically from the
 * app's service role — no access keys are ever used or stored in the repo.
 * For local development set DYNAMODB_ENDPOINT=http://localhost:8000
 * (DynamoDB Local, no credentials needed).
 */
export function createDocumentClient(): DynamoDBDocumentClient {
  const endpoint = process.env.DYNAMODB_ENDPOINT;
  const client = new DynamoDBClient({
    region: AWS_REGION,
    ...(endpoint ? { endpoint } : {}),
  });
  return DynamoDBDocumentClient.from(client, {
    marshallOptions: { removeUndefinedValues: true },
  });
}

/** Shared client instance (SDK clients are lazy — no network at import time). */
export const doc = createDocumentClient();

export const table = TABLE;
