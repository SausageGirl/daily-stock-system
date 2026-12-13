import { createBrowserClient } from "@supabase/ssr";
import { publicSupabaseEnv } from "@/lib/env";

export function createClient() {
  const env = publicSupabaseEnv();
  if (!env) throw new Error("Missing Supabase environment");
  return createBrowserClient(env.url, env.anonKey);
}
