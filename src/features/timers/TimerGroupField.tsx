import type { TimerGroup } from "../../dashboard/types";
import { NEW_TIMER_GROUP } from "./timerGroup";

export type TimerGroupFieldProps = {
  idPrefix: string;
  groups: TimerGroup[];
  value: string;
  onChange: (value: string) => void;
  newGroupName: string;
  onNewGroupNameChange: (value: string) => void;
};

export function TimerGroupField({
  idPrefix,
  groups,
  value,
  onChange,
  newGroupName,
  onNewGroupNameChange,
}: TimerGroupFieldProps) {
  return (
    <>
      <div className="form-field">
        <label htmlFor={`${idPrefix}-group`}>Group</label>
        <select
          id={`${idPrefix}-group`}
          value={value}
          onChange={(event) => onChange(event.target.value)}
        >
          <option value="">No group</option>
          {groups.map((group) => (
            <option key={group.id} value={group.id}>
              {group.name}
            </option>
          ))}
          <option value={NEW_TIMER_GROUP}>New group…</option>
        </select>
      </div>
      {value === NEW_TIMER_GROUP && (
        <div className="form-field">
          <label htmlFor={`${idPrefix}-new-group`}>New group name</label>
          <input
            id={`${idPrefix}-new-group`}
            value={newGroupName}
            onChange={(event) => onNewGroupNameChange(event.target.value)}
          />
        </div>
      )}
    </>
  );
}
