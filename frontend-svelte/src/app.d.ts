import type { Fetcher } from '@cloudflare/workers-types';

declare global {
  namespace App {
    interface Error {
      message: string;
    }
    interface Locals {}
    interface PageData {}
    interface PageState {}
    interface Platform {
      env?: {
        BACKEND?: Fetcher;
        ASSETS?: Fetcher;
      };
      context?: {
        waitUntil(promise: Promise<unknown>): void;
      };
    }
  }
}

export {};
