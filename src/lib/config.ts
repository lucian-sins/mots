/**
 * Runtime configuration.
 *
 * Everything comes from environment variables so the GitHub repository never
 * contains environment-specific values. In production, Amplify injects these
 * from the console; the app's only "authentication method" is the IAM service
 * role attached to the Amplify app plus the access list stored in DynamoDB.
 */

export const APP_URL = (process.env.APP_URL ?? "http://localhost:4321").replace(/\/+$/, "");

export const IS_PROD = process.env.NODE_ENV === "production";

export const TABLE = process.env.DYNAMODB_TABLE ?? "FrenkiApp";

export const AWS_REGION = process.env.AWS_REGION ?? "eu-west-1";

export const SESSION_COOKIE = "sid";

export const SESSION_MAX_AGE_DAYS = Number(process.env.SESSION_MAX_AGE_DAYS ?? 30);

/** Secure cookies whenever the app URL is https (always true in production). */
export const COOKIE_SECURE =
  process.env.COOKIE_SECURE === undefined
    ? APP_URL.startsWith("https://")
    : process.env.COOKIE_SECURE === "true";
