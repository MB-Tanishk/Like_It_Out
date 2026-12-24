import type { ReactNode } from "react";
import { signOut } from "@/app/sign-in/actions";
import { SubmitButton } from "@/app/submit-button";
import { Icon } from "@/app/ui-icon";
import { WorkspaceNav } from "./workspace-nav";

export default function WorkspaceLayout({ children }: { children: ReactNode }) {
  return (
    <div className="grid min-h-[calc(100dvh-69px)] w-full grid-cols-1 md:grid-cols-[248px_minmax(0,1fr)]">
      <aside className="flex flex-col justify-between border-b border-carbon bg-sky px-4 py-4 md:sticky md:top-[69px] md:h-[calc(100dvh-69px)] md:border-r md:border-b-0 md:px-4 md:py-6">
        <WorkspaceNav />
        <div className="mt-4 hidden border-t border-carbon pt-4 md:block">
          <form action={signOut}>
            <SubmitButton
              variant="secondary"
              className="w-full justify-start"
              busy="Signing out…"
            >
              <Icon name="logout" size={17} />
              <span>Sign out</span>
            </SubmitButton>
          </form>
        </div>
      </aside>
      <div className="min-w-0 w-full px-4 py-6 sm:px-6 lg:px-10 lg:py-8">
        {children}
      </div>
    </div>
  );
}
