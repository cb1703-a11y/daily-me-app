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
