import { act, fireEvent, screen, within } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { createEmptyDocument, createTimer } from "../../dashboard/document";
import type { AppDocument, Timer } from "../../dashboard/types";
import { renderWithDashboard } from "../../test/renderWithDashboard";
import { playChime } from "./chime";
import { TimerSidebarPanel } from "./TimerSidebarPanel";
import { TimerStrip } from "./TimerStrip";

function documentWithTimers(...timers: Timer[]): AppDocument {
  const document = createEmptyDocument();
  document.session.timers = timers;
  return document;
}

async function waitForLoad() {
  await act(async () => {
    await Promise.resolve();
    await Promise.resolve();
    await Promise.resolve();
  });
}

type FakeOscillator = {
  type: string;
  frequency: { setValueAtTime: ReturnType<typeof vi.fn> };
  connect: ReturnType<typeof vi.fn>;
  start: ReturnType<typeof vi.fn>;
  stop: ReturnType<typeof vi.fn>;
};

type FakeGain = {
  gain: {
    setValueAtTime: ReturnType<typeof vi.fn>;
    exponentialRampToValueAtTime: ReturnType<typeof vi.fn>;
  };
  connect: ReturnType<typeof vi.fn>;
};

function installFakeAudioContext() {
  const oscillators: FakeOscillator[] = [];
  const gains: FakeGain[] = [];
  class FakeAudioContext {
    currentTime = 0;
    destination = {};

    createOscillator(): FakeOscillator {
      const oscillator: FakeOscillator = {
        type: "",
        frequency: { setValueAtTime: vi.fn() },
        connect: vi.fn(),
        start: vi.fn(),
        stop: vi.fn(),
      };
      oscillators.push(oscillator);
      return oscillator;
    }

    createGain(): FakeGain {
      const gain: FakeGain = {
        gain: {
          setValueAtTime: vi.fn(),
          exponentialRampToValueAtTime: vi.fn(),
        },
        connect: vi.fn(),
      };
      gains.push(gain);
      return gain;
    }
  }

  Object.defineProperty(window, "AudioContext", {
    configurable: true,
    writable: true,
    value: FakeAudioContext,
  });

  return { oscillators, gains };
}

let originalAudioContext: PropertyDescriptor | undefined;

beforeEach(() => {
  vi.useFakeTimers();
  vi.setSystemTime(new Date("2026-12-14T12:00:00.000Z"));
  originalAudioContext = Object.getOwnPropertyDescriptor(window, "AudioContext");
});

afterEach(() => {
  vi.useRealTimers();
  if (originalAudioContext) {
    Object.defineProperty(window, "AudioContext", originalAudioContext);
  } else {
    Reflect.deleteProperty(window, "AudioContext");
  }
});

