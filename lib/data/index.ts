import { supabaseConfigured } from "../supabase/env";
import { mockRepository } from "./mock-repository";
import { supabaseRepository } from "./supabase-repository";
import type { Repository } from "./repository";

// Supabase when the project is configured (deployed app, .env.local); otherwise the in-browser mock,
// so a fresh checkout still runs with `npm run dev`. The UI only ever sees `Repository`.
export const repository: Repository = supabaseConfigured ? supabaseRepository : mockRepository;

export type * from "./repository";
