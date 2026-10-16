import { env } from "../env";
import { memoryStore } from "./memory";
import { supabaseStore } from "./supabase";
import type { Store } from "./types";

export type { CheckRow, Store } from "./types";

// Each API route is bundled on its own, so a module-level variable would give every route its own
// memory store. Keeping it on globalThis shares one store across routes in the same server process.
const g = globalThis as typeof globalThis & { __cropsageStore?: Store };

export function getStore(): Store {
  return (g.__cropsageStore ??= env.mockStorage() ? memoryStore() : supabaseStore());
}
