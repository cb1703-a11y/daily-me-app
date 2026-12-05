export function ComingSoon({ title, icon, children }: { title: string; icon: string; children: React.ReactNode }) {
  return (
    <section className="flex flex-col gap-4">
      <h1 className="text-3xl font-extrabold">{title}</h1>
      <div className="card flex flex-col items-center gap-2 py-10 text-center">
        <span className="text-5xl" aria-hidden>{icon}</span>
        <p className="font-semibold">Coming in Phase 1</p>
        <p className="max-w-xs text-muted">{children}</p>
      </div>
    </section>
  );
}
