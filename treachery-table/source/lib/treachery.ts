export const ROLES = ["leader", "guardian", "assassin", "traitor"] as const;
export type Role = (typeof ROLES)[number];
export type DeckMode = "identities" | "roles";
export type RoleCounts = Record<Role, number>;

export const ROLE_INFO = {
  leader: { title: "Leader", goal: "Take the first turn. Survive until all Assassins and Traitors are out. Your Guardians share the win." },
  guardian: { title: "Guardian", goal: "Protect the Leader. You win with the Leader if all Assassins and Traitors are out." },
  assassin: { title: "Assassin", goal: "Take out the Leader while at least one Assassin is still in the game." },
  traitor: { title: "Traitor", goal: "Be the last player standing. Take out the Assassins before the Leader." },
} satisfies Record<Role, { title: string; goal: string }>;

export const MIN_PLAYERS = 4;
export const MAX_PLAYERS = 12;

export function roleCounts(seats: number): RoleCounts {
  if (seats === 8) return { leader: 1, guardian: 2, assassin: 3, traitor: 2 };
  const assassin = Math.floor(seats / 2);
  const remaining = seats - assassin - 1;
  const traitor = Math.max(1, Math.floor(remaining / 2));
  return { leader: 1, guardian: remaining - traitor, assassin, traitor };
}

export type Card = { role: Role; title: string; oracle?: string };
export type TablePlayer = { id: string; name: string; card: Card | null };

export type RoomView = {
  code: string;
  revision: number;
  round: number;
  seats: number;
  mode: DeckMode;
  counts: RoleCounts;
  stage: "lobby" | "dealt";
  host: string;
  self: string;
  players: TablePlayer[];
};

export const ROOM_CODE = /^[A-HJ-NP-Z2-9]{8}$/;
export const MAX_NAME_LENGTH = 24;

export function normalizeCode(code: string) {
  return code.toUpperCase().replace(/\s|-/g, "");
}
