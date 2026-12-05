"use client";

import { useFamily } from "@/lib/family";

function greeting(d: Date) {
  const h = d.getHours();
  return h < 12 ? "Good morning" : h < 18 ? "Good afternoon" : "Good evening";
}

export default function TodayPage() {
  const { me, family, members } = useFamily();
  const now = new Date();
  return (
    <section className="flex flex-col gap-5">
      <header>
        <p className="text-sm font-semibold text-muted">
          {now.toLocaleDateString(undefined, { weekday: "long", day: "numeric", month: "long" })}
        </p>
        <h1 className="text-3xl font-extrabold">{greeting(now)}, {me?.display_name}</h1>
        <p className="text-muted">{family?.name}</p>
      </header>

      <div className="flex -space-x-2" aria-label="Family members">
        {members.map((m) => (
          <span key={m.id} title={m.display_name}
            className="flex h-10 w-10 items-center justify-center rounded-full border-2 border-bg font-bold text-white"
            style={{ background: m.colour }}>
            {m.display_name.slice(0, 1).toUpperCase()}
          </span>
        ))}
      </div>

      <div className="card">
        <h2 className="font-bold">📅 Today</h2>
        <p className="mt-1 text-muted">Your family&apos;s events will show here.</p>
      </div>
      <div className="card">
        <h2 className="font-bold">🧹 Chores due</h2>
        <p className="mt-1 text-muted">Whose turn it is will show here.</p>
      </div>
      <div className="card">
        <h2 className="font-bold">🛒 Shopping</h2>
        <p className="mt-1 text-muted">Items on the shopping list will show here.</p>
      </div>
    </section>
  );
}
