import { NextResponse } from "next/server";
import { isValidUsername, normalizeUsername } from "@/lib/auth";
import { createAdminClient } from "@/lib/supabase/admin";
import { createClient } from "@/lib/supabase/server";

export const dynamic = "force-dynamic";

async function requireAdmin() {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) {
    return { response: NextResponse.json({ error: "Sign in required." }, { status: 401 }) };
  }
  const { data: profile } = await supabase
    .from("profiles")
    .select("role, is_active")
    .eq("id", user.id)
    .maybeSingle();
  if (!profile?.is_active || profile.role !== "admin") {
    return {
      response: NextResponse.json({ error: "Only an admin can change accounts." }, { status: 403 }),
    };
  }
  const admin = createAdminClient();
  if (!admin) {
    return {
      response: NextResponse.json(
        { error: "The server is missing SUPABASE_SERVICE_ROLE_KEY, so accounts cannot be changed yet." },
        { status: 503 },
      ),
    };
  }
  return { admin, userId: user.id };
}

function accountError(message: string): string {
  if (/already|registered|exists/i.test(message)) return "That username is already taken.";
  if (message.includes("@") || message.toLowerCase().includes("dailystock.local")) {
    return "The account could not be changed.";
  }
  return "The account could not be changed.";
}

export async function POST(request: Request) {
  const gate = await requireAdmin();
  if ("response" in gate) return gate.response;
  const { admin } = gate;

  const body = (await request.json().catch(() => null)) as {
    username?: unknown;
    password?: unknown;
    role?: unknown;
  } | null;
  const username = normalizeUsername(String(body?.username ?? ""));
  const password = String(body?.password ?? "");
  const role = body?.role === "admin" || body?.role === "staff" ? body.role : null;

  if (!isValidUsername(username)) {
    return NextResponse.json(
      { error: "Use 2–32 characters: letters, numbers, dots, underscores, or hyphens." },
      { status: 400 },
    );
  }
  if (password.length < 8) {
    return NextResponse.json({ error: "Use at least 8 characters for the password." }, { status: 400 });
  }
  if (!role) {
    return NextResponse.json({ error: "Choose Staff or Admin." }, { status: 400 });
  }

  const { data: existing, error: existingError } = await admin
    .from("profiles")
    .select("id")
    .eq("username", username)
    .maybeSingle();
  if (existingError) {
    return NextResponse.json({ error: accountError(existingError.message) }, { status: 400 });
  }
  if (existing) {
    return NextResponse.json({ error: "That username is already taken." }, { status: 409 });
  }

  const { data: created, error: createError } = await admin.auth.admin.createUser({
    email: `${username}@users.dailystock.local`,
    password,
    email_confirm: true,
    user_metadata: { username },
  });
  if (createError || !created.user) {
    return NextResponse.json(
      { error: accountError(createError?.message ?? "create failed") },
      { status: 400 },
    );
  }

  const { error: profileError } = await admin
    .from("profiles")
    .update({ role, is_active: true })
    .eq("id", created.user.id);
  if (profileError) {
    const { error: insertError } = await admin.from("profiles").insert({
      id: created.user.id,
      username,
      role,
      is_active: true,
    });
    if (insertError) {
      return NextResponse.json({ error: "The account could not be created." }, { status: 400 });
    }
  }

  return NextResponse.json({
    id: created.user.id,
    username,
    role,
    isActive: true,
  });
}

export async function PATCH(request: Request) {
  const gate = await requireAdmin();
  if ("response" in gate) return gate.response;
  const { admin } = gate;

  const body = (await request.json().catch(() => null)) as {
    id?: unknown;
    role?: unknown;
    isActive?: unknown;
    password?: unknown;
  } | null;
  const id = String(body?.id ?? "");
  if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(id)) {
    return NextResponse.json({ error: "Choose an account." }, { status: 400 });
  }

  const { data: target, error: targetError } = await admin
    .from("profiles")
    .select("id, username, role, is_active")
    .eq("id", id)
    .maybeSingle();
  if (targetError || !target) {
    return NextResponse.json({ error: "That account was not found." }, { status: 404 });
  }

  let role: "admin" | "staff" = target.role === "admin" ? "admin" : "staff";
  let isActive = Boolean(target.is_active);
  if (body?.role !== undefined) {
    if (body.role !== "admin" && body.role !== "staff") {
      return NextResponse.json({ error: "Choose Staff or Admin." }, { status: 400 });
    }
    role = body.role;
  }
  if (body?.isActive !== undefined) {
    if (typeof body.isActive !== "boolean") {
      return NextResponse.json({ error: "Choose whether the account is active." }, { status: 400 });
    }
    isActive = body.isActive;
  }
  const password = body?.password === undefined || body.password === "" ? undefined : String(body.password);
  if (password !== undefined && password.length < 8) {
    return NextResponse.json({ error: "Use at least 8 characters for the password." }, { status: 400 });
  }

  const demotingAdmin = target.role === "admin" && target.is_active && (role !== "admin" || !isActive);
  if (demotingAdmin) {
    const { count, error: countError } = await admin
      .from("profiles")
      .select("id", { count: "exact", head: true })
      .eq("role", "admin")
      .eq("is_active", true)
      .neq("id", id);
    if (countError) {
      return NextResponse.json({ error: "The account could not be updated." }, { status: 400 });
    }
    if (!count) {
      return NextResponse.json({ error: "Keep at least one active admin." }, { status: 400 });
    }
  }

  const { error: updateError } = await admin
    .from("profiles")
    .update({ role, is_active: isActive })
    .eq("id", id);
  if (updateError) {
    return NextResponse.json({ error: accountError(updateError.message) }, { status: 400 });
  }

  const authPatch: { password?: string; ban_duration?: string } = {};
  if (password) authPatch.password = password;
  if (isActive !== Boolean(target.is_active)) {
    authPatch.ban_duration = isActive ? "none" : "876000h";
  }
  if (Object.keys(authPatch).length > 0) {
    const { error: authError } = await admin.auth.admin.updateUserById(id, authPatch);
    if (authError) {
      await admin
        .from("profiles")
        .update({ role: target.role, is_active: target.is_active })
        .eq("id", id);
      return NextResponse.json({ error: "The account could not be updated." }, { status: 502 });
    }
  }

  return NextResponse.json({
    id,
    username: target.username,
    role,
    isActive,
  });
}
