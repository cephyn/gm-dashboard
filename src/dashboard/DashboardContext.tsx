import { getCurrentWindow } from "@tauri-apps/api/window";
import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useReducer,
  useRef,
  useState,
  type Dispatch,
  type ReactNode,
} from "react";
import { activeSession, createEmptyDocument } from "./document";
import { dashboardReducer, type DashboardAction } from "./reducer";
import { SAVE_DEBOUNCE_MS, tauriStorage, type LoadResult, type StorageAdapter } from "./storage";
import type { AppDocument } from "./types";

export type DashboardContextValue = {
  document: AppDocument;
  loaded: boolean;
  loadError: string | null;
  dispatch: Dispatch<DashboardAction>;
  now: number;
};

const DashboardContext = createContext<DashboardContextValue | null>(null);
const TIMER_TICK_MS = 250;

function errorMessage(error: unknown): string {
  return error instanceof Error ? error.message : String(error);
}

export function DashboardProvider({
  storage = tauriStorage,
  children,
}: {
  storage?: StorageAdapter;
  children: ReactNode;
}) {
  const [document, dispatch] = useReducer(dashboardReducer, undefined, createEmptyDocument);
  const [loaded, setLoaded] = useState(false);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [now, setNow] = useState(() => Date.now());

  const skipNextSaveRef = useRef(true);
  const pendingSaveRef = useRef<AppDocument | null>(null);
  const saveTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const performSave = useCallback(
    async (doc: AppDocument) => {
      try {
        await storage.save(doc);
      } catch (error) {
        setLoadError(errorMessage(error));
      }
    },
    [storage],
  );

  useEffect(() => {
    let cancelled = false;
    void (async () => {
      let result: LoadResult;
      try {
        result = await storage.load();
      } catch (error) {
        result = { status: "error", message: errorMessage(error) };
      }
      if (cancelled) return;
      if (result.status === "ok") {
        dispatch({ type: "HYDRATE", document: result.document });
      } else {
        if (result.status === "error") {
          setLoadError(result.message);
        }
        dispatch({ type: "HYDRATE", document: createEmptyDocument() });
      }
      setLoaded(true);
    })();
    return () => {
      cancelled = true;
    };
  }, [storage]);

  useEffect(() => {
    if (!loaded) return;
    if (skipNextSaveRef.current) {
      skipNextSaveRef.current = false;
      return;
    }
    pendingSaveRef.current = document;
    if (saveTimerRef.current !== null) {
      clearTimeout(saveTimerRef.current);
    }
    saveTimerRef.current = setTimeout(() => {
      saveTimerRef.current = null;
      const pending = pendingSaveRef.current;
      pendingSaveRef.current = null;
      if (pending) void performSave(pending);
    }, SAVE_DEBOUNCE_MS);
  }, [document, loaded, performSave]);

  const flushPendingSave = useCallback(async () => {
    if (saveTimerRef.current !== null) {
      clearTimeout(saveTimerRef.current);
      saveTimerRef.current = null;
    }
    const pending = pendingSaveRef.current;
    pendingSaveRef.current = null;
    if (pending) {
      await performSave(pending);
    }
  }, [performSave]);

  useEffect(() => {
    if (!loaded) return;
    const handlePageHide = () => {
      void flushPendingSave();
    };
    window.addEventListener("pagehide", handlePageHide);
    return () => {
      window.removeEventListener("pagehide", handlePageHide);
    };
  }, [loaded, flushPendingSave]);

  useEffect(() => {
    if (!loaded || !("__TAURI_INTERNALS__" in window)) return;
    let cancelled = false;
    let unlisten: (() => void) | undefined;
    const appWindow = getCurrentWindow();
    void appWindow
      .onCloseRequested(async (event) => {
        event.preventDefault();
        try {
          await flushPendingSave();
        } catch (error) {
          setLoadError(errorMessage(error));
        }
        try {
          await appWindow.destroy();
        } catch (error) {
          setLoadError(errorMessage(error));
        }
      })
      .then((stop) => {
        if (cancelled) {
          stop();
        } else {
          unlisten = stop;
        }
      })
      .catch((error: unknown) => {
        setLoadError(errorMessage(error));
      });
    return () => {
      cancelled = true;
      unlisten?.();
    };
  }, [loaded, flushPendingSave]);

  const hasRunningTimer = activeSession(document).timers.some((timer) => timer.status === "running");

  useEffect(() => {
    if (!loaded || !hasRunningTimer) return;
    const tick = () => {
      const current = Date.now();
      setNow(current);
      dispatch({ type: "TICK_TIMERS", now: current });
    };
    tick();
    const interval = setInterval(tick, TIMER_TICK_MS);
    return () => {
      clearInterval(interval);
    };
  }, [loaded, hasRunningTimer]);

  const value = useMemo<DashboardContextValue>(
    () => ({ document, loaded, loadError, dispatch, now }),
    [document, loaded, loadError, now],
  );

  return <DashboardContext.Provider value={value}>{children}</DashboardContext.Provider>;
}

export function useDashboard(): DashboardContextValue {
  const value = useContext(DashboardContext);
  if (value === null) {
    throw new Error("useDashboard must be used within a DashboardProvider");
  }
  return value;
}
