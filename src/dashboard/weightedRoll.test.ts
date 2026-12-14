import { describe, expect, it } from "vitest";
import { pickWeightedEntry } from "./weightedRoll";

describe("pickWeightedEntry", () => {
  const entries = [
    { id: "A", weight: 1 },
    { id: "B", weight: 3 },
  ];

  it("selects entries by weight boundary", () => {
    expect(pickWeightedEntry(entries, () => 0)?.id).toBe("A");
    expect(pickWeightedEntry(entries, () => 0.249)?.id).toBe("A");
    expect(pickWeightedEntry(entries, () => 0.25)?.id).toBe("B");
    expect(pickWeightedEntry(entries, () => 0.999)?.id).toBe("B");
  });

  it("skips zero-weight entries", () => {
    const withZero = [
      { id: "A", weight: 0 },
      { id: "B", weight: 2 },
    ];
    expect(pickWeightedEntry(withZero, () => 0)?.id).toBe("B");
  });

  it("returns null when no positive weight exists", () => {
    expect(pickWeightedEntry([], () => 0)).toBeNull();
    expect(
      pickWeightedEntry(
        [
          { id: "A", weight: 0 },
          { id: "B", weight: 0 },
        ],
        () => 0,
      ),
    ).toBeNull();
  });
});
