import type { ReactNode } from "react";
import { signOut } from "@/app/sign-in/actions";
import { SubmitButton } from "@/app/submit-button";
import { Icon } from "@/app/ui-icon";
import { WorkspaceNav } from "./workspace-nav";

export default function WorkspaceLayout({ children }: { children: ReactNode }) {
  return (
    <div className="grid min-h-[calc(100dvh-61px)] w-full grid-cols-1 md:grid-cols-[232px_minmax(0,1fr)]">
      <aside className="flex flex-col justify-between border-b border-line bg-paper px-3 py-3 md:sticky md:top-[61px] md:h-[calc(100dvh-61px)] md:border-r md:border-b-0 md:px-3 md:py-5">
        <WorkspaceNav />
        <div className="mt-4 hidden border-t border-line pt-3 md:block">
          <form action={signOut}>
            <SubmitButton
              variant="quiet"
              className="w-full justify-start rounded-lg px-3 text-[0.84rem] font-medium text-muted hover:text-ink"
              busy="Signing out…"
            >
              <Icon name="logout" size={16} />
              <span>Sign out</span>
            </SubmitButton>
          </form>
        </div>
      </aside>
      <div className="w-full min-w-0 px-4 py-6 sm:px-6 lg:px-8 lg:py-7">
        {children}
      </div>
    </div>
  );
}
