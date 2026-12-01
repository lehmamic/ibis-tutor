// useUpdates.ts – What the engine room knows about updates of the app (see src/main/updates.ts).
// Loads it once and then hears about every change (a check, the download, «ready to install»).
import { useEffect, useState } from "react";
import { failed, type UpdateView } from "../../../shared/types.ts";
import { ibis } from "../store.tsx";

export function useUpdates(): [UpdateView | null, (view: UpdateView) => void] {
  const [view, setView] = useState<UpdateView | null>(null);
  useEffect(() => {
    let alive = true;
    let pushed = false; // a pushed view is newer than the answer to the first question
    ibis.updates().then((v) => { if (alive && !pushed && v && !failed(v)) setView(v); });
    const off = ibis.onUpdate((v) => { pushed = true; setView(v); });
    return () => { alive = false; off(); };
  }, []);
  return [view, setView];
}

// «1. Dezember 2026, 10:00»
export const checkedAt = (iso: string | null): string =>
  iso ? new Date(iso).toLocaleString("de-CH", { day: "numeric", month: "long", year: "numeric", hour: "2-digit", minute: "2-digit" }) : "noch nie";
