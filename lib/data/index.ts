import { mockRepository } from "./mock-repository";
import type { Repository } from "./repository";

// Swap point for stage 2: replace with `supabaseRepository` — the UI only sees `Repository`.
export const repository: Repository = mockRepository;

export type * from "./repository";
