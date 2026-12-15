import type { ButtonHTMLAttributes } from "react";
import type { LucideIcon } from "lucide-react";

export type IconButtonProps = Omit<
  ButtonHTMLAttributes<HTMLButtonElement>,
  "aria-label" | "title" | "children"
> & {
  label: string;
  icon: LucideIcon;
  tone?: "default" | "danger";
};

export function IconButton({
  label,
  icon: Icon,
  tone = "default",
  className,
  type = "button",
  ...props
}: IconButtonProps) {
  const classes = [
    "icon-button",
    tone === "danger" ? "icon-button--danger" : "",
    className,
  ]
    .filter(Boolean)
    .join(" ");

  return (
    <button
      {...props}
      type={type}
      className={classes}
      aria-label={label}
      title={label}
    >
      <Icon size={16} strokeWidth={2} aria-hidden="true" />
    </button>
  );
}
