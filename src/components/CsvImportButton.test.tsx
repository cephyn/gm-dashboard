import { render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { CsvImportButton } from "./CsvImportButton";

describe("CsvImportButton", () => {
  it("renders the import action as an icon button with a tooltip", () => {
    render(
      <CsvImportButton
        inputLabel="Import tables CSV file"
        onFiles={vi.fn()}
      />,
    );

    const button = screen.getByRole("button", { name: "Import CSV" });
    expect(button).toHaveAttribute("title", "Import CSV");
    expect(button).toHaveTextContent("");
    expect(button.querySelector("svg")).toHaveAttribute("aria-hidden", "true");
    expect(screen.getByLabelText("Import tables CSV file")).toHaveAttribute(
      "type",
      "file",
    );
  });
});
