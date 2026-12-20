/// <reference types="astro/client" />

interface SessionUser {
  email: string;
  createdAt: string;
  /** False until the "Tu perfil" step (/app/welcome) is completed. */
  profileDone: boolean;
}

declare global {
  namespace App {
    interface Locals {
      /** Set by src/middleware.ts for authenticated requests under /app. */
      user?: SessionUser;
      /** UI language, resolved by src/middleware.ts for every request. */
      locale: import("./i18n").Locale;
      /** IANA time zone of the browser (cookie), used for day boundaries. */
      timeZone: string;
    }
  }
}

export {};
