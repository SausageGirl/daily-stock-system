import { createClient } from "@supabase/supabase-js";

// Keep this pattern aligned with src/lib/auth.ts. The address is never shown in the UI.
const USERNAME = /^[a-z0-9][a-z0-9._-]{1,31}$/;
const DOMAIN = "users.dailystock.local";

if (process.argv.length > 2) {
  console.error("This script reads username and password from the environment, not from arguments.");
  process.exit(1);
}

const url = process.env.SUPABASE_URL || process.env.NEXT_PUBLIC_SUPABASE_URL;
const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
const username = process.env.ADMIN_USERNAME?.trim().toLowerCase();
const password = process.env.ADMIN_PASSWORD;

if (!url || !serviceKey) {
  console.error("Set SUPABASE_URL (or NEXT_PUBLIC_SUPABASE_URL) and SUPABASE_SERVICE_ROLE_KEY.");
  process.exit(1);
}

if (!username || !password) {
  console.error("Set ADMIN_USERNAME and ADMIN_PASSWORD in the environment.");
  process.exit(1);
}

if (!USERNAME.test(username)) {
  console.error("Username must be 2–32 characters: letters, numbers, dot, underscore, or hyphen.");
  process.exit(1);
}

if (password.length < 8) {
  console.error("Password must be at least 8 characters.");
  process.exit(1);
}

const admin = createClient(url, serviceKey, {
  auth: { autoRefreshToken: false, persistSession: false },
});

const email = `${username}@${DOMAIN}`;

async function findUserIdByEmail() {
  for (let page = 1; page <= 20; page += 1) {
    const { data, error } = await admin.auth.admin.listUsers({ page, perPage: 200 });
    if (error) throw error;
    const found = data.users.find((user) => user.email?.toLowerCase() === email);
    if (found) return found.id;
    if (data.users.length < 200) return null;
  }
  return null;
}

async function ensureProfile(userId) {
  const { data: profile, error } = await admin
    .from("profiles")
    .select("id")
    .eq("id", userId)
    .maybeSingle();
  if (error) throw error;
  if (!profile) {
    const { error: insertError } = await admin.from("profiles").insert({
      id: userId,
      username,
      role: "admin",
      is_active: true,
    });
    if (insertError) throw insertError;
    return;
  }
  const { error: updateError } = await admin
    .from("profiles")
    .update({ role: "admin", is_active: true })
    .eq("id", userId);
  if (updateError) throw updateError;
}

try {
  const { data: existing, error: lookupError } = await admin
    .from("profiles")
    .select("id")
    .eq("username", username)
    .maybeSingle();
  if (lookupError) throw lookupError;

  if (existing) {
    const { error } = await admin.auth.admin.updateUserById(existing.id, {
      password,
      email_confirm: true,
      ban_duration: "none",
    });
    if (error) throw error;
    await ensureProfile(existing.id);
    console.log(`Updated admin account ${username}.`);
    process.exit(0);
  }

  const { data: created, error: createError } = await admin.auth.admin.createUser({
    email,
    password,
    email_confirm: true,
    user_metadata: { username, role: "admin" },
  });

  if (createError) {
    const userId = await findUserIdByEmail();
    if (!userId) throw createError;
    const { error } = await admin.auth.admin.updateUserById(userId, {
      password,
      email_confirm: true,
      ban_duration: "none",
    });
    if (error) throw error;
    await ensureProfile(userId);
    console.log(`Updated admin account ${username}.`);
    process.exit(0);
  }

  if (!created.user) throw new Error("The account was not created.");
  await ensureProfile(created.user.id);
  console.log(`Created admin account ${username}.`);
} catch (error) {
  const message = error instanceof Error ? error.message : "The admin account could not be created.";
  const safe = message.includes("@") || message.toLowerCase().includes(DOMAIN)
    ? "The admin account could not be created."
    : message;
  console.error(safe);
  process.exit(1);
}
