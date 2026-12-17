#!/usr/bin/env node
/**
 * Frenki admin — access list and accounts.
 *
 * Runs from your machine with your own AWS credentials; the web app has no
 * equivalent endpoint. For DynamoDB Local add DYNAMODB_ENDPOINT.
 *
 *   node scripts/admin.mjs list-allowlist
 *   node scripts/admin.mjs allow you@example.com
 *   node scripts/admin.mjs disallow you@example.com
 *   node scripts/admin.mjs users
 *   node scripts/admin.mjs reset-password you@example.com
 *       (deletes the account; the next login creates a new password)
 */

import { DynamoDBClient } from "@aws-sdk/client-dynamodb";
import {
  DeleteCommand,
  DynamoDBDocumentClient,
  PutCommand,
  ScanCommand,
} from "@aws-sdk/lib-dynamodb";

const table = process.env.DYNAMODB_TABLE ?? "FrenkiApp";
const region = process.env.AWS_REGION ?? "eu-west-1";

function makeClient() {
  const config = { region };
  if (process.env.DYNAMODB_ENDPOINT) config.endpoint = process.env.DYNAMODB_ENDPOINT;
  return DynamoDBDocumentClient.from(new DynamoDBClient(config));
}

const db = makeClient();

function usage() {
  console.log(`Frenki admin

Usage:
  node scripts/admin.mjs <command> [email]

Commands:
  list-allowlist            List every allowed email
  allow <email>             Add an email to the access list
  disallow <email>          Remove an email from the access list
  users                     List existing accounts
  reset-password <email>    Delete the account (next login creates a new password)

Environment:
  DYNAMODB_TABLE  (default FrenkiApp)
  AWS_REGION      (default eu-west-1)
  DYNAMODB_ENDPOINT (optional, for DynamoDB Local)
  Standard AWS credentials from the default provider chain.`);
}

async function listAllowlist() {
  const { Items } = await db.send(
    new ScanCommand({
      TableName: table,
      FilterExpression: "begins_with(PK, :p)",
      ExpressionAttributeValues: { ":p": "ALLOW#" },
    }),
  );
  const items = [...(Items ?? [])].sort((a, b) => String(a.email).localeCompare(String(b.email)));
  if (items.length === 0) {
    console.log("The access list is empty.");
    return;
  }
  for (const item of items) {
    console.log(`- ${item.email}  (added ${item.createdAt} by ${item.addedBy})`);
  }
}

async function allow(email) {
  await db.send(
    new PutCommand({
      TableName: table,
      Item: {
        PK: `ALLOW#${email}`,
        SK: "EMAIL",
        email,
        createdAt: new Date().toISOString(),
        addedBy: process.env.USER ?? process.env.USERNAME ?? "cli",
      },
    }),
  );
  console.log(`Allowed: ${email}`);
}

async function disallow(email) {
  await db.send(
    new DeleteCommand({ TableName: table, Key: { PK: `ALLOW#${email}`, SK: "EMAIL" } }),
  );
  console.log(`Removed from the access list: ${email}`);
}

async function users() {
  const { Items } = await db.send(
    new ScanCommand({
      TableName: table,
      FilterExpression: "begins_with(PK, :p) AND SK = :sk",
      ExpressionAttributeValues: { ":p": "USER#", ":sk": "PROFILE" },
    }),
  );
  const items = [...(Items ?? [])].sort((a, b) => String(a.email).localeCompare(String(b.email)));
  if (items.length === 0) {
    console.log("No accounts yet.");
    return;
  }
  for (const item of items) {
    console.log(`- ${item.email}  (${item.role}, created ${item.createdAt})`);
  }
}

async function resetPassword(email) {
  const result = await db.send(
    new DeleteCommand({ TableName: table, Key: { PK: `USER#${email}`, SK: "PROFILE" } }),
  );
  if (result.Attributes) {
    console.log(`Account deleted for ${email}. The next login will create a new password.`);
  } else {
    console.log(`No account found for ${email} (nothing to do).`);
  }
}

const [command, email] = process.argv.slice(2);

switch (command) {
  case "list-allowlist":
    await listAllowlist();
    break;
  case "allow":
    if (!email) return usage();
    await allow(email.trim().toLowerCase());
    break;
  case "disallow":
    if (!email) return usage();
    await disallow(email.trim().toLowerCase());
    break;
  case "users":
    await users();
    break;
  case "reset-password":
    if (!email) return usage();
    await resetPassword(email.trim().toLowerCase());
    break;
  default:
    usage();
    process.exitCode = 2;
}
