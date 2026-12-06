"use client";

import { useState, type ReactNode } from "react";
import { useFamily } from "@/lib/family";
import { useT } from "@/lib/i18n";
import { SignIn } from "./SignIn";
import { Onboarding } from "./Onboarding";
import { TabBar } from "./TabBar";
import { SetPassword, SETPW_FLAG } from "./SetPassword";

/** Shows sign-in or family setup until the person is in a family, then the app. */
export function Gate({ children }: { children: ReactNode }) {
  const { status } = useFamily();
  const { t } = useT();
  const [setPw, setSetPw] = useState(() => {
    if (typeof window === "undefined") return false;
    // "?passwort" in the address also opens it, for people already signed in on Safari.
    if (/[?&](passwort|password|setpw)\b/i.test(window.location.search)) return true;
    try { return !!localStorage.getItem(SETPW_FLAG); } catch { return false; }
  });

  if (status === "loading") {
    return (
      <main className="flex flex-1 items-center justify-center" aria-busy="true">
        <span className="animate-pulse text-4xl" aria-label={t("loading")}>🪺</span>
      </main>
    );
  }
  if (status === "unconfigured") {
    return (
      <main className="mx-auto flex max-w-md flex-1 flex-col justify-center gap-3 p-6">
        <h1 className="text-2xl font-bold">{t("almostThere")}</h1>
        <p className="text-muted">{t("notConnected")}</p>
      </main>
    );
  }
  if (status === "signed-out") return <SignIn />;
  if (setPw) return <SetPassword onDone={() => setSetPw(false)} />;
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
