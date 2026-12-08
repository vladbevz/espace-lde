"use client";

import * as React from "react";
import { repository } from "@/lib/data";

// Loads the repository once in the browser (localStorage today,
// Supabase session later). Children always render: views show <Loading /> until
// their queries resolve, which keeps every segment prerenderable.
export function RepositoryInit() {
  React.useEffect(() => {
    void repository.init();
  }, []);
  return null;
}
