import { CLOSED_STAGES, OPEN_STAGES, STAGE_COLORS, STAGE_LABELS, STAGES, USUAL_PROBABILITY, isOpen } from "./stages";

describe("stages", () => {
  it("are in pipeline order", () => {
    expect(STAGES.map((s) => STAGE_LABELS[s])).toEqual(["New", "Qualified", "Proposal", "Negotiation", "Won", "Lost"]);
  });

  it("have their usual probabilities", () => {
    expect(STAGES.map((s) => USUAL_PROBABILITY[s])).toEqual([10, 25, 50, 75, 100, 0]);
  });

  it("know which are open", () => {
    expect(OPEN_STAGES).toEqual(["new", "qualified", "proposal", "negotiation"]);
    expect(CLOSED_STAGES).toEqual(["won", "lost"]);
    expect(STAGES.filter(isOpen)).toEqual(OPEN_STAGES);
  });

  it("use the brand colors in order, Midnight for Won and Sea Mist for Lost", () => {
    expect(STAGES.map((s) => STAGE_COLORS[s])).toEqual([
      "#06D6A0", "#FFC145", "#F78C6B", "#118AB2", "#073B4C", "#CDD8DB",
    ]);
  });
});
