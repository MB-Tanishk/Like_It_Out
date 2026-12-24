"use client";

import type { ReactNode } from "react";
import { useFormStatus } from "react-dom";
import { ui } from "./ui";

const variants = {
  primary: ui.btnPrimary,
  secondary: ui.btnSecondary,
  quiet: ui.btnQuiet,
  danger: ui.btnDanger,
} as const;

export function SubmitButton({
  children,
  busy = "Saving…",
  name,
  value,
  variant = "primary",
  className = "",
  disabled = false,
}: {
  children: ReactNode;
  busy?: string;
  name?: string;
  value?: string;
  variant?: keyof typeof variants;
  className?: string;
  disabled?: boolean;
}) {
  const { pending } = useFormStatus();
  return (
    <button
      className={className ? `${variants[variant]} ${className}` : variants[variant]}
      type="submit"
      disabled={pending || disabled}
      name={name}
      value={value}
    >
      {pending ? busy : children}
    </button>
  );
}
