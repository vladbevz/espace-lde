"use client";

import { useEffect, useState, useSyncExternalStore } from "react";
import { repository, type Repository } from "@/lib/data";

const serverVersion = () => -1;
const serverReady = () => false;

/** Re-renders whenever the repository reports a change. */
export function useRepositoryVersion() {
  return useSyncExternalStore(repository.subscribe, repository.version, serverVersion);
}

/** False during prerender and until `repository.init()` has loaded the data. */
export function useRepositoryReady() {
  return useSyncExternalStore(repository.subscribe, repository.isReady, serverReady);
}

/**
 * Runs an async repository read and re-runs it after every change.
 * Returns `undefined` while the first result is loading.
 */
export function useRepoQuery<T>(query: (repo: Repository) => Promise<T>, deps: readonly unknown[] = []): T | undefined {
  const version = useRepositoryVersion();
  const ready = useRepositoryReady();
  const [result, setResult] = useState<{ value: T } | undefined>(undefined);

  useEffect(() => {
    if (!ready) return;
    let alive = true;
    query(repository).then((value) => {
      if (alive) setResult({ value });
    });
    return () => {
      alive = false;
    };
    // `query` is usually an inline arrow: callers list what it depends on in `deps`.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [ready, version, ...deps]);

  return result?.value;
}

const noSubscribe = () => () => {};
const serverToday = () => "";

/** Today's ISO date in the browser ("" during prerender, where no data is shown anyway). */
export function useToday() {
  return useSyncExternalStore(noSubscribe, repository.today, serverToday);
}
