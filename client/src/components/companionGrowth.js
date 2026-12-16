export const stages = [
  { name: "Hatchling", clears: 0 },
  { name: "Scout", clears: 25 },
  { name: "Guardian", clears: 100 },
];

export function growth(total = 0) {
  const index = stages.findLastIndex(stage => total >= stage.clears);
  const stage = stages[index];
  const next = stages[index + 1];
  return { index, stage, next, remaining: next ? next.clears - total : 0 };
}
