export const CREATURE_CSV_TEMPLATE_FILENAME = "My Creatures.csv";
export const CREATURE_CSV_TEMPLATE =
  "name,system,tags,maxHp,notes,AC,Speed\n";

export function creatureCsvTemplateHref(): string {
  return `data:text/csv;charset=utf-8,${encodeURIComponent(CREATURE_CSV_TEMPLATE)}`;
}
