import { act, fireEvent, screen, within } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { useDashboard } from "../../dashboard/DashboardContext";
import {
  activeSession,
  createEmptyDocument,
  createEmptySession,
  createIncrementalTimer,
  createTimer,
  createWorkspace,
} from "../../dashboard/document";
import type { AppDocument, Timer } from "../../dashboard/types";
import { renderWithDashboard } from "../../test/renderWithDashboard";
import { playChime } from "./chime";
import { TimerSidebarPanel } from "./TimerSidebarPanel";
import { TimerStrip } from "./TimerStrip";

function documentWithTimers(...timers: Timer[]): AppDocument {
  const document = createEmptyDocument();
  activeSession(document).timers = timers;
  return document;
}

function SwitchWorkspaceProbe({ target }: { target: string }) {
  const { dispatch } = useDashboard();
  return (
    <button type="button" onClick={() => dispatch({ type: "SWITCH_WORKSPACE", id: target })}>
      switch workspace
    </button>
  );
}

function incrementalValues(document: AppDocument): Array<number | undefined> {
  return activeSession(document).timers.map((timer) =>
    timer.type === "incremental" ? timer.value : undefined,
  );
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
  it("renders timer controls as icon-only buttons with tooltips", async () => {
    renderWithDashboard(
      <TimerStrip />,
      documentWithTimers(
        createTimer({ id: "timer-icon", name: "Round", durationMs: 60_000 }),
      ),
    );
    await waitForLoad();

    const scope = within(
      document.getElementById("item-timer-icon") as HTMLElement,
    );
    const start = scope.getByRole("button", { name: "Start" });
    expect(start).toHaveAttribute("title", "Start");
    expect(start).toHaveTextContent("");
    expect(start.querySelector("svg")).toHaveAttribute("aria-hidden", "true");
    expect(scope.getByRole("button", { name: "Reset" })).toHaveAttribute(
      "title",
      "Reset",
    );
    expect(scope.getByRole("button", { name: "Edit" })).toHaveAttribute(
      "title",
      "Edit",
    );
  });

  it("creates a timer group and adjusts all its timers at once", async () => {
    const { readDocument } = renderWithDashboard(
      <>
        <TimerSidebarPanel onClose={() => {}} />
        <TimerStrip />
      </>,
      createEmptyDocument(),
    );
    await waitForLoad();

    fireEvent.change(screen.getByLabelText("Timer name"), { target: { value: "Kobold" } });
    fireEvent.change(screen.getByLabelText("Timer type"), { target: { value: "incremental" } });
    fireEvent.change(screen.getByLabelText("Starting value"), { target: { value: "2" } });
    fireEvent.change(screen.getByLabelText("Group"), { target: { value: "__new__" } });
    fireEvent.change(screen.getByLabelText("New group name"), { target: { value: "Initiative" } });
    fireEvent.click(screen.getByRole("button", { name: "Add timer" }));

    const groupId = activeSession(readDocument()).timerGroups[0].id;
    expect(activeSession(readDocument()).timerGroups).toEqual([
      { id: groupId, name: "Initiative" },
    ]);
    expect(activeSession(readDocument()).timers[0]).toMatchObject({ groupId });

    fireEvent.change(screen.getByLabelText("Timer name"), { target: { value: "Goblin" } });
    fireEvent.change(screen.getByLabelText("Timer type"), { target: { value: "incremental" } });
    fireEvent.change(screen.getByLabelText("Starting value"), { target: { value: "0" } });
    fireEvent.change(screen.getByLabelText("Group"), { target: { value: groupId } });
    fireEvent.click(screen.getByRole("button", { name: "Add timer" }));

    const group = screen.getByRole("region", { name: "Initiative" });
    const increaseAll = within(group).getByRole("button", { name: "Increase all" });
    const decreaseAll = within(group).getByRole("button", { name: "Decrease all" });
    expect(decreaseAll).toBeEnabled();

    fireEvent.click(increaseAll);
    expect(within(group).getByText("3")).toBeInTheDocument();
    expect(within(group).getByText("1")).toBeInTheDocument();
    expect(incrementalValues(readDocument())).toEqual([3, 1]);

    fireEvent.click(decreaseAll);
    expect(incrementalValues(readDocument())).toEqual([2, 0]);
    expect(within(group).getByText("2")).toBeInTheDocument();
    expect(within(group).getByText("0")).toBeInTheDocument();

    const kobold = activeSession(readDocument()).timers[0];
    const koboldCard = document.getElementById(`item-${kobold.id}`) as HTMLElement;
    fireEvent.click(within(koboldCard).getByRole("button", { name: "Increase" }));
    expect(incrementalValues(readDocument())).toEqual([3, 0]);

    fireEvent.click(decreaseAll);
    fireEvent.click(decreaseAll);
    expect(incrementalValues(readDocument())).toEqual([1, 0]);
    fireEvent.click(decreaseAll);
    expect(incrementalValues(readDocument())).toEqual([0, 0]);
    expect(decreaseAll).toBeDisabled();
  });

  it("validates a new group name and reuses an existing group name", async () => {
    const doc = createEmptyDocument();
    activeSession(doc).timerGroups = [{ id: "g1", name: "Initiative" }];
    const { readDocument } = renderWithDashboard(
      <TimerSidebarPanel onClose={() => {}} />,
      doc,
    );
    await waitForLoad();

    fireEvent.change(screen.getByLabelText("Timer name"), { target: { value: "Kobold" } });
    fireEvent.change(screen.getByLabelText("Timer type"), { target: { value: "incremental" } });
    fireEvent.change(screen.getByLabelText("Group"), { target: { value: "__new__" } });
    fireEvent.change(screen.getByLabelText("New group name"), { target: { value: "   " } });
    fireEvent.click(screen.getByRole("button", { name: "Add timer" }));
    expect(screen.getByRole("alert")).toHaveTextContent(/group name/i);
    expect(activeSession(readDocument()).timers).toHaveLength(0);

    fireEvent.change(screen.getByLabelText("New group name"), {
      target: { value: " initiative " },
    });
    fireEvent.click(screen.getByRole("button", { name: "Add timer" }));
    expect(activeSession(readDocument()).timerGroups).toEqual([{ id: "g1", name: "Initiative" }]);
    expect(activeSession(readDocument()).timers[0]).toMatchObject({ groupId: "g1" });
  });

  it("moves an incremental timer to a new group and prunes an empty group", async () => {
    const doc = createEmptyDocument();
    activeSession(doc).timerGroups = [{ id: "g1", name: "Initiative" }];
    activeSession(doc).timers = [{ ...createIncrementalTimer("Kobold", 1, "g1"), id: "kobald" }];
    const { readDocument } = renderWithDashboard(<TimerStrip />, doc);
    await waitForLoad();

    expect(screen.getByRole("region", { name: "Initiative" })).toBeInTheDocument();
    fireEvent.click(within(screen.getByRole("article")).getByRole("button", { name: "Edit" }));
    const dialog = screen.getByRole("dialog", { name: "Edit timer" });
    expect(within(dialog).getByLabelText("Group")).toHaveValue("g1");
    fireEvent.change(within(dialog).getByLabelText("Group"), { target: { value: "__new__" } });
    fireEvent.change(within(dialog).getByLabelText("New group name"), {
      target: { value: "Turns" },
    });
    fireEvent.click(within(dialog).getByRole("button", { name: "Save" }));

    const newGroupId = activeSession(readDocument()).timerGroups[0].id;
    expect(activeSession(readDocument()).timerGroups).toEqual([{ id: newGroupId, name: "Turns" }]);
    expect(activeSession(readDocument()).timers[0]).toMatchObject({
      id: "kobald",
      groupId: newGroupId,
      value: 1,
    });
    expect(screen.queryByRole("region", { name: "Initiative" })).not.toBeInTheDocument();
    const group = screen.getByRole("region", { name: "Turns" });
    fireEvent.click(within(group).getByRole("button", { name: "Remove" }));
    expect(activeSession(readDocument()).timers).toHaveLength(0);
    expect(activeSession(readDocument()).timerGroups).toEqual([]);
  });

  it("creates and adjusts an incremental timer without going below zero", async () => {
    const { readDocument } = renderWithDashboard(
      <>
        <TimerSidebarPanel onClose={() => {}} />
        <TimerStrip />
      </>,
      createEmptyDocument(),
    );
    await waitForLoad();

    fireEvent.change(screen.getByLabelText("Timer name"), { target: { value: "Rounds" } });
    fireEvent.change(screen.getByLabelText("Timer type"), { target: { value: "incremental" } });
    fireEvent.change(screen.getByLabelText("Starting value"), { target: { value: "2" } });
    fireEvent.click(screen.getByRole("button", { name: "Add timer" }));

    const timer = screen.getByRole("article");
    expect(within(timer).getByText("2")).toBeInTheDocument();
    expect(within(timer).queryByRole("button", { name: "Start" })).not.toBeInTheDocument();
    fireEvent.click(within(timer).getByRole("button", { name: "Decrease" }));
    fireEvent.click(within(timer).getByRole("button", { name: "Decrease" }));
    expect(within(timer).getByText("0")).toBeInTheDocument();
    expect(within(timer).getByRole("button", { name: "Decrease" })).toBeDisabled();
    fireEvent.click(within(timer).getByRole("button", { name: "Increase" }));
    expect(within(timer).getByText("1")).toBeInTheDocument();
    fireEvent.click(within(timer).getByRole("button", { name: "Reset" }));
    expect(within(timer).getByText("2")).toBeInTheDocument();
    expect(activeSession(readDocument()).timers[0]).toMatchObject({
      type: "incremental", initialValue: 2, value: 2,
    });
  });

  it("creates an incremental timer from the strip and edits its starting value", async () => {
    const { readDocument } = renderWithDashboard(<TimerStrip />, createEmptyDocument());
    await waitForLoad();

    fireEvent.click(screen.getByRole("button", { name: "+ Timer" }));
    fireEvent.change(screen.getByLabelText("Timer name"), { target: { value: "Turns" } });
    fireEvent.change(screen.getByLabelText("Timer type"), { target: { value: "incremental" } });
    fireEvent.change(screen.getByLabelText("Starting value"), { target: { value: "3" } });
    fireEvent.change(screen.getByLabelText("Group"), { target: { value: "__new__" } });
    fireEvent.change(screen.getByLabelText("New group name"), { target: { value: "Rounds" } });
    fireEvent.click(screen.getByRole("button", { name: "Save" }));

    const groupId = activeSession(readDocument()).timerGroups[0].id;
    expect(activeSession(readDocument()).timerGroups).toEqual([{ id: groupId, name: "Rounds" }]);
    expect(activeSession(readDocument()).timers[0]).toMatchObject({ groupId });
    const timer = screen.getByRole("article");
    fireEvent.click(within(timer).getByRole("button", { name: "Increase" }));
    fireEvent.click(within(timer).getByRole("button", { name: "Edit" }));
    fireEvent.change(screen.getByLabelText("Timer name"), { target: { value: "Round count" } });
    fireEvent.click(screen.getByRole("button", { name: "Save" }));
    expect(within(timer).getByText("4")).toBeInTheDocument();
    fireEvent.click(within(timer).getByRole("button", { name: "Edit" }));
    fireEvent.change(screen.getByLabelText("Starting value"), { target: { value: "5" } });
    fireEvent.click(screen.getByRole("button", { name: "Save" }));
    expect(within(timer).getByText("5")).toBeInTheDocument();
  });

  it.each(["", "-1", "1.5", "9007199254740992"])(
    "rejects the invalid incremental starting value %j",
    async (value) => {
      const { readDocument } = renderWithDashboard(
        <TimerSidebarPanel onClose={() => {}} />,
        createEmptyDocument(),
      );
      await waitForLoad();
      fireEvent.change(screen.getByLabelText("Timer name"), { target: { value: "Rounds" } });
      fireEvent.change(screen.getByLabelText("Timer type"), { target: { value: "incremental" } });
      fireEvent.change(screen.getByLabelText("Starting value"), { target: { value } });
      fireEvent.click(screen.getByRole("button", { name: "Add timer" }));
      expect(screen.getByRole("alert")).toHaveTextContent(/non-negative whole number/i);
      expect(activeSession(readDocument()).timers).toHaveLength(0);
    },
  );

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

    expect(activeSession(readDocument()).timers).toHaveLength(1);
    expect(activeSession(readDocument()).timers[0]).toMatchObject({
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

    expect(activeSession(readDocument()).timers).toHaveLength(2);
    expect(activeSession(readDocument()).timers[1]).toMatchObject({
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
    expect(activeSession(readDocument()).timers).toHaveLength(0);

    fireEvent.change(screen.getByLabelText("Timer name"), { target: { value: "Bad" } });
    fireEvent.change(screen.getByLabelText("Minutes"), { target: { value: "0" } });
    fireEvent.change(screen.getByLabelText("Seconds"), { target: { value: "0" } });
    fireEvent.click(screen.getByRole("button", { name: "Add timer" }));
    expect(screen.getByRole("alert")).toHaveTextContent(/duration/i);
    expect(activeSession(readDocument()).timers).toHaveLength(0);
  });

  it("starts, pauses, adjusts, resets, and removes a timer from the strip", async () => {
    const timer = createTimer({
      id: "timer-1",
      name: "Round",
      durationMs: 120_000,
      remainingMs: 120_000,
    });
    const { readDocument } = renderWithDashboard(
      <TimerStrip />,
      documentWithTimers(timer),
    );
    await waitForLoad();

    const root = document.getElementById("item-timer-1");
    expect(root).not.toBeNull();
    const scope = within(root as HTMLElement);
    expect(scope.getByText("02:00")).toBeInTheDocument();

    const minus = scope.getByRole("button", { name: "-1m" });
    const plus = scope.getByRole("button", { name: "+1m" });
    expect(minus).toBeEnabled();
    expect(plus).toBeEnabled();

    fireEvent.click(minus);
    expect(scope.getByText("01:00")).toBeInTheDocument();
    fireEvent.click(plus);
    expect(scope.getByText("02:00")).toBeInTheDocument();

    fireEvent.click(scope.getByRole("button", { name: "Start" }));
    expect(activeSession(readDocument()).timers[0].status).toBe("running");
    expect(scope.getByRole("button", { name: "Pause" })).toBeInTheDocument();
    expect(scope.getByRole("button", { name: "-1m" })).toBeEnabled();
    expect(scope.getByRole("button", { name: "+1m" })).toBeEnabled();

    act(() => {
      vi.advanceTimersByTime(5_000);
    });
    expect(scope.getByText("01:55")).toBeInTheDocument();

    fireEvent.click(scope.getByRole("button", { name: "-1m" }));
    expect(activeSession(readDocument()).timers[0].status).toBe("running");
    expect(scope.getByText("00:55")).toBeInTheDocument();
    fireEvent.click(scope.getByRole("button", { name: "+1m" }));
    expect(scope.getByText("01:55")).toBeInTheDocument();

    fireEvent.click(scope.getByRole("button", { name: "Pause" }));
    expect(activeSession(readDocument()).timers[0]).toMatchObject({
      status: "paused",
      remainingMs: 115_000,
    });
    expect(scope.getByRole("button", { name: "Start" })).toBeInTheDocument();
    expect(scope.getByRole("button", { name: "-1m" })).toBeEnabled();

    fireEvent.click(scope.getByRole("button", { name: "-1m" }));
    expect(scope.getByText("00:55")).toBeInTheDocument();

    fireEvent.click(scope.getByRole("button", { name: "Reset" }));
    expect(activeSession(readDocument()).timers[0]).toMatchObject({
      status: "idle",
      remainingMs: 120_000,
    });
    expect(scope.getByText("02:00")).toBeInTheDocument();

    fireEvent.click(scope.getByRole("button", { name: "Remove" }));
    expect(activeSession(readDocument()).timers).toHaveLength(0);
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
    expect(activeSession(readDocument()).timers).toHaveLength(0);

    fireEvent.change(scope.getByLabelText("Timer name"), { target: { value: "Zero" } });
    fireEvent.change(scope.getByLabelText("Minutes"), { target: { value: "0" } });
    fireEvent.change(scope.getByLabelText("Seconds"), { target: { value: "0" } });
    fireEvent.click(scope.getByRole("button", { name: "Save" }));
    expect(scope.getByRole("alert")).toHaveTextContent(/duration/i);
    expect(activeSession(readDocument()).timers).toHaveLength(0);

    fireEvent.change(scope.getByLabelText("Seconds"), { target: { value: "45" } });
    fireEvent.click(scope.getByRole("button", { name: "Save" }));
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
    expect(activeSession(readDocument()).timers).toHaveLength(1);
    expect(activeSession(readDocument()).timers[0]).toMatchObject({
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
    expect(activeSession(readDocument()).timers[0].durationMs).toBe(30_000);

    fireEvent.change(scope.getByLabelText("Timer name"), {
      target: { value: "Running Updated" },
    });
    fireEvent.change(scope.getByLabelText("Seconds"), { target: { value: "45" } });
    fireEvent.click(scope.getByLabelText("Muted"));
    fireEvent.click(scope.getByRole("button", { name: "Save" }));

    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
    const updated = activeSession(readDocument()).timers[0];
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

    expect(activeSession(readDocument()).timers[0].status).toBe("finished");
    expect(scope.getByText("Done")).toBeInTheDocument();
    expect(scope.getByText("00:00")).toBeInTheDocument();
    expect(scope.getByRole("button", { name: "-1m" })).toBeDisabled();
    expect(scope.getByRole("button", { name: "+1m" })).toBeDisabled();

    fireEvent.click(scope.getByRole("button", { name: "Remove" }));
    expect(activeSession(readDocument()).timers).toHaveLength(0);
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
    expect(activeSession(readDocument()).timers[0].muted).toBe(true);
    expect(scope.getByRole("button", { name: "Unmute" })).toBeInTheDocument();
    expect(scope.getByText("Muted")).toBeInTheDocument();

    fireEvent.click(scope.getByRole("button", { name: "Unmute" }));
    expect(activeSession(readDocument()).timers[0].muted).toBe(false);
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

  it("switching to a workspace with an elapsed running timer finishes it without a chime", async () => {
    const { oscillators } = installFakeAudioContext();
    const start = Date.now();
    const document = createEmptyDocument();
    document.activeWorkspaceId = document.workspaces[0].id;
    const other = createWorkspace({
      id: "ws-2",
      name: "Other",
      session: createEmptySession(),
    });
    other.session.timers = [
      createTimer({
        id: "elapsed-1",
        name: "Elapsed",
        durationMs: 1_000,
        remainingMs: 1_000,
        status: "running",
        endsAt: start - 1_000,
      }),
    ];
    document.workspaces.push(other);
    const { readDocument } = renderWithDashboard(
      <>
        <TimerStrip />
        <SwitchWorkspaceProbe target="ws-2" />
      </>,
      document,
    );
    await waitForLoad();

    fireEvent.click(screen.getByRole("button", { name: "switch workspace" }));
    act(() => {
      vi.advanceTimersByTime(1_000);
    });

    expect(oscillators).toHaveLength(0);
    expect(screen.getByText("Done")).toBeInTheDocument();
    expect(activeSession(readDocument()).timers[0].status).toBe("finished");
  });

  it("clears suppressed timer ids when switching away before the next tick", async () => {
    const { oscillators } = installFakeAudioContext();
    const start = Date.now();
    const document = createEmptyDocument();
    const firstId = document.activeWorkspaceId;
    activeSession(document).timers = [
      createTimer({
        id: "shared",
        name: "Shared",
        durationMs: 1_000,
        remainingMs: 1_000,
        status: "running",
        endsAt: start + 1_000,
      }),
    ];
    const other = createWorkspace({
      id: "ws-2",
      name: "Other",
      session: createEmptySession(),
    });
    other.session.timers = [
      createTimer({
        id: "shared",
        name: "Shared",
        durationMs: 1_000,
        remainingMs: 1_000,
        status: "running",
        endsAt: start - 1_000,
      }),
    ];
    document.workspaces.push(other);
    renderWithDashboard(
      <>
        <TimerStrip />
        <SwitchWorkspaceProbe target="ws-2" />
        <SwitchWorkspaceProbe target={firstId} />
      </>,
      document,
    );
    await waitForLoad();

    const switches = screen.getAllByRole("button", { name: "switch workspace" });
    fireEvent.click(switches[0]);
    fireEvent.click(switches[1]);
    act(() => {
      vi.advanceTimersByTime(1_000);
    });

    expect(oscillators).toHaveLength(1);
  });

  it("chimes after a suppressed elapsed timer is reset and finishes later", async () => {
    const { oscillators } = installFakeAudioContext();
    const start = Date.now();
    const document = createEmptyDocument();
    const other = createWorkspace({
      id: "ws-2",
      name: "Other",
      session: createEmptySession(),
    });
    other.session.timers = [
      createTimer({
        id: "elapsed-1",
        name: "Elapsed",
        durationMs: 1_000,
        remainingMs: 1_000,
        status: "running",
        endsAt: start - 1_000,
      }),
    ];
    document.workspaces.push(other);
    renderWithDashboard(
      <>
        <TimerStrip />
        <SwitchWorkspaceProbe target="ws-2" />
      </>,
      document,
    );
    await waitForLoad();

    fireEvent.click(screen.getByRole("button", { name: "switch workspace" }));
    fireEvent.click(screen.getByRole("button", { name: "Reset" }));
    act(() => {
      vi.advanceTimersByTime(1_000);
    });
    expect(oscillators).toHaveLength(0);

    fireEvent.click(screen.getByRole("button", { name: "Start" }));
    act(() => {
      vi.advanceTimersByTime(1_000);
    });
    expect(oscillators).toHaveLength(1);
  });

  it("does not chime for copied timers with the same id across workspaces", async () => {
    const { oscillators } = installFakeAudioContext();
    const start = Date.now();
    const document = createEmptyDocument();
    document.activeWorkspaceId = document.workspaces[0].id;
    activeSession(document).timers = [
      createTimer({
        id: "shared",
        name: "Shared",
        durationMs: 60_000,
        remainingMs: 60_000,
        status: "running",
        endsAt: start + 60_000,
      }),
    ];
    const other = createWorkspace({
      id: "ws-2",
      name: "Other",
      session: createEmptySession(),
    });
    other.session.timers = [
      createTimer({
        id: "shared",
        name: "Shared",
        durationMs: 1_000,
        remainingMs: 0,
        status: "finished",
      }),
    ];
    document.workspaces.push(other);
    renderWithDashboard(
      <>
        <TimerStrip />
        <SwitchWorkspaceProbe target="ws-2" />
      </>,
      document,
    );
    await waitForLoad();

    fireEvent.click(screen.getByRole("button", { name: "switch workspace" }));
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
