import { createTimerGroup } from "../../dashboard/document";
import type { TimerGroup } from "../../dashboard/types";

export const NEW_TIMER_GROUP = "__new__";

export type ResolvedTimerGroup =
  | { ok: false; error: string }
  | { ok: true; groupId?: string; newGroup?: TimerGroup };

export function resolveTimerGroup(
  groups: TimerGroup[],
  choice: string,
  newGroupName: string,
): ResolvedTimerGroup {
  if (choice === "") return { ok: true };
  if (choice !== NEW_TIMER_GROUP) {
    return groups.some((group) => group.id === choice)
      ? { ok: true, groupId: choice }
      : { ok: true };
  }
  const name = newGroupName.trim();
  if (name === "") {
    return { ok: false, error: "Enter a group name or select No group." };
  }
  const existing = groups.find(
    (group) => group.name.toLowerCase() === name.toLowerCase(),
  );
  if (existing) return { ok: true, groupId: existing.id };
  const newGroup = createTimerGroup(name);
  return { ok: true, groupId: newGroup.id, newGroup };
}
