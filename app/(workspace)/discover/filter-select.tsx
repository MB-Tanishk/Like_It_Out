"use client";

import { useEffect, useId, useRef, useState } from "react";

export type FilterOption = {
  value: string;
  label: string;
  icon?: React.ReactNode;
};

type FilterSelectProps = {
  name: string;
  label: string;
  options: FilterOption[];
  defaultValue?: string;
  disabled?: boolean;
};

export function FilterSelect({
  name,
  label,
  options,
  defaultValue = "",
  disabled = false,
}: FilterSelectProps) {
  const [open, setOpen] = useState(false);
  const [value, setValue] = useState(defaultValue);
  const [activeIndex, setActiveIndex] = useState(() =>
    Math.max(0, options.findIndex((o) => o.value === defaultValue)),
  );
  const containerRef = useRef<HTMLDivElement>(null);
  const buttonRef = useRef<HTMLButtonElement>(null);
  const listboxId = useId();
  const labelId = useId();

  useEffect(() => {
    setValue(defaultValue);
  }, [defaultValue]);

  useEffect(() => {
    if (!open) return;

    function handlePointerDown(event: MouseEvent) {
      if (containerRef.current && !containerRef.current.contains(event.target as Node)) {
        setOpen(false);
      }
    }

    function handleKeyDown(event: KeyboardEvent) {
      if (event.key === "Escape") {
        setOpen(false);
        buttonRef.current?.focus();
      }
    }

    document.addEventListener("mousedown", handlePointerDown);
    document.addEventListener("keydown", handleKeyDown);
    return () => {
      document.removeEventListener("mousedown", handlePointerDown);
      document.removeEventListener("keydown", handleKeyDown);
    };
  }, [open]);

  const selectedOption = options.find((opt) => opt.value === value) ?? options[0];

  function selectOption(optionValue: string) {
    setValue(optionValue);
    setOpen(false);
    buttonRef.current?.focus();
  }

  function handleTriggerKeyDown(event: React.KeyboardEvent<HTMLButtonElement>) {
    if (disabled) return;
    if (event.key === "ArrowDown") {
      event.preventDefault();
      if (!open) {
        setActiveIndex(Math.max(0, options.findIndex((o) => o.value === value)));
        setOpen(true);
      } else {
        setActiveIndex((prev) => (prev + 1) % options.length);
      }
    } else if (event.key === "ArrowUp") {
      event.preventDefault();
      if (!open) {
        setActiveIndex(Math.max(0, options.findIndex((o) => o.value === value)));
        setOpen(true);
      } else {
        setActiveIndex((prev) => (prev - 1 + options.length) % options.length);
      }
    } else if ((event.key === "Enter" || event.key === " ") && open) {
      event.preventDefault();
      const chosen = options[activeIndex];
      if (chosen) selectOption(chosen.value);
    }
  }

  return (
    <div ref={containerRef} className="relative min-w-[160px] flex-1">
      <input type="hidden" name={name} value={value} />
      <span id={labelId} className="mb-1.5 block text-xs font-semibold text-muted">
        {label}
      </span>

      <button
        ref={buttonRef}
        type="button"
        disabled={disabled}
        aria-haspopup="listbox"
        aria-expanded={open}
        aria-labelledby={labelId}
        aria-controls={open ? listboxId : undefined}
        onClick={() => {
          if (disabled) return;
          setActiveIndex(Math.max(0, options.findIndex((o) => o.value === value)));
          setOpen((prev) => !prev);
        }}
        onKeyDown={handleTriggerKeyDown}
        className={`flex h-[42px] w-full cursor-pointer items-center justify-between gap-2 rounded-xl border bg-paper px-3.5 text-left text-sm font-semibold text-ink transition-all ${
          open
            ? "border-accent ring-3 ring-lavender/70"
            : "border-line hover:border-field-line hover:bg-page/60"
        } focus-visible:border-accent focus-visible:outline-none focus-visible:ring-3 focus-visible:ring-lavender/70 disabled:cursor-not-allowed disabled:bg-page/70 disabled:text-muted disabled:opacity-70`}
      >
        <span className="flex min-w-0 items-center gap-2 truncate">
          {selectedOption?.icon && <span className="inline-flex shrink-0">{selectedOption.icon}</span>}
          <span className="truncate">{selectedOption?.label ?? ""}</span>
        </span>
        <svg
          aria-hidden="true"
          viewBox="0 0 20 20"
          fill="none"
          className={`size-4 shrink-0 text-muted transition-transform duration-150 ${
            open ? "rotate-180 text-accent" : ""
          }`}
        >
          <path
            d="M5.5 7.75L10 12.25L14.5 7.75"
            stroke="currentColor"
            strokeWidth="1.9"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        </svg>
      </button>

      {open && (
        <ul
          id={listboxId}
          role="listbox"
          aria-labelledby={labelId}
          className="absolute top-[calc(100%+6px)] left-0 z-30 m-0 max-h-64 w-full min-w-[180px] list-none overflow-y-auto rounded-2xl border border-line bg-paper p-1.5 shadow-[0_12px_32px_rgba(23,34,53,0.12)] [scrollbar-width:none] [-ms-overflow-style:none] [&::-webkit-scrollbar]:hidden"
        >
          {options.map((option, index) => {
            const isSelected = option.value === value;
            const isActive = index === activeIndex;
            return (
              <li
                key={option.value || "__all__"}
                role="option"
                aria-selected={isSelected}
                onMouseEnter={() => setActiveIndex(index)}
                onClick={() => selectOption(option.value)}
                className={`flex cursor-pointer items-center justify-between gap-2 rounded-xl px-3 py-2 text-sm transition-colors ${
                  isSelected
                    ? "bg-lavender/60 font-bold text-accent"
                    : isActive
                      ? "bg-page font-medium text-ink"
                      : "font-medium text-ink hover:bg-page"
                }`}
              >
                <span className="flex min-w-0 items-center gap-2 truncate">
                  {option.icon && <span className="inline-flex shrink-0">{option.icon}</span>}
                  <span className="truncate">{option.label}</span>
                </span>
                {isSelected && (
                  <svg
                    aria-hidden="true"
                    viewBox="0 0 20 20"
                    fill="none"
                    className="size-4 shrink-0 text-accent"
                  >
                    <path
                      d="M4.5 10.5L8.25 14.25L15.5 6.5"
                      stroke="currentColor"
                      strokeWidth="2.2"
                      strokeLinecap="round"
                      strokeLinejoin="round"
                    />
                  </svg>
                )}
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}
