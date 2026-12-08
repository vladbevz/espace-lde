import { create } from "zustand";
import { createJSONStorage, persist } from "zustand/middleware";
import type { AppData } from "./initial-data";

// Raw app state persisted in localStorage. Only mock-repository.ts should touch it.

export const STORAGE_KEY = "lymar-espace-demo";

interface DemoState {
  data: AppData | null;
  seededAt: string | null;
  setData: (data: AppData, seededAt?: string) => void;
  mutate: (fn: (draft: AppData) => AppData) => void;
}

export const useDemoStore = create<DemoState>()(
  persist(
    (set, get) => ({
      data: null,
      seededAt: null,
      setData: (data, seededAt) => set({ data, seededAt: seededAt ?? get().seededAt }),
      mutate: (fn) => {
        const current = get().data;
        if (!current) throw new Error("Données non chargées");
        set({ data: fn(current) });
      },
    }),
    {
      name: STORAGE_KEY,
      // Bump only to discard incompatible stored data (v3 dropped the fictional demo clients).
      version: 3,
      migrate: () => ({ data: null, seededAt: null }),
      storage: createJSONStorage(() => localStorage),
      partialize: (s) => ({ data: s.data, seededAt: s.seededAt }),
    },
  ),
);
