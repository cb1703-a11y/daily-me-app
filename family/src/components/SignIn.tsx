"use client";

import { useState, type FormEvent } from "react";
import { supabase } from "@/lib/supabase";
import { useT } from "@/lib/i18n";
import { LanguagePicker } from "./LanguagePicker";
import { SETPW_FLAG } from "./SetPassword";

/**
 * Email + password sign-in. Everything happens inside the app, which matters on iPhone:
 * links from emails open in Safari, which keeps a separate sign-in from the home-screen app.
 */
export function SignIn() {
  const [mode, setMode] = useState<"signin" | "signup">("signin");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [info, setInfo] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const { t } = useT();

  async function submit(e: FormEvent) {
    e.preventDefault();
    setBusy(true); setError(null); setInfo(null);
    const auth = supabase().auth;
    const creds = { email: email.trim(), password };
    if (mode === "signin") {
      const { error } = await auth.signInWithPassword(creds);
      if (error) setError(error.message.includes("Invalid login") ? t("wrongPassword") : error.message);
    } else {
      const { data, error } = await auth.signUp({ ...creds, options: { emailRedirectTo: window.location.origin } });
      if (error) setError(error.message.includes("already registered") ? t("alreadyRegistered") : error.message);
      else if (!data.session) setInfo(t("confirmEmailOn"));
    }
    setBusy(false);
  }

  async function sendLink() {
    setError(null); setInfo(null);
    const addr = email.trim();
    if (!addr) { setError(t("emailFirst")); return; }
    setBusy(true);
    const { error } = await supabase().auth.signInWithOtp({
      email: addr, options: { shouldCreateUser: false, emailRedirectTo: window.location.origin },
    });
    if (error) setError(error.message); else { try { localStorage.setItem(SETPW_FLAG, "1"); } catch {} setInfo(t("resetSent", { email: addr })); }
    setBusy(false);
  }

  return (
    <main className="mx-auto flex w-full max-w-sm flex-1 flex-col justify-center gap-8 p-6">
      <div className="text-center">
        <div className="text-6xl" aria-hidden>🪺</div>
        <h1 className="mt-3 text-4xl font-extrabold text-primary">Nestly</h1>
        <p className="mt-2 text-muted">{t("tagline")}</p>
      </div>

      <div className="grid grid-cols-2 rounded-full bg-surface p-1" role="tablist">
        {(["signin", "signup"] as const).map((m) => (
          <button key={m} role="tab" aria-selected={mode === m} type="button" onClick={() => { setMode(m); setError(null); setInfo(null); }}
            className={`rounded-full py-2 font-semibold ${mode === m ? "bg-primary text-on-primary" : "text-muted"}`}>
            {m === "signin" ? t("signIn") : t("createAccount")}
          </button>
        ))}
      </div>

      <form onSubmit={submit} className="flex flex-col gap-3">
        <label className="flex flex-col gap-1">
          <span className="text-sm font-semibold">{t("email")}</span>
          <input type="email" required autoComplete="email" inputMode="email" value={email}
            onChange={(e) => setEmail(e.target.value)} className="input" placeholder={t("emailPlaceholder")} />
        </label>
        <label className="flex flex-col gap-1">
          <span className="text-sm font-semibold">{t("password")}</span>
          <input type="password" required minLength={6} value={password} onChange={(e) => setPassword(e.target.value)} className="input"
            autoComplete={mode === "signin" ? "current-password" : "new-password"} />
          {mode === "signup" && <span className="text-xs text-muted">{t("passwordHint")}</span>}
        </label>
        <button className="btn-primary" disabled={busy}>{busy ? t("oneMoment") : mode === "signin" ? t("signIn") : t("createAccount")}</button>
      </form>
      {mode === "signin" && (
        <button type="button" onClick={sendLink} disabled={busy} className="-mt-4 text-center text-sm font-semibold text-primary underline">
          {t("forgotPassword")}
        </button>
      )}
      {error && <p role="alert" className="text-center text-danger">{error}</p>}
      {info && <p className="text-center text-muted">{info}</p>}
      <LanguagePicker compact />
    </main>
  );
}
