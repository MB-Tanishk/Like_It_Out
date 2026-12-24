const btnBase =
  "inline-flex min-h-[42px] w-fit max-w-full cursor-pointer items-center justify-center gap-1.5 rounded-full border border-carbon px-4 py-2 text-center text-[0.84rem] leading-none font-bold tracking-[0.03em] no-underline transition-colors duration-150 motion-reduce:transition-none active:translate-y-px disabled:cursor-not-allowed disabled:opacity-55";

export const ui = {
  container: "w-full px-4 sm:px-6 lg:px-10",
  btnPrimary: `${btnBase} bg-carbon text-paper hover:not-disabled:bg-violet hover:not-disabled:border-carbon`,
  btnSecondary: `${btnBase} bg-paper text-carbon hover:not-disabled:bg-sky`,
  btnQuiet: `${btnBase} border-transparent bg-transparent px-3 text-carbon hover:not-disabled:border-carbon hover:not-disabled:bg-paper`,
  btnDanger: `${btnBase} bg-error-wash text-error border-error hover:not-disabled:bg-ember hover:not-disabled:text-paper hover:not-disabled:border-carbon`,
  textLink:
    "inline-flex min-h-[40px] items-center gap-1.5 text-[0.86rem] font-bold tracking-[0.02em] text-carbon underline decoration-2 underline-offset-4 hover:text-violet",
  subtleLink:
    "inline-flex min-h-[36px] items-center gap-1.5 rounded-full border border-transparent px-2.5 text-[0.82rem] font-bold text-muted no-underline transition-colors hover:border-carbon hover:bg-error-wash hover:text-error",
  card: "rounded-[24px] border border-carbon bg-paper p-5 sm:p-6",
  listCard:
    "rounded-[20px] border border-carbon bg-paper px-5 py-4 transition-colors motion-reduce:transition-none hover:bg-sky/35",
  fieldLabel: "grid min-w-0 gap-1.5 text-[0.82rem] font-extrabold tracking-[0.02em] uppercase text-carbon",
  input:
    "min-h-[44px] w-full rounded-[14px] border border-carbon bg-paper px-3.5 py-2 text-[0.94rem] font-medium text-carbon caret-violet placeholder:text-muted/70 focus:border-violet focus:bg-paper",
  pill: "inline-flex items-center gap-1 rounded-full border border-carbon bg-sky px-3 py-1 text-[0.75rem] font-bold tracking-[0.03em] text-carbon uppercase",
  pageHeading: "mb-6 flex flex-wrap items-end justify-between gap-x-6 gap-y-4 border-b border-carbon pb-5",
  pageTitle: "m-0 font-display text-[clamp(2.4rem,4.5vw,3.4rem)] font-bold uppercase leading-[0.88] tracking-[-0.01em] text-carbon",
  pageSubtitle: "mt-2 mb-0 text-[0.95rem] font-medium text-muted",
  sectionTitle: "m-0 font-display text-[1.6rem] font-bold uppercase leading-[0.95] tracking-[0.01em] text-carbon",
  navBack: "my-4 flex flex-wrap gap-x-5 gap-y-2",
} as const;
