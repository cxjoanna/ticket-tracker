export const TICKET_TYPES = ["bug", "feature", "fix"] as const;
export type TicketType = (typeof TICKET_TYPES)[number];

export const TICKET_STATES = [
  "new",
  "ready_for_implementation",
  "in_progress",
  "ready_for_acceptance",
  "done",
] as const;
export type TicketState = (typeof TICKET_STATES)[number];

const STATE_LABELS: Record<TicketState, string> = {
  new: "New",
  ready_for_implementation: "Ready for Implementation",
  in_progress: "In Progress",
  ready_for_acceptance: "Ready for Acceptance",
  done: "Done",
};

export function stateLabel(state: TicketState): string {
  return STATE_LABELS[state] ?? state;
}

export function typeLabel(type: TicketType): string {
  return type.charAt(0).toUpperCase() + type.slice(1);
}

// DataArt brand palette. Teams are assigned a stable color from it so each team
// is visually distinguishable across the board and management screens.
export const TEAM_COLORS = [
  "#F0503C", // coral
  "#284086", // navy
  "#2BC6BF", // teal
  "#FFB133", // amber
  "#53CFF8", // sky
  "#70529F", // purple
  "#FFDE55", // yellow
  "#000000", // black
] as const;

export function teamColor(key: string): string {
  let h = 0;
  for (let i = 0; i < key.length; i++) {
    h = (h * 31 + key.charCodeAt(i)) >>> 0;
  }
  return TEAM_COLORS[h % TEAM_COLORS.length];
}

export interface Team {
  id: string;
  name: string;
  created_at: string;
  modified_at: string;
  ticket_count: number;
  epic_count: number;
}

export interface Epic {
  id: string;
  team_id: string;
  title: string;
  description: string | null;
  created_at: string;
  modified_at: string;
  ticket_count: number;
}

export interface Ticket {
  id: string;
  team_id: string;
  epic_id: string | null;
  type: TicketType;
  state: TicketState;
  title: string;
  body: string;
  created_by: string;
  created_by_email: string | null;
  epic_title: string | null;
  created_at: string;
  modified_at: string;
}

export interface Comment {
  id: string;
  ticket_id: string;
  author_id: string;
  author_email: string | null;
  body: string;
  created_at: string;
}
