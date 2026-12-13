import { redirect } from "next/navigation";
import { SetupMessage } from "@/components/setup-message";
import { Shell } from "@/components/shell";
import { publicSupabaseEnv } from "@/lib/env";
import { createClient } from "@/lib/supabase/server";

export const dynamic = "force-dynamic";

export default async function MainLayout({ children }: { children: React.ReactNode }) {
  if (!publicSupabaseEnv()) {
    return (
      <main className="mx-auto max-w-lg px-4 py-16">
        <SetupMessage />
      </main>
    );
  }

  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) redirect("/login");

  const { data: profile } = await supabase
    .from("profiles")
    .select("id, username, role, is_active")
    .eq("id", user.id)
    .maybeSingle();

  if (!profile?.is_active) redirect("/login?disabled=1");

  return (
    <Shell
      profile={{
        id: profile.id,
        username: profile.username,
        role: profile.role === "admin" ? "admin" : "staff",
      }}
    >
      {children}
    </Shell>
  );
}
