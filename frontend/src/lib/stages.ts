// The six pipeline stages (spec 4.3) and their colors (Decision 1).

export type Stage = "new" | "qualified" | "proposal" | "negotiation" | "won" | "lost";

export const STAGES: Stage[] = ["new", "qualified", "proposal", "negotiation", "won", "lost"];
export const OPEN_STAGES: Stage[] = ["new", "qualified", "proposal", "negotiation"];
export const CLOSED_STAGES: Stage[] = ["won", "lost"];
export const FUNNEL_STAGES: Stage[] = ["new", "qualified", "proposal", "negotiation", "won"];

export const STAGE_LABELS: Record<Stage, string> = {
  new: "New",
  qualified: "Qualified",
  proposal: "Proposal",
  negotiation: "Negotiation",
  won: "Won",
  lost: "Lost",
};

export const USUAL_PROBABILITY: Record<Stage, number> = {
  new: 10,
  qualified: 25,
  proposal: 50,
  negotiation: 75,
  won: 100,
  lost: 0,
};

/** Fill colors: the brand colors in order for the open stages, Midnight for Won, Sea Mist for Lost. */
export const STAGE_COLORS: Record<Stage, string> = {
  new: "#06D6A0",
  qualified: "#FFC145",
  proposal: "#F78C6B",
  negotiation: "#118AB2",
  won: "#073B4C",
  lost: "#CDD8DB",
};

/** Text shades for small text in a stage's color, each at least 4.5:1 on white (Decision 2). */
export const STAGE_TEXT_COLORS: Record<Stage, string> = {
  new: "#047E5E",
  qualified: "#8C6A26",
  proposal: "#A35C47",
  negotiation: "#0F789B",
  won: "#073B4C",
  lost: "#073B4C",
};

export function isOpen(stage: Stage): boolean {
  return OPEN_STAGES.includes(stage);
}

export function isStage(value: unknown): value is Stage {
  return typeof value === "string" && (STAGES as string[]).includes(value);
}
