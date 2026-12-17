/// <reference types="astro/client" />

interface SessionUser {
  email: string;
  createdAt: string;
}

declare global {
  namespace App {
    interface Locals {
      /** Set by src/middleware.ts for authenticated requests under /app. */
      user?: SessionUser;
    }
  }
}

export {};
