function positiveWeight(weight: number): number {
  return Number.isFinite(weight) && weight > 0 ? weight : 0;
}

export function pickWeightedEntry<T extends { weight: number }>(
  entries: readonly T[],
  random: () => number = Math.random,
): T | null {
  const total = entries.reduce((sum, entry) => sum + positiveWeight(entry.weight), 0);
  if (total === 0) {
    return null;
  }

  let target = random() * total;
  for (const entry of entries) {
    const weight = positiveWeight(entry.weight);
    if (weight === 0) {
      continue;
    }
    if (target < weight) {
      return entry;
    }
    target -= weight;
  }
  return null;
}
