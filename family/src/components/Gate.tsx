"use client";

import type { ReactNode } from "react";
import { useFamily } from "@/lib/family";
import { SignIn } from "./SignIn";
import { Onboarding } from "./Onboarding";
import { TabBar } from "./TabBar";

/** Shows sign-in or family setup until the person is in a family, then the app. */
export function Gate({ children }: { children: ReactNode }) {
  const { status } = useFamily();

  if (status === "loading") {
    return (
      <main className="flex flex-1 items-center justify-center" aria-busy="true">
        <span className="animate-pulse text-4xl" aria-label="Loading">🪺</span>
      </main>
    );
  }
  if (status === "unconfigured") {
    return (
      <main className="mx-auto flex max-w-md flex-1 flex-col justify-center gap-3 p-6">
        <h1 className="text-2xl font-bold">Almost there</h1>
        <p className="text-muted">
          Nestly isn&apos;t connected to its database yet. Set <code>NEXT_PUBLIC_SUPABASE_URL</code> and{" "}
          <code>NEXT_PUBLIC_SUPABASE_ANON_KEY</code> (see <code>family/README.md</code>), then redeploy.
        </p>
      </main>
    );
  }
  if (status === "signed-out") return <SignIn />;
  if (status === "no-family") return <Onboarding />;

  return (
    <>
      <main className="mx-auto w-full max-w-xl flex-1 px-4 pb-28 pt-[max(1rem,env(safe-area-inset-top))]">
        {children}
      </main>
      <TabBar />
    </>
  );
}
