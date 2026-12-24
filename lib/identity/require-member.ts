import { redirect } from "next/navigation";
import { getMember } from "./member";

export async function requireMember() {
  const member = await getMember();
  if (member.status === "unauthenticated") redirect("/sign-in?status=session-required");
  if (member.status !== "active") redirect("/dashboard");

  return {
    client: member.client,
    memberId: member.account.id,
    roles: member.account.roles,
    userMetadata: member.account.userMetadata,
  };
}
