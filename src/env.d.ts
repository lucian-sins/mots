/// <reference types="astro/client" />

interface SessionUser {
  email: string;
  createdAt: string;
  /** False until the "Tu perfil" step (/app/welcome) is completed. */
  profileDone: boolean;
  /** From the database at every request. */
  role: "member" | "admin";
  /** The account matches env MOTS_SUPERUSER_EMAIL (computed, never stored). */
  isSuperuser: boolean;
  /** Has the teacher flag: the teacher tab is shown. From the database at every request. */
  teacher: boolean;
  /** The languages they learn, the one on screen first. */
  learning: import("./lib/lang").LearntLang[];
}

declare global {
  /** Which build of the app a page belongs to (astro.config.mjs). */
  const __MOTS_BUILD__: string;

  namespace App {
    interface Locals {
      /** Set by src/middleware.ts for authenticated requests under /app. */
      user?: SessionUser;
      /** Opaque one-way id of `user`, shown to their own browser (service worker data ownership). */
      userKey?: string;
      /** UI language, resolved by src/middleware.ts for every request. */
      locale: import("./i18n").Locale;
      /** IANA time zone of the browser (cookie), used for day boundaries. */
      timeZone: string;
      /** The error a route caught itself and answered 5xx for (lib/problems.ts). */
      failure?: unknown;
    }
  }
}

export {};
