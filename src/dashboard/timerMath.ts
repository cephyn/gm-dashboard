import type { Timer } from "./types";

export const ADJUST_STEP_MS = 10_000;

export function parseInitialValue(input: string): number | null {
  const trimmed = input.trim();
  if (!/^\d+$/.test(trimmed)) return null;
  const value = Number(trimmed);
  return Number.isSafeInteger(value) ? value : null;
}

export function timerRemainingMs(timer: Timer, now: number): number {
  if (timer.status === "running" && timer.endsAt !== undefined) {
    return Math.max(0, timer.endsAt - now);
  }
  return Math.max(0, timer.remainingMs);
}

export function formatDuration(ms: number): string {
  const totalSeconds = Math.max(0, Math.ceil(ms / 1000));
  const hours = Math.floor(totalSeconds / 3600);
  const minutes = Math.floor((totalSeconds % 3600) / 60);
  const seconds = totalSeconds % 60;
  const pad = (value: number) => String(value).padStart(2, "0");
  if (totalSeconds >= 3600) {
    return `${hours}:${pad(minutes)}:${pad(seconds)}`;
  }
  return `${pad(minutes)}:${pad(seconds)}`;
}

export function durationFromParts(minutes: string, seconds: string): number | null {
  const trimmedMinutes = minutes.trim();
  const trimmedSeconds = seconds.trim();
  const isDigits = (value: string) => /^\d+$/.test(value);
  if (
    (trimmedMinutes !== "" && !isDigits(trimmedMinutes)) ||
    (trimmedSeconds !== "" && !isDigits(trimmedSeconds))
  ) {
    return null;
  }

  const minuteValue = trimmedMinutes === "" ? 0 : Number(trimmedMinutes);
  const secondValue = trimmedSeconds === "" ? 0 : Number(trimmedSeconds);
  if (
    !Number.isSafeInteger(minuteValue) ||
    !Number.isSafeInteger(secondValue) ||
    secondValue > 59
  ) {
    return null;
  }
  const totalSeconds = minuteValue * 60 + secondValue;
  const totalMs = totalSeconds * 1000;
  return totalSeconds > 0 && Number.isSafeInteger(totalMs) ? totalMs : null;
}
