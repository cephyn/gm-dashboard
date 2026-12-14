import { render, type RenderResult } from "@testing-library/react";
import type { ReactElement } from "react";
import { DashboardProvider, useDashboard } from "../dashboard/DashboardContext";
import type { LoadResult } from "../dashboard/storage";
import type { AppDocument } from "../dashboard/types";
import { createMemoryStorage, type MemoryStorage } from "./memoryStorage";

function DashboardProbes() {
  const { document, loadError } = useDashboard();
  return (
    <>
      <div data-testid="document-probe" hidden>
        {JSON.stringify(document)}
      </div>
      <div data-testid="load-error-probe" hidden>
        {loadError ?? ""}
      </div>
    </>
  );
}

export type RenderWithDashboardResult = RenderResult & {
  storage: MemoryStorage;
  readDocument: () => AppDocument;
};

export function renderWithDashboard(
  ui: ReactElement,
  initial?: AppDocument | LoadResult,
): RenderWithDashboardResult {
  const storage = createMemoryStorage(initial);
  const result = render(
    <DashboardProvider storage={storage}>
      {ui}
      <DashboardProbes />
    </DashboardProvider>,
  );
  const readDocument = (): AppDocument => {
    const text = result.getByTestId("document-probe").textContent ?? "";
    return JSON.parse(text) as AppDocument;
  };
  return { ...result, storage, readDocument };
}
