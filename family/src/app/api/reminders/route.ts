import { createClient } from "@supabase/supabase-js";
import webpush from "web-push";
import { dueReminders, inTimeZone, type ReminderLang } from "@/lib/reminders";
import type { CalEvent, Chore, ChoreDone, Member } from "@/lib/types";

/*
 * Called every 5 minutes by a timer in Supabase (pg_cron, see the push_reminders migration).
 * The shared secret lives only in the database; push_run() rejects any other caller.
 */
interface Sub { endpoint: string; p256dh: string; auth: string; tz: string; lang: string; member_id: string; family_id: string }
interface RunData {
  from: string; to: string;
  vapid_public: string | null; vapid_private: string | null;
  subs: Sub[]; members: Member[]; events: CalEvent[]; chores: Chore[]; chore_done: ChoreDone[];
}

export async function POST(req: Request) {
  const secret = req.headers.get("x-nestly-secret");
  if (!secret) return Response.json({ error: "not allowed" }, { status: 401 });
  const sb = createClient(process.env.NEXT_PUBLIC_SUPABASE_URL!, process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
  const { data, error } = await sb.rpc("push_run", { p_secret: secret });
  if (error || !data) return Response.json({ error: "not allowed" }, { status: 401 });
  const run = data as RunData;

  const pub = run.vapid_public, priv = run.vapid_private;
  if (!pub || !priv) {
    const keys = webpush.generateVAPIDKeys();
    await sb.rpc("push_set_keys", { p_secret: secret, p_public: keys.publicKey, p_private: keys.privateKey });
    return Response.json({ ok: true, keysCreated: true });
  }
  webpush.setVapidDetails(new URL(req.url).origin, pub, priv);

  const from = new Date(run.from), to = new Date(run.to);
  let sent = 0;
  for (const s of run.subs) {
    const fam = <T extends { family_id: string }>(rows: T[]) => rows.filter((r) => r.family_id === s.family_id);
    const lang: ReminderLang = s.lang === "en" ? "en" : "de";
    const due = inTimeZone(s.tz, () => dueReminders({
      from, to, memberId: s.member_id, lang,
      events: fam(run.events), chores: fam(run.chores), done: fam(run.chore_done), members: fam(run.members),
    }));
    for (const r of due) {
      try {
        await webpush.sendNotification({ endpoint: s.endpoint, keys: { p256dh: s.p256dh, auth: s.auth } }, JSON.stringify(r), { TTL: 3600 });
        sent++;
      } catch (e) {
        const code = (e as { statusCode?: number }).statusCode;
        if (code === 404 || code === 410) { await sb.rpc("push_drop", { p_secret: secret, p_endpoint: s.endpoint }); break; }
        console.error("push failed", code);
      }
    }
  }
  return Response.json({ ok: true, sent });
}
