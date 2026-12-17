import { describe, expect, it } from "vitest";
import { areNearDuplicateSignals, consensusMenu, generatePreprepRecommendations, RuleBasedAiProvider } from "./signals.js";

describe("campus signal helpers", () => {
  it("parses menu text deterministically and falls back to title-cased tokens", async () => {
    const provider = new RuleBasedAiProvider();
    expect(await provider.parseMessMenu("Idli, sambar and rice")).toEqual({ items: ["Idli", "Sambar", "Rice"] });
    expect(await provider.parseMessMenu("Pasta | Soup")).toEqual({ items: ["Pasta", "Soup"] });
  });
  it("detects near duplicates and computes trust-weighted consensus", () => {
    expect(areNearDuplicateSignals(["Dal", "Rice"], ["rice", "Dal"])).toBe(true);
    expect(areNearDuplicateSignals([], [])).toBe(false);
    expect(consensusMenu([{ userId: "1", trustScore: 50, items: ["Rice", "Dal"] }, { userId: "2", trustScore: 80, items: ["Rice", "Dal"] }, { userId: "3", trustScore: 30, items: ["Rice"] }])).toEqual({ items: ["dal", "rice"], verified: true, supporters: 3 });
    expect(consensusMenu([{ userId: "admin", trustScore: 0, items: [], adminApproved: true }]).verified).toBe(true);
    expect(consensusMenu([{ userId: "x", trustScore: 0, items: [] }]).items).toEqual([]);
    expect(consensusMenu([{ userId: "repeat", trustScore: 90, items: ["Rice"] }, { userId: "repeat", trustScore: 90, items: ["Rice"] }]).supporters).toBe(1);
  });
  it("emits only confident non-zero prep advisories", () => {
    expect(generatePreprepRecommendations({ rice: 3, dal: 0 }, { rice: 2, paneer: 2 }, { rice: 0.9, paneer: 0.4, dal: 0.95 }, 42, 0.65)).toEqual([{ itemId: "rice", quantity: 5, confidence: 0.9, forecastWindow: 42 }]);
  });
});
