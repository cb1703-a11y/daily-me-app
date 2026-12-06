export type Role = "parent" | "teen";

export interface Family {
  id: string;
  name: string;
  modules: { meals?: boolean };
}

export interface Member {
  id: string;
  family_id: string;
  user_id: string;
  display_name: string;
  role: Role;
  colour: string;
  avatar_url: string | null;
}

/** Colours members can pick; first one is the app's terracotta. */
export const MEMBER_COLOURS = [
  "#D9734E", "#8FA98B", "#5B8DB8", "#C9A227", "#A066B0", "#E07A9A", "#4FA3A5", "#7A6A5B",
];

export interface List {
  id: string;
  family_id: string;
  name: string;
  kind: "shopping" | "todo" | "custom";
  position: number;
  created_at: string;
}

export interface ListItem {
  id: string;
  list_id: string;
  family_id: string;
  text: string;
  quantity: string | null;
  done: boolean;
  done_by: string | null;
  done_at: string | null;
  position: number;
  added_by: string | null;
  assigned_to?: string | null;
  created_at: string;
}

export interface Chore {
  id: string;
  family_id: string;
  title: string;
  recurrence: string | null;
  rotation: string[];
  points: number;
  active: boolean;
  created_at: string;
}

export interface ChoreDone {
  id: string;
  chore_id: string;
  family_id: string;
  member_id: string;
  done_at: string;
}

export interface CalEvent {
  id: string;
  family_id: string;
  title: string;
  starts_at: string;
  ends_at: string | null;
  all_day: boolean;
  location: string | null;
  notes: string | null;
  recurrence: string | null;
  member_ids: string[];
  created_by: string | null;
  created_at: string;
}

/** Colour for events that involve the whole family (no specific people picked). */
export const FAMILY_COLOUR = "#2F6B4F";
