"use client";

import type { Session } from "@supabase/supabase-js";
import { createContext, useCallback, useContext, useEffect, useState, type ReactNode } from "react";
import { supabase, supabaseConfigured } from "./supabase";
import type { Family, Member } from "./types";

type Status = "loading" | "unconfigured" | "signed-out" | "no-family" | "ready";

interface FamilyState {
  status: Status;
  session: Session | null;
  me: Member | null;
  family: Family | null;
  members: Member[];
  refresh: () => Promise<void>;
  signOut: () => Promise<void>;
}

const FamilyContext = createContext<FamilyState | null>(null);

export function FamilyProvider({ children }: { children: ReactNode }) {
  const [status, setStatus] = useState<Status>(supabaseConfigured ? "loading" : "unconfigured");
  const [session, setSession] = useState<Session | null>(null);
  const [me, setMe] = useState<Member | null>(null);
  const [family, setFamily] = useState<Family | null>(null);
  const [members, setMembers] = useState<Member[]>([]);

  const load = useCallback(async (s: Session | null) => {
    setSession(s);
    if (!s) {
      setMe(null); setFamily(null); setMembers([]);
      setStatus("signed-out");
      return;
    }
    const db = supabase();
    // Phase 1 supports one family per person; take the first membership.
    const { data: mine } = await db
      .from("members").select("*").eq("user_id", s.user.id)
      .order("created_at").limit(1).maybeSingle<Member>();
    if (!mine) {
      setMe(null); setFamily(null); setMembers([]);
      setStatus("no-family");
      return;
    }
    const [{ data: fam }, { data: all }] = await Promise.all([
      db.from("families").select("id, name, modules").eq("id", mine.family_id).single<Family>(),
      db.from("members").select("*").eq("family_id", mine.family_id).order("created_at"),
    ]);
    setMe(mine);
    setFamily(fam ?? null);
    setMembers((all as Member[]) ?? []);
    setStatus("ready");
  }, []);

  useEffect(() => {
    if (!supabaseConfigured) return;
    const db = supabase();
    db.auth.getSession().then(({ data }) => load(data.session));
    const { data: sub } = db.auth.onAuthStateChange((event, s) => {
      if (event === "SIGNED_IN" || event === "SIGNED_OUT" || event === "USER_UPDATED") load(s);
    });
    return () => sub.subscription.unsubscribe();
  }, [load]);

  const refresh = useCallback(async () => {
    const { data } = await supabase().auth.getSession();
    await load(data.session);
  }, [load]);

  const signOut = useCallback(async () => {
    await supabase().auth.signOut();
  }, []);

  return (
    <FamilyContext.Provider value={{ status, session, me, family, members, refresh, signOut }}>
      {children}
    </FamilyContext.Provider>
  );
}

export function useFamily(): FamilyState {
  const ctx = useContext(FamilyContext);
  if (!ctx) throw new Error("useFamily must be used inside FamilyProvider");
  return ctx;
}
