import type { Member } from "@/lib/types";

export function Avatar({ member, size = 32 }: { member: Member | undefined; size?: number }) {
  if (!member) return null;
  return (
    <span
      title={member.display_name}
      className="inline-flex shrink-0 items-center justify-center rounded-full font-bold text-white"
      style={{ background: member.colour, width: size, height: size, fontSize: size * 0.45 }}
    >
      {member.display_name.slice(0, 1).toUpperCase()}
    </span>
  );
}
