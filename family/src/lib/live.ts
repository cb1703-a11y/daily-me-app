"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { supabase } from "./supabase";

type Row = { id: string };

/**
 * Loads all rows of a table for one family and keeps them in sync live:
 * changes made on any phone arrive through Supabase Realtime.
 * Local changes are applied instantly with `patch`/`remove` (optimistic),
 * and the realtime echo is idempotent.
 */
export function useLiveRows<T extends Row>(
  table: string,
  familyId: string | undefined,
  orderBy: string = "created_at",
) {
  const [rows, setRows] = useState<T[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const orderRef = useRef(orderBy);

  const reload = useCallback(async () => {
    if (!familyId) return;
    const { data, error } = await supabase()
      .from(table).select("*").eq("family_id", familyId).order(orderRef.current);
    if (error) setError(error.message);
    else { setRows((data as T[]) ?? []); setError(null); }
    setLoading(false);
  }, [table, familyId]);

  useEffect(() => {
    if (!familyId) return;
    const db = supabase();
    let cancelled = false;
    // Load straight away (so data shows even if the live connection is slow or blocked) ...
    void reload();
    const channel = db
      .channel(`${table}:${familyId}`)
      .on(
        "postgres_changes",
        { event: "*", schema: "public", table, filter: `family_id=eq.${familyId}` },
        (msg) => {
          if (cancelled) return;
          if (msg.eventType === "DELETE") {
            const id = (msg.old as Row).id;
            setRows((r) => r.filter((x) => x.id !== id));
          } else {
            const row = msg.new as T;
            setRows((r) => (r.some((x) => x.id === row.id) ? r.map((x) => (x.id === row.id ? row : x)) : [...r, row]));
          }
        },
      )
      .subscribe((status) => {
        // ... and again once live updates are connected, so nothing changed in between is missed.
        if (status === "SUBSCRIBED") void reload();
      });
    // Coming back to the app (iPhone suspends web apps in the background): catch up.
    const onVisible = () => { if (document.visibilityState === "visible") void reload(); };
    document.addEventListener("visibilitychange", onVisible);
    return () => {
      cancelled = true;
      document.removeEventListener("visibilitychange", onVisible);
      void db.removeChannel(channel);
    };
  }, [table, familyId, reload]);

  /** Apply a local change immediately (insert or update by id). */
  const patch = useCallback((row: T) => {
    setRows((r) => (r.some((x) => x.id === row.id) ? r.map((x) => (x.id === row.id ? { ...x, ...row } : x)) : [...r, row]));
  }, []);
  const remove = useCallback((id: string) => setRows((r) => r.filter((x) => x.id !== id)), []);

  return { rows, loading, error, setError, patch, remove, reload };
}

export function uuid(): string {
  return crypto.randomUUID();
}

/** Current time, refreshed every minute and when the app comes back to the foreground. */
export function useNow(): Date {
  const [now, setNow] = useState(() => new Date());
  useEffect(() => {
    const tick = () => setNow(new Date());
    const t = setInterval(tick, 60_000);
    document.addEventListener("visibilitychange", tick);
    return () => { clearInterval(t); document.removeEventListener("visibilitychange", tick); };
  }, []);
  return now;
}
