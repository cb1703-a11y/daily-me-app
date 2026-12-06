import { eventColour, timeLabel, type Occurrence } from "@/lib/events";
import type { Member } from "@/lib/types";
import { Avatar } from "./Avatar";
import { useT } from "@/lib/i18n";

export function EventItem({ o, members, onClick }: { o: Occurrence; members: Member[]; onClick?: () => void }) {
  const { t, locale } = useT();
  const colour = eventColour(o.event, members);
  const people = o.event.member_ids.map((id) => members.find((m) => m.id === id)).filter(Boolean) as Member[];
  const Tag = onClick ? "button" : "div";
  return (
    <Tag onClick={onClick}
      className="flex w-full items-stretch gap-3 rounded-2xl bg-surface p-3 text-left shadow-sm"
      style={{ borderLeft: `6px solid ${colour}`, background: `color-mix(in srgb, ${colour} 10%, var(--surface))` }}>
      <span className="flex flex-1 flex-col">
        <span className="text-sm font-semibold text-muted">{timeLabel(o, t("allDay"), locale)}</span>
        <span className="text-lg font-bold">{o.event.title}</span>
        {o.event.location && <span className="text-sm text-muted">📍 {o.event.location}</span>}
      </span>
      <span className="flex items-center -space-x-1.5">
        {people.length === 0
          ? <span className="rounded-full px-2 py-0.5 text-xs font-bold text-white" style={{ background: colour }}>{t("familyTag")}</span>
          : people.map((m) => <Avatar key={m.id} member={m} size={26} />)}
      </span>
    </Tag>
  );
}
