"use client";

import { useState } from "react";
import { supabase } from "@/lib/supabase";
import { useFamily } from "@/lib/family";
import type { Role } from "@/lib/types";

export default function FamilyPage() {
  const { me, family, members, signOut } = useFamily();
  const [invite, setInvite] = useState<{ code: string; role: Role } | null>(null);
  const [error, setError] = useState<string | null>(null);
  const isParent = me?.role === "parent";

  async function makeInvite(role: Role) {
    if (!family) return;
    setError(null);
    const { data, error } = await supabase().rpc("create_invite", { fid: family.id, invite_role: role });
    if (error) setError(error.message); else setInvite({ code: data as string, role });
  }

  return (
    <section className="flex flex-col gap-5">
      <h1 className="text-3xl font-extrabold">{family?.name}</h1>

      <div className="card">
        <h2 className="font-bold">Members</h2>
        <ul className="mt-3 flex flex-col gap-3">
          {members.map((m) => (
            <li key={m.id} className="flex items-center gap-3">
              <span className="flex h-10 w-10 items-center justify-center rounded-full font-bold text-white" style={{ background: m.colour }}>
                {m.display_name.slice(0, 1).toUpperCase()}
              </span>
              <span className="flex-1 font-semibold">
                {m.display_name}{m.id === me?.id && <span className="text-muted"> (you)</span>}
              </span>
              <span className="rounded-full bg-bg px-3 py-1 text-sm text-muted">{m.role === "parent" ? "Parent" : "Teen"}</span>
            </li>
          ))}
        </ul>
      </div>

      {isParent && (
        <div className="card flex flex-col gap-3">
          <h2 className="font-bold">Invite someone</h2>
          <p className="text-muted">Create a code, then they sign in to Nestly and choose &ldquo;I have a code&rdquo;. Codes work once and last 7 days.</p>
          <div className="grid grid-cols-2 gap-3">
            <button className="btn-secondary" onClick={() => makeInvite("parent")}>Invite a parent</button>
            <button className="btn-secondary" onClick={() => makeInvite("teen")}>Invite a teen</button>
          </div>
          {invite && (
            <div className="rounded-2xl bg-bg p-4 text-center">
              <p className="text-sm text-muted">{invite.role === "parent" ? "Parent" : "Teen"} invite code</p>
              <p className="mt-1 select-all text-3xl font-extrabold tracking-[0.3em] text-primary">{invite.code}</p>
            </div>
          )}
          {error && <p role="alert" className="text-danger">{error}</p>}
        </div>
      )}

      <button className="btn-ghost" onClick={signOut}>Sign out</button>
    </section>
  );
}
