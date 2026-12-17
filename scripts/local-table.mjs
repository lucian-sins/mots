#!/usr/bin/env node
/**
 * Create the Frenki table (same shape as infra/dynamodb.yaml).
 *
 *   docker run -p 8000:8000 amazon/dynamodb-local   # then:
 *   node scripts/local-table.mjs
 *
 * Point it at real AWS by unsetting DYNAMODB_ENDPOINT and using your own
 * credentials (preferred alternative: deploy infra/dynamodb.yaml with
 * CloudFormation).
 */

import { CreateTableCommand, DynamoDBClient } from "@aws-sdk/client-dynamodb";

const endpoint = process.env.DYNAMODB_ENDPOINT ?? "http://localhost:8000";
const table = process.env.DYNAMODB_TABLE ?? "FrenkiApp";
const region = process.env.AWS_REGION ?? "eu-west-1";

const client = new DynamoDBClient({ region, endpoint });

try {
  await client.send(
    new CreateTableCommand({
      TableName: table,
      BillingMode: "PAY_PER_REQUEST",
      TimeToLiveSpecification: { AttributeName: "ttl", Enabled: true },
      AttributeDefinitions: [
        { AttributeName: "PK", AttributeType: "S" },
        { AttributeName: "SK", AttributeType: "S" },
        { AttributeName: "gsi1pk", AttributeType: "S" },
        { AttributeName: "gsi1sk", AttributeType: "S" },
      ],
      KeySchema: [
        { AttributeName: "PK", KeyType: "HASH" },
        { AttributeName: "SK", KeyType: "RANGE" },
      ],
      GlobalSecondaryIndexes: [
        {
          IndexName: "GSI1",
          KeySchema: [
            { AttributeName: "gsi1pk", KeyType: "HASH" },
            { AttributeName: "gsi1sk", KeyType: "RANGE" },
          ],
          Projection: { ProjectionType: "ALL" },
        },
      ],
    }),
  );
  console.log(`Table "${table}" created (${endpoint}) with GSI1 and TTL on "ttl".`);
} catch (error) {
  if (error?.name === "ResourceInUseException") {
    console.log(`Table "${table}" already exists — nothing to do.`);
  } else {
    console.error(error);
    process.exitCode = 1;
  }
}
