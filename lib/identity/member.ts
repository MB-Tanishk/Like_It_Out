import { createSupabaseClient } from "@/lib/supabase/server";
import { headers } from "next/headers";
import { authUnavailableHeader, sessionFailure } from "./session-errors";

export async function getMember() {
  if ((await headers()).get(authUnavailableHeader) === "1") return { status: "unavailable" } as const;

  const client = await createSupabaseClient();
  if (!client) return { status: "unavailable" } as const;

  const auth = await client.auth.getUser();
  if (auth.error) return { status: sessionFailure(auth.error) };

  const { user } = auth.data;
  if (!user?.email_confirmed_at) return { status: "unauthenticated" } as const;

  const [userRow, roles] = await Promise.all([
    client.from("users").select("state").eq("id", user.id).single(),
    client.from("staff_roles").select("role").eq("user_id", user.id),
  ]);
  if (userRow.error) return { status: "unavailable" } as const;
  if (userRow.data.state !== "active") return { status: "forbidden" } as const;
  if (roles.error) return { status: "unavailable" } as const;

  return {
    status: "active",
    client,
    account: {
      id: user.id,
      email: user.email,
      roles: roles.data.map(({ role }) => role),
      userMetadata: user.user_metadata,
    },
  } as const;
}
