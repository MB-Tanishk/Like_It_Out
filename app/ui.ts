const btnBase =
  "inline-flex min-h-[38px] w-fit max-w-full cursor-pointer items-center justify-center gap-1.5 rounded-lg border px-3.5 py-2 text-center text-[0.84rem] leading-none font-semibold no-underline transition-colors duration-150 motion-reduce:transition-none active:translate-y-px disabled:cursor-not-allowed disabled:opacity-50";

export const ui = {
  container: "w-full px-4 sm:px-6 lg:px-8",
  btnPrimary: `${btnBase} border-ink bg-ink text-paper hover:not-disabled:bg-accent hover:not-disabled:border-accent`,
  btnSecondary: `${btnBase} border-line bg-paper text-ink shadow-xs hover:not-disabled:bg-sky hover:not-disabled:border-field-line`,
  btnQuiet: `${btnBase} border-transparent bg-transparent px-2.5 text-muted hover:not-disabled:bg-sky hover:not-disabled:text-ink`,
  btnDanger: `${btnBase} border-error/25 bg-error-wash text-error hover:not-disabled:bg-error hover:not-disabled:text-paper`,
  textLink:
    "inline-flex min-h-[36px] items-center gap-1.5 text-[0.84rem] font-semibold text-accent underline-offset-4 hover:underline",
  subtleLink:
    "inline-flex min-h-[34px] items-center gap-1.5 rounded-lg px-2 text-[0.8rem] font-medium text-muted no-underline transition-colors hover:bg-error-wash hover:text-error",
  card: "rounded-xl border border-line bg-paper p-5 shadow-xs",
  listCard:
    "rounded-xl border border-line bg-paper px-5 py-4 shadow-xs transition-colors motion-reduce:transition-none hover:border-field-line",
  fieldLabel: "grid min-w-0 gap-1.5 text-[0.82rem] font-semibold text-ink",
  input:
    "min-h-[40px] w-full rounded-lg border border-field-line bg-paper px-3 py-2 text-[0.88rem] font-medium text-ink caret-accent placeholder:text-muted/70 focus:border-accent",
  pill: "inline-flex items-center gap-1 rounded-full bg-mist px-2.5 py-0.5 text-[0.72rem] font-semibold text-ink/80",
  pageHeading: "mb-6 flex flex-wrap items-center justify-between gap-x-6 gap-y-3 border-b border-line pb-5",
  pageTitle: "m-0 text-[1.65rem] font-bold tracking-[-0.025em] text-ink",
  pageSubtitle: "mt-1 mb-0 text-[0.88rem] font-medium text-muted",
  sectionTitle: "m-0 text-[1.05rem] font-bold tracking-[-0.015em] text-ink",
  navBack: "my-4 flex flex-wrap gap-x-4 gap-y-2",
} as const;
