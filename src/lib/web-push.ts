/**
 * Web Push: one encrypted message to one browser (RFC 8291 for the content, RFC 8292 for who sends it).
 *
 * The address of each browser is given by the browser itself, so it is not to be trusted: only the push
 * services of the known browsers are ever called.
 */

import { createCipheriv, createECDH, createHmac, createPrivateKey, generateKeyPairSync, randomBytes, sign } from "node:crypto";
import type { Client } from "@libsql/client";
import { APP_URL } from "./config";
import { ensureSchema } from "./db";

export interface PushTarget {
  endpoint: string;
  /** The browser's public key and secret, base64url. */
  p256dh: string;
  auth: string;
}

export interface PushOptions {
  /** Seconds the push service keeps it for a phone that is off. */
  ttl: number;
  urgent?: boolean;
}

/** "gone": that browser no longer takes messages from us and can be forgotten. */
export type PushOutcome = "sent" | "gone" | "failed";

export interface ServerKeys {
  /** The public key, as browsers want it (base64url, uncompressed point). */
  publicKey: string;
  jwk: JsonWebKey;
}

const TIMEOUT_MS = 6000;
const JWT_SECONDS = 12 * 3600;
const RECORD_SIZE = 4096;
export const MAX_PUSH_BYTES = 3000;

const HOSTS = [/^fcm\.googleapis\.com$/, /^jmt17\.google\.com$/, /(^|\.)push\.services\.mozilla\.com$/, /(^|\.)push\.apple\.com$/, /(^|\.)notify\.windows\.com$/];

export function isPushEndpoint(value: unknown): value is string {
  if (typeof value !== "string" || value.length > 1024) return false;
  try {
    const url = new URL(value);
    return url.protocol === "https:" && url.port === "" && url.username === "" && url.password === "" && HOSTS.some((host) => host.test(url.hostname));
  } catch {
    return false;
  }
}

const bytes = (value: string) => Buffer.from(value, "base64url");

/** A point of the right curve and a 16-byte secret. */
export function areBrowserKeys(p256dh: unknown, auth: unknown): boolean {
  if (typeof p256dh !== "string" || typeof auth !== "string" || bytes(auth).length !== 16) return false;
  const point = bytes(p256dh);
  if (point.length !== 65 || point[0] !== 4) return false;
  try {
    const ecdh = createECDH("prime256v1");
    ecdh.generateKeys();
    ecdh.computeSecret(point);
    return true;
  } catch {
    return false;
  }
}

const hmac = (key: Buffer, ...parts: (Buffer | string)[]) => {
  const h = createHmac("sha256", key);
  for (const part of parts) h.update(part);
  return h.digest();
};

/** RFC 8291 with one record. `fixed` is for the test vector only: the key pair and the salt are new every time. */
export function encryptPush(target: Pick<PushTarget, "p256dh" | "auth">, text: string, fixed?: { privateKey: Buffer; salt: Buffer }): Buffer {
  const ecdh = createECDH("prime256v1");
  if (fixed) ecdh.setPrivateKey(fixed.privateKey);
  else ecdh.generateKeys();
  const salt = fixed?.salt ?? randomBytes(16);
  const theirs = bytes(target.p256dh);
  const ours = ecdh.getPublicKey();
  const shared = hmac(bytes(target.auth), ecdh.computeSecret(theirs));
  const ikm = hmac(shared, "WebPush: info\0", theirs, ours, "\x01");
  const prk = hmac(salt, ikm);
  const key = hmac(prk, "Content-Encoding: aes128gcm\0\x01").subarray(0, 16);
  const nonce = hmac(prk, "Content-Encoding: nonce\0\x01").subarray(0, 12);
  const cipher = createCipheriv("aes-128-gcm", key, nonce);
  const head = Buffer.alloc(5);
  head.writeUInt32BE(RECORD_SIZE, 0);
  head.writeUInt8(ours.length, 4);
  // 0x02 closes the last (only) record.
  return Buffer.concat([salt, head, ours, cipher.update(text, "utf8"), cipher.update(Buffer.from([2])), cipher.final(), cipher.getAuthTag()]);
}

/** The signed note that says the message is ours (ES256, valid for one push service and half a day). */
export function vapidHeader(endpoint: string, keys: ServerKeys, now = Date.now()): string {
  const part = (value: object) => Buffer.from(JSON.stringify(value)).toString("base64url");
  const body = `${part({ typ: "JWT", alg: "ES256" })}.${part({ aud: new URL(endpoint).origin, exp: Math.floor(now / 1000) + JWT_SECONDS, sub: APP_URL })}`;
  const key = createPrivateKey({ key: keys.jwk as never, format: "jwk" });
  const signature = sign("sha256", Buffer.from(body), { key, dsaEncoding: "ieee-p1363" }).toString("base64url");
  return `vapid t=${body}.${signature}, k=${keys.publicKey}`;
}

export function newServerKeys(): ServerKeys {
  const jwk = generateKeyPairSync("ec", { namedCurve: "prime256v1" }).privateKey.export({ format: "jwk" });
  return { publicKey: Buffer.concat([Buffer.from([4]), bytes(jwk.x!), bytes(jwk.y!)]).toString("base64url"), jwk: jwk as JsonWebKey };
}

/**
 * Mots's own key pair. It is made the first time it is needed and kept in the database: browsers tie their
 * permission to it, so it must never change. It only signs notifications; it opens nothing else.
 */
export async function serverKeys(client: Client): Promise<ServerKeys> {
  await ensureSchema(client);
  const read = async () => {
    const row = (await client.execute("SELECT value FROM app_keys WHERE name = 'push'")).rows[0];
    return row ? (JSON.parse(String(row.value)) as ServerKeys) : null;
  };
  const kept = await read();
  if (kept) return kept;
  await client.execute({
    sql: "INSERT OR IGNORE INTO app_keys (name, value, created_at) VALUES ('push', ?, ?)",
    args: [JSON.stringify(newServerKeys()), new Date().toISOString()],
  });
  // Two servers may have made one at the same time: the first one stays.
  return (await read())!;
}

/** Never throws and never logs an address or a text. */
export async function sendPush(target: PushTarget, payload: object, keys: ServerKeys, options: PushOptions, fetchImpl: typeof fetch = fetch): Promise<PushOutcome> {
  if (!isPushEndpoint(target.endpoint)) return "gone";
  try {
    const response = await fetchImpl(target.endpoint, {
      method: "POST",
      redirect: "manual",
      headers: {
        Authorization: vapidHeader(target.endpoint, keys),
        "Content-Encoding": "aes128gcm",
        "Content-Type": "application/octet-stream",
        TTL: String(options.ttl),
        Urgency: options.urgent ? "high" : "normal",
      },
      body: new Uint8Array(encryptPush(target, JSON.stringify(payload))),
      signal: AbortSignal.timeout(TIMEOUT_MS),
    });
    if (response.ok) return "sent";
    if (response.status === 404 || response.status === 410) return "gone";
    console.warn(`push: ${new URL(target.endpoint).hostname} answered ${response.status}`);
    return "failed";
  } catch {
    console.warn("push: send failed");
    return "failed";
  }
}
