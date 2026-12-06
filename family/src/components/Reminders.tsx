"use client";

import { useEffect, useState } from "react";
import { supabase } from "@/lib/supabase";
import { useFamily } from "@/lib/family";
import { useT } from "@/lib/i18n";

type State = "checking" | "unsupported" | "off" | "on" | "denied";

function keyBytes(base64url: string): Uint8Array<ArrayBuffer> {
  const pad = "=".repeat((4 - (base64url.length % 4)) % 4);
  const raw = atob((base64url + pad).replace(/-/g, "+").replace(/_/g, "/"));
  const out = new Uint8Array(new ArrayBuffer(raw.length));
  for (let i = 0; i < raw.length; i++) out[i] = raw.charCodeAt(i);
  return out;
}

const supported = () =>
  typeof window !== "undefined" && "serviceWorker" in navigator && "PushManager" in window && "Notification" in window;

/** "Reminders" card in the Family tab: switches push notifications on or off for this phone. */
export function Reminders() {
  const { me } = useFamily();
  const { t, lang } = useT();
  const [state, setState] = useState<State>("checking");
  const [msg, setMsg] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    let alive = true;
    (async () => {
      let next: State = "off";
      if (!supported()) next = "unsupported";
      else if (Notification.permission === "denied") next = "denied";
      else {
        const reg = await navigator.serviceWorker.register("/sw.js");
        const sub = await reg.pushManager.getSubscription();
        if (sub && Notification.permission === "granted") next = "on";
      }
      if (alive) setState(next);
    })().catch(() => { if (alive) setState("unsupported"); });
    return () => { alive = false; };
  }, []);

  async function turnOn() {
    if (!me) return;
    setBusy(true); setMsg(null);
    try {
      const perm = await Notification.requestPermission();
      if (perm !== "granted") { setState(perm === "denied" ? "denied" : "off"); return; }
      const { data: key } = await supabase().rpc("push_public_key");
      if (!key) { setMsg(t("remindersNotReady")); return; }
      const reg = await navigator.serviceWorker.register("/sw.js");
      await navigator.serviceWorker.ready;
      const sub = (await reg.pushManager.getSubscription())
        ?? (await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: keyBytes(key as string) }));
      const j = sub.toJSON();
      const { error } = await supabase().from("push_subscriptions").upsert({
        member_id: me.id, endpoint: sub.endpoint, p256dh: j.keys?.p256dh, auth: j.keys?.auth,
        tz: Intl.DateTimeFormat().resolvedOptions().timeZone, lang,
      }, { onConflict: "endpoint" });
      if (error) { setMsg(error.message); return; }
      setState("on");
      await reg.showNotification("Nestly", { body: t("remindersOnTest"), icon: "/icon-192.png" });
    } catch (e) {
      setMsg(e instanceof Error ? e.message : String(e));
    } finally {
      setBusy(false);
    }
  }

  async function turnOff() {
    setBusy(true); setMsg(null);
    try {
      const reg = await navigator.serviceWorker.getRegistration();
      const sub = await reg?.pushManager.getSubscription();
      if (sub) {
        await supabase().from("push_subscriptions").delete().eq("endpoint", sub.endpoint);
        await sub.unsubscribe();
      }
      setState("off");
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="card flex flex-col gap-3">
      <h2 className="font-bold">{t("reminders")}</h2>
      <p className="text-sm text-muted">{t("remindersHelp")}</p>
      {state === "unsupported" && <p className="text-sm">{t("remindersHomeScreen")}</p>}
      {state === "denied" && <p className="text-sm">{t("remindersDenied")}</p>}
      {state === "off" && <button className="btn-primary" disabled={busy} onClick={turnOn}>{busy ? t("oneMoment") : t("remindersOn")}</button>}
      {state === "on" && (
        <>
          <p className="text-sm font-semibold text-primary">✓ {t("remindersAreOn")}</p>
          <button className="btn-ghost" disabled={busy} onClick={turnOff}>{t("remindersOff")}</button>
        </>
      )}
      {msg && <p role="alert" className="text-sm text-danger">{msg}</p>}
    </div>
  );
}