describe("Timers", () => {
  it("adds a timer from the sidebar form, shows it in the strip, and clears the form", async () => {
    const onClose = vi.fn();
    const { readDocument } = renderWithDashboard(
      <>
        <TimerSidebarPanel onClose={onClose} />
        <TimerStrip />
      </>,
      createEmptyDocument(),
    );
    await waitForLoad();

    expect(screen.getByText(/no timers/i)).toBeInTheDocument();

    fireEvent.change(screen.getByLabelText("Timer name"), {
      target: { value: "Round Timer" },
    });
    fireEvent.change(screen.getByLabelText("Minutes"), { target: { value: "1" } });
    fireEvent.change(screen.getByLabelText("Seconds"), { target: { value: "30" } });
    fireEvent.click(screen.getByRole("button", { name: "Add timer" }));

    expect(readDocument().session.timers).toHaveLength(1);
    expect(readDocument().session.timers[0]).toMatchObject({
      name: "Round Timer",
      durationMs: 90_000,
      remainingMs: 90_000,
      status: "idle",
      muted: false,
    });
    expect(screen.getByText("Round Timer")).toBeInTheDocument();
    expect(screen.getByText("01:30")).toBeInTheDocument();
    expect(screen.getByLabelText("Timer name")).toHaveValue("");
    expect(screen.getByLabelText("Minutes")).toHaveValue("");
    expect(screen.getByLabelText("Seconds")).toHaveValue("");

    fireEvent.change(screen.getByLabelText("Timer name"), {
      target: { value: "Second Timer" },
    });
    fireEvent.change(screen.getByLabelText("Seconds"), { target: { value: "45" } });
    fireEvent.click(screen.getByRole("button", { name: "Add timer" }));

    expect(readDocument().session.timers).toHaveLength(2);
    expect(readDocument().session.timers[1]).toMatchObject({
      name: "Second Timer",
      durationMs: 45_000,
    });

    fireEvent.click(screen.getByRole("button", { name: "Close panel" }));
    expect(onClose).toHaveBeenCalledTimes(1);
  });

  it("rejects an empty name or zero duration in the sidebar form without dispatching", async () => {
    const { readDocument } = renderWithDashboard(
      <TimerSidebarPanel onClose={() => {}} />,
      createEmptyDocument(),
    );
    await waitForLoad();

    fireEvent.click(screen.getByRole("button", { name: "Add timer" }));
    expect(screen.getByRole("alert")).toHaveTextContent(/name/i);
    expect(readDocument().session.timers).toHaveLength(0);

    fireEvent.change(screen.getByLabelText("Timer name"), { target: { value: "Bad" } });
    fireEvent.change(screen.getByLabelText("Minutes"), { target: { value: "0" } });
    fireEvent.change(screen.getByLabelText("Seconds"), { target: { value: "0" } });
    fireEvent.click(screen.getByRole("button", { name: "Add timer" }));
    expect(screen.getByRole("alert")).toHaveTextContent(/duration/i);
    expect(readDocument().session.timers).toHaveLength(0);
  });

  it("starts, pauses, adjusts, resets, and removes a timer from the strip", async () => {
    const timer = createTimer({
      id: "timer-1",
      name: "Round",
      durationMs: 30_000,
      remainingMs: 30_000,
    });
    const { readDocument } = renderWithDashboard(
      <TimerStrip />,
      documentWithTimers(timer),
    );
    await waitForLoad();

    const root = document.getElementById("item-timer-1");
    expect(root).not.toBeNull();
    const scope = within(root as HTMLElement);
    expect(scope.getByText("00:30")).toBeInTheDocument();

    const minus = scope.getByRole("button", { name: "-10s" });
    const plus = scope.getByRole("button", { name: "+10s" });
    expect(minus).toBeEnabled();
    expect(plus).toBeEnabled();

    fireEvent.click(minus);
    expect(scope.getByText("00:20")).toBeInTheDocument();
    fireEvent.click(plus);
    expect(scope.getByText("00:30")).toBeInTheDocument();

    fireEvent.click(scope.getByRole("button", { name: "Start" }));
    expect(readDocument().session.timers[0].status).toBe("running");
    expect(scope.getByRole("button", { name: "Pause" })).toBeInTheDocument();
    expect(scope.getByRole("button", { name: "-10s" })).toBeDisabled();
    expect(scope.getByRole("button", { name: "+10s" })).toBeDisabled();

    act(() => {
      vi.advanceTimersByTime(5_000);
    });
    expect(scope.getByText("00:25")).toBeInTheDocument();

    fireEvent.click(scope.getByRole("button", { name: "Pause" }));
    expect(readDocument().session.timers[0]).toMatchObject({
      status: "paused",
      remainingMs: 25_000,
    });
    expect(scope.getByRole("button", { name: "Start" })).toBeInTheDocument();
    expect(scope.getByRole("button", { name: "-10s" })).toBeEnabled();

    fireEvent.click(scope.getByRole("button", { name: "-10s" }));
    expect(scope.getByText("00:15")).toBeInTheDocument();

    fireEvent.click(scope.getByRole("button", { name: "Reset" }));
    expect(readDocument().session.timers[0]).toMatchObject({
      status: "idle",
      remainingMs: 30_000,
    });
    expect(scope.getByText("00:30")).toBeInTheDocument();

    fireEvent.click(scope.getByRole("button", { name: "Remove" }));
    expect(readDocument().session.timers).toHaveLength(0);
    expect(document.getElementById("item-timer-1")).toBeNull();
    expect(screen.getByText(/no timers/i)).toBeInTheDocument();
  });

  it("validates timer creation in the editor", async () => {
    const { readDocument } = renderWithDashboard(<TimerStrip />, createEmptyDocument());
    await waitForLoad();

    fireEvent.click(screen.getByRole("button", { name: "+ Timer" }));
    const dialog = screen.getByRole("dialog", { name: "Add timer" });
    const scope = within(dialog);
    fireEvent.click(scope.getByRole("button", { name: "Save" }));
    expect(scope.getByRole("alert")).toHaveTextContent(/name/i);
    expect(readDocument().session.timers).toHaveLength(0);

    fireEvent.change(scope.getByLabelText("Timer name"), { target: { value: "Zero" } });
    fireEvent.change(scope.getByLabelText("Minutes"), { target: { value: "0" } });
    fireEvent.change(scope.getByLabelText("Seconds"), { target: { value: "0" } });
    fireEvent.click(scope.getByRole("button", { name: "Save" }));
    expect(scope.getByRole("alert")).toHaveTextContent(/duration/i);
    expect(readDocument().session.timers).toHaveLength(0);

    fireEvent.change(scope.getByLabelText("Seconds"), { target: { value: "45" } });
    fireEvent.click(scope.getByRole("button", { name: "Save" }));
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
    expect(readDocument().session.timers).toHaveLength(1);
    expect(readDocument().session.timers[0]).toMatchObject({
      name: "Zero",
      durationMs: 45_000,
      remainingMs: 45_000,
      status: "idle",
      muted: false,
    });
  });

  it("resets a timer to idle when editing its duration", async () => {
    const start = Date.now();
    const running = createTimer({
      id: "running-1",
      name: "Running",
      durationMs: 30_000,
      remainingMs: 30_000,
      status: "running",
      endsAt: start + 30_000,
    });
    const { readDocument } = renderWithDashboard(
      <TimerStrip />,
      documentWithTimers(running),
    );
    await waitForLoad();

    const root = document.getElementById("item-running-1") as HTMLElement;
    fireEvent.click(within(root).getByRole("button", { name: "Edit" }));
    const dialog = screen.getByRole("dialog", { name: "Edit timer" });
    const scope = within(dialog);
    expect(scope.getByLabelText("Timer name")).toHaveValue("Running");
    expect(scope.getByLabelText("Minutes")).toHaveValue("0");
    expect(scope.getByLabelText("Seconds")).toHaveValue("30");

    fireEvent.change(scope.getByLabelText("Seconds"), { target: { value: "0" } });
    fireEvent.click(scope.getByRole("button", { name: "Save" }));
    expect(scope.getByRole("alert")).toHaveTextContent(/duration/i);
    expect(readDocument().session.timers[0].durationMs).toBe(30_000);

    fireEvent.change(scope.getByLabelText("Timer name"), {
      target: { value: "Running Updated" },
    });
    fireEvent.change(scope.getByLabelText("Seconds"), { target: { value: "45" } });
    fireEvent.click(scope.getByLabelText("Muted"));
    fireEvent.click(scope.getByRole("button", { name: "Save" }));

    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
    const updated = readDocument().session.timers[0];
    expect(updated).toMatchObject({
      name: "Running Updated",
      durationMs: 45_000,
      remainingMs: 45_000,
      status: "idle",
      muted: true,
    });
    expect(updated.endsAt).toBeUndefined();
  });

  it("shows Done after ticking past the end and keeps the timer removable", async () => {
    const start = Date.now();
    const running = createTimer({
      id: "done-1",
      name: "Finishing",
      durationMs: 1_000,
      remainingMs: 1_000,
      status: "running",
      endsAt: start + 1_000,
    });
    const { readDocument } = renderWithDashboard(
      <TimerStrip />,
      documentWithTimers(running),
    );
    await waitForLoad();

    const root = document.getElementById("item-done-1") as HTMLElement;
    const scope = within(root);
    expect(scope.queryByText("Done")).not.toBeInTheDocument();
    expect(scope.getByText("00:01")).toBeInTheDocument();

    act(() => {
      vi.advanceTimersByTime(1_000);
    });

    expect(readDocument().session.timers[0].status).toBe("finished");
    expect(scope.getByText("Done")).toBeInTheDocument();
    expect(scope.getByText("00:00")).toBeInTheDocument();
    expect(scope.getByRole("button", { name: "-10s" })).toBeDisabled();
    expect(scope.getByRole("button", { name: "+10s" })).toBeDisabled();

    fireEvent.click(scope.getByRole("button", { name: "Remove" }));
    expect(readDocument().session.timers).toHaveLength(0);
    expect(screen.queryByText("Finishing")).not.toBeInTheDocument();
  });

  it("toggles the muted state", async () => {
    const timer = createTimer({
      id: "mute-1",
      name: "Muted Timer",
      durationMs: 60_000,
      remainingMs: 60_000,
    });
    const { readDocument } = renderWithDashboard(
      <TimerStrip />,
      documentWithTimers(timer),
    );
    await waitForLoad();

    const root = document.getElementById("item-mute-1") as HTMLElement;
    const scope = within(root);
    fireEvent.click(scope.getByRole("button", { name: "Mute" }));
    expect(readDocument().session.timers[0].muted).toBe(true);
    expect(scope.getByRole("button", { name: "Unmute" })).toBeInTheDocument();
    expect(scope.getByText("Muted")).toBeInTheDocument();

    fireEvent.click(scope.getByRole("button", { name: "Unmute" }));
    expect(readDocument().session.timers[0].muted).toBe(false);
    expect(scope.getByRole("button", { name: "Mute" })).toBeInTheDocument();
  });

  it("renders an accessible dialog and closes it with the button or Escape", async () => {
    renderWithDashboard(<TimerStrip />, createEmptyDocument());
    await waitForLoad();

    fireEvent.click(screen.getByRole("button", { name: "+ Timer" }));
    let dialog = screen.getByRole("dialog", { name: "Add timer" });
    expect(dialog).toHaveAttribute("aria-modal", "true");
    expect(
      within(dialog).getByRole("heading", { level: 2, name: "Add timer" }),
    ).toBeInTheDocument();
    expect(within(dialog).getByRole("button", { name: "Close dialog" })).toBeInTheDocument();

    fireEvent.keyDown(window, { key: "Enter" });
    expect(screen.getByRole("dialog")).toBeInTheDocument();
    fireEvent.keyDown(window, { key: "Escape" });
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: "+ Timer" }));
    dialog = screen.getByRole("dialog", { name: "Add timer" });
    fireEvent.click(within(dialog).getByRole("button", { name: "Close dialog" }));
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
  });

  it("plays a short sine chime once when an unmuted running timer finishes", async () => {
    const { oscillators, gains } = installFakeAudioContext();
    const start = Date.now();
    const running = createTimer({
      id: "chime-1",
      name: "Chime",
      durationMs: 1_000,
      remainingMs: 1_000,
      status: "running",
      endsAt: start + 1_000,
    });
    renderWithDashboard(<TimerStrip />, documentWithTimers(running));
    await waitForLoad();

    expect(oscillators).toHaveLength(0);

    act(() => {
      vi.advanceTimersByTime(500);
    });
    expect(oscillators).toHaveLength(0);

    act(() => {
      vi.advanceTimersByTime(500);
    });
    expect(oscillators).toHaveLength(1);
    expect(oscillators[0].type).toBe("sine");
    expect(oscillators[0].start).toHaveBeenCalledTimes(1);
    expect(oscillators[0].stop).toHaveBeenCalledWith(0.15);
    expect(gains).toHaveLength(1);
    expect(gains[0].connect).toHaveBeenCalled();

    act(() => {
      vi.advanceTimersByTime(1_000);
    });
    expect(oscillators).toHaveLength(1);
  });

  it("does not chime for a muted timer or on initial load", async () => {
    const { oscillators } = installFakeAudioContext();
    const start = Date.now();
    const mutedRunning = createTimer({
      id: "muted-running",
      name: "Muted Running",
      durationMs: 1_000,
      remainingMs: 1_000,
      status: "running",
      endsAt: start + 1_000,
      muted: true,
    });
    const alreadyFinished = createTimer({
      id: "already-finished",
      name: "Already Finished",
      durationMs: 1_000,
      remainingMs: 0,
      status: "finished",
    });
    renderWithDashboard(
      <TimerStrip />,
      documentWithTimers(mutedRunning, alreadyFinished),
    );
    await waitForLoad();

    act(() => {
      vi.advanceTimersByTime(1_000);
    });
    expect(oscillators).toHaveLength(0);
  });

  it("playChime is a safe no-op without AudioContext and swallows audio errors", () => {
    Object.defineProperty(window, "AudioContext", {
      configurable: true,
      writable: true,
      value: undefined,
    });
    expect(() => playChime()).not.toThrow();

    Object.defineProperty(window, "AudioContext", {
      configurable: true,
      writable: true,
      value: class {
        constructor() {
          throw new Error("Audio blocked");
        }
      },
    });
    expect(() => playChime()).not.toThrow();
  });
});
