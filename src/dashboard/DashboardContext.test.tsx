import { act, fireEvent, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { renderWithDashboard } from "../test/renderWithDashboard";
import {
  activeSession,
  createEmptyDocument,
  createEmptySession,
  createRandomTable,
  createTimer,
} from "./document";
import { useDashboard } from "./DashboardContext";
import { SAVE_DEBOUNCE_MS, type LoadResult } from "./storage";

function Probe() {
  const { document, loaded, loadError, now } = useDashboard();
  return (
    <div>
      <span data-testid="loaded">{String(loaded)}</span>
      <span data-testid="load-error">{loadError ?? "none"}</span>
      <span data-testid="table-count">{document.library.tables.length}</span>
      <span data-testid="now">{now}</span>
    </div>
  );
}

function MutationProbe() {
  const { dispatch } = useDashboard();
  return (
    <div>
      <button
        onClick={() =>
          dispatch({
            type: "ADD_TABLE",
            table: createRandomTable({ id: "table-1", name: "First" }),
          })
        }
      >
        first
      </button>
      <button
        onClick={() =>
          dispatch({
            type: "ADD_TABLE",
            table: createRandomTable({ id: "table-2", name: "Second" }),
          })
        }
      >
        second
      </button>
    </div>
  );
}

async function waitForLoad() {
  await act(async () => {
    await Promise.resolve();
    await Promise.resolve();
    await Promise.resolve();
  });
}

beforeEach(() => {
  vi.useFakeTimers();
});

afterEach(() => {
  vi.useRealTimers();
});

describe("DashboardProvider", () => {
  it("loads a saved document from storage", async () => {
    const saved = createEmptyDocument();
    saved.library.tables.push(createRandomTable({ id: "saved-table", name: "Saved" }));

    const { readDocument } = renderWithDashboard(<Probe />, saved);
    await waitForLoad();

    expect(screen.getByTestId("loaded")).toHaveTextContent("true");
    expect(readDocument()).toEqual(saved);
  });

  it("does not save on hydration and debounces saves after mutations", async () => {
    const saved = createEmptyDocument();
    const { storage, readDocument } = renderWithDashboard(<MutationProbe />, saved);
    await waitForLoad();

    expect(storage.saves).toHaveLength(0);
    act(() => {
      vi.advanceTimersByTime(SAVE_DEBOUNCE_MS * 2);
    });
    expect(storage.saves).toHaveLength(0);

    fireEvent.click(screen.getByRole("button", { name: "first" }));
    fireEvent.click(screen.getByRole("button", { name: "second" }));
    act(() => {
      vi.advanceTimersByTime(SAVE_DEBOUNCE_MS - 1);
    });
    expect(storage.saves).toHaveLength(0);

    act(() => {
      vi.advanceTimersByTime(1);
    });
    expect(storage.saves).toHaveLength(1);
    expect(storage.saves[0].library.tables.map((table) => table.id)).toEqual([
      "table-1",
      "table-2",
    ]);
    expect(readDocument()).toEqual(storage.saves[0]);
  });

  it("renders children and exposes the error message when loading fails", async () => {
    const initial: LoadResult = { status: "error", message: "Backup created" };
    const { readDocument } = renderWithDashboard(<Probe />, initial);
    await waitForLoad();

    expect(screen.getByTestId("loaded")).toHaveTextContent("true");
    expect(screen.getByTestId("load-error-probe")).toHaveTextContent("Backup created");
    expect(screen.getByTestId("load-error")).toHaveTextContent("Backup created");
    const document = readDocument();
    expect(document.schemaVersion).toBe(2);
    expect(document.library).toEqual({ tables: [], creatures: [] });
    expect(document.workspaces).toHaveLength(1);
    expect(document.workspaces[0]).toMatchObject({
      name: "Default",
      session: createEmptySession(),
    });
    expect(document.activeWorkspaceId).toBe(document.workspaces[0].id);
  });

  it("ticks running timers without saving until a timer finishes", async () => {
    vi.setSystemTime(new Date("2026-12-14T12:00:00.000Z"));
    const start = Date.now();
    const saved = createEmptyDocument();
    activeSession(saved).timers.push(
      createTimer({
        id: "timer-1",
        name: "Round",
        durationMs: 1000,
        remainingMs: 1000,
        status: "running",
        endsAt: start + 1000,
      }),
    );

    const { storage, readDocument } = renderWithDashboard(<Probe />, saved);
    await waitForLoad();
    expect(storage.saves).toHaveLength(0);

    act(() => {
      vi.advanceTimersByTime(500);
    });
    expect(activeSession(readDocument()).timers[0].status).toBe("running");
    expect(storage.saves).toHaveLength(0);
    expect(Number(screen.getByTestId("now").textContent)).toBeGreaterThanOrEqual(start + 500);

    act(() => {
      vi.advanceTimersByTime(500);
    });
    expect(activeSession(readDocument()).timers[0].status).toBe("finished");
    expect(storage.saves).toHaveLength(0);

    act(() => {
      vi.advanceTimersByTime(SAVE_DEBOUNCE_MS);
    });
    expect(storage.saves).toHaveLength(1);
    expect(activeSession(storage.saves[0]).timers[0].status).toBe("finished");
  });

  it("surfaces save failures through loadError and keeps the app usable", async () => {
    const { storage, readDocument } = renderWithDashboard(
      <MutationProbe />,
      createEmptyDocument(),
    );
    storage.save = async () => {
      throw new Error("Disk full");
    };
    await waitForLoad();

    fireEvent.click(screen.getByRole("button", { name: "first" }));
    await act(async () => {
      vi.advanceTimersByTime(SAVE_DEBOUNCE_MS);
      await Promise.resolve();
      await Promise.resolve();
    });
    expect(screen.getByTestId("load-error-probe")).toHaveTextContent("Disk full");

    fireEvent.click(screen.getByRole("button", { name: "second" }));
    expect(readDocument().library.tables).toHaveLength(2);
  });

  it("flushes pending saves on pagehide", async () => {
    const { storage } = renderWithDashboard(<MutationProbe />, createEmptyDocument());
    await waitForLoad();

    fireEvent.click(screen.getByRole("button", { name: "first" }));
    expect(storage.saves).toHaveLength(0);

    await act(async () => {
      window.dispatchEvent(new Event("pagehide"));
      await Promise.resolve();
    });
    expect(storage.saves).toHaveLength(1);
    expect(storage.saves[0].library.tables.map((table) => table.id)).toEqual(["table-1"]);
  });
});
