import Link from "next/link";
import { redirect } from "next/navigation";
import { getMember } from "@/lib/identity/member";
import { ui } from "./ui";
import { Icon } from "./ui-icon";

export default async function Home() {
  const member = await getMember();
  if (member.status === "active" || member.status === "forbidden") redirect("/dashboard");

  return (
    <section
      className="my-4 grid grid-cols-1 items-center gap-8 rounded-[26px] bg-sky p-6 sm:my-8 sm:p-12 md:grid-cols-[minmax(0,1.05fr)_minmax(0,0.75fr)] md:gap-16 lg:my-12 lg:p-20"
      aria-labelledby="landing-heading"
    >
      <div>
        <h1
          id="landing-heading"
          className="max-w-[15ch] font-display text-[clamp(3.1rem,13.5vw,4.9rem)] leading-[0.92] tracking-[-0.018em] text-balance sm:text-[clamp(4rem,8vw,6rem)]"
        >
          Find your next favourite creator.
        </h1>
        <p className="my-5 max-w-[36ch] text-[1.09rem] text-muted">
          Discover work across niches and languages, then share a public post of your own.
        </p>
        <div className="flex flex-wrap items-center gap-3">
          <Link className={ui.btnPrimary} href="/sign-up">
            Create account <Icon name="arrow" size={18} />
          </Link>
          <Link className={ui.btnSecondary} href="/sign-in">
            Sign in
          </Link>
        </div>
      </div>
      <div className="min-w-0 divide-y divide-line border-y border-field-line">
        <div className="grid grid-cols-[auto_minmax(0,1fr)] items-start gap-x-4 py-4 sm:py-5">
          <span className="row-span-2 grid size-13.5 place-items-center rounded-2xl border border-ink bg-paper">
            <Icon name="discover" size={29} />
          </span>
          <h2 className="m-0 text-[1.22rem]">Discover posts</h2>
          <p className="col-start-2 mt-1 mb-0 text-sm text-muted">Find creators by platform, niche and language.</p>
        </div>
        <div className="grid grid-cols-[auto_minmax(0,1fr)] items-start gap-x-4 py-4 sm:py-5">
          <span className="row-span-2 grid size-13.5 place-items-center rounded-2xl border border-ink bg-mint">
            <Icon name="link" size={26} />
          </span>
          <h2 className="m-0 text-[1.22rem]">Share your work</h2>
          <p className="col-start-2 mt-1 mb-0 text-sm text-muted">List a public Instagram, Facebook or YouTube post.</p>
        </div>
        <div className="grid grid-cols-[auto_minmax(0,1fr)] items-start gap-x-4 py-4 sm:py-5">
          <span className="row-span-2 grid size-13.5 place-items-center rounded-2xl border border-ink bg-lavender">
            <Icon name="wallet" size={27} />
          </span>
          <h2 className="m-0 text-[1.22rem]">Track your coins</h2>
          <p className="col-start-2 mt-1 mb-0 text-sm text-muted">See your welcome grant and wallet history.</p>
        </div>
      </div>
    </section>
  );
}
