import { fireEvent, render, screen } from "@testing-library/react";
import { Trash2 } from "lucide-react";
import { describe, expect, it, vi } from "vitest";
import { IconButton } from "./IconButton";

describe("IconButton", () => {
  it("renders an accessible icon-only button with a tooltip", () => {
    const onClick = vi.fn();
    render(<IconButton label="Delete Goblin" icon={Trash2} onClick={onClick} />);
    const button = screen.getByRole("button", { name: "Delete Goblin" });

    expect(button).toHaveAttribute("type", "button");
    expect(button).toHaveAttribute("title", "Delete Goblin");
    expect(button).toHaveTextContent("");
    expect(button.querySelector("svg")).toHaveAttribute("aria-hidden", "true");

    fireEvent.click(button);
    expect(onClick).toHaveBeenCalledTimes(1);
  });

  it("supports danger tone and disabled state", () => {
    const onClick = vi.fn();
    render(
      <IconButton
        label="Delete"
        icon={Trash2}
        tone="danger"
        disabled
        onClick={onClick}
      />,
    );
    const button = screen.getByRole("button", { name: "Delete" });

    expect(button).toBeDisabled();
    expect(button).toHaveClass("icon-button", "icon-button--danger");
    fireEvent.click(button);
    expect(onClick).not.toHaveBeenCalled();
  });

  it("uses the explicit type when provided", () => {
    render(<IconButton label="Save" icon={Trash2} type="submit" />);
    expect(screen.getByRole("button", { name: "Save" })).toHaveAttribute(
      "type",
      "submit",
    );
  });
});
