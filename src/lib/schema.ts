/**
 * Single-table design: key builders and record types.
 *
 * Layout (table "FrenkiApp"):
 *
 *   PK                       SK                          What
 *   USER#<email>             PROFILE                     account
 *   ALLOW#<email>            EMAIL                       access-list entry
 *   SESSION#<sha256(token)>  META                        login session (TTL)
 *   RATE#<email>             W#<windowStartMs>           login rate-limit counter (TTL)
 *   USER#<email>             DECK#<deckId>               deck (P1)
 *   USER#<email>             CARD#<deckId>#<cardId>      card with FSRS state (P2)
 *   USER#<email>             REVLOG#<cardId>#<ts>        review log (P2)
 *   CACHE#<url>              META                        kaikki.org cache (P1)
 *
 * GSI1 (gsi1pk / gsi1sk) serves the due-card queue in P2.
 */

export interface DbKey {
  PK: string;
  SK: string;
}

export type Role = "member" | "admin";

export interface UserRecord {
  PK: string;
  SK: "PROFILE";
  email: string;
  /** Argon2id PHC string — never logged, never rendered. */
  passwordHash: string;
  role: Role;
  createdAt: string; // ISO-8601
}

export interface AllowRecord {
  PK: string;
  SK: "EMAIL";
  email: string;
  createdAt: string;
  addedBy: string;
}

export interface SessionRecord {
  PK: string; // SESSION#<sha256(token)> — the raw token is never stored
  SK: "META";
  userId: string;
  createdAt: string;
  expiresAt: string;
  ttl: number; // epoch seconds, deleted automatically by DynamoDB TTL
}

export const userKey = (email: string): DbKey => ({ PK: `USER#${email}`, SK: "PROFILE" });
export const allowKey = (email: string): DbKey => ({ PK: `ALLOW#${email}`, SK: "EMAIL" });
export const sessionKey = (tokenHash: string): DbKey => ({ PK: `SESSION#${tokenHash}`, SK: "META" });
export const rateKey = (email: string, windowStartMs: number): DbKey => ({
  PK: `RATE#${email}`,
  SK: `W#${windowStartMs}`,
});
