import { createClient } from "@supabase/supabase-js";

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

export function isValidUUID(val) {
  return typeof val === "string" && UUID_RE.test(val.trim());
}

export function normalizeRoute(route) {
  return route === "/home" ? "/home" : "/";
}

export function sanitizeName(name) {
  if (typeof name !== "string") return "";
  return name.replace(/\s+/g, " ").trim().slice(0, 24);
}

export function getAdminClient() {
  const url = process.env.SUPABASE_URL;
  const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!url || !serviceKey) {
    throw new Error("Missing SUPABASE_URL or SUPABASE_SERVICE_ROLE_KEY env vars");
  }
  return createClient(url, serviceKey, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
}

export function getPublicEnv() {
  return {
    supabaseUrl: process.env.SUPABASE_URL || "",
    supabaseAnonKey: process.env.SUPABASE_ANON_KEY || "",
    vapidPublicKey: process.env.VAPID_PUBLIC_KEY || "",
  };
}

export async function requirePortfolioAdmin(req) {
  const authHeader = req.headers.authorization || req.headers.Authorization || "";
  const match = authHeader.match(/^Bearer\s+(.+)$/i);
  if (!match) {
    return { error: "Missing bearer token", status: 401 };
  }
  const token = match[1].trim();
  const supabase = getAdminClient();

  const { data: userData, error: userErr } = await supabase.auth.getUser(token);
  if (userErr || !userData?.user) {
    return { error: "Invalid or expired session", status: 401 };
  }

  const user = userData.user;
  const { data: adminRow, error: adminErr } = await supabase
    .from("portfolio_admins")
    .select("user_id")
    .eq("user_id", user.id)
    .maybeSingle();

  if (adminErr) {
    return { error: `Admin lookup failed: ${adminErr.message} (code: ${adminErr.code || "unknown"})`, status: 500 };
  }
  if (!adminRow) {
    return { error: `Access denied: UID ${user.id} (${user.email}) is not in portfolio_admins`, status: 403 };
  }

  return { supabase, user };
}

export function readJsonBody(req) {
  if (req.body && typeof req.body === "object") return req.body;
  if (typeof req.body === "string") {
    try {
      return JSON.parse(req.body);
    } catch {
      return {};
    }
  }
  return {};
}
