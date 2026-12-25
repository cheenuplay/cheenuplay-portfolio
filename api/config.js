import { getPublicEnv } from "./_lib/supabase.js";

function looksLikeSecretKey(key) {
  if (!key || typeof key !== "string") return false;
  if (key.startsWith("sb_secret_")) return true;
  // Detect legacy JWT service_role keys without logging or returning them
  const parts = key.split(".");
  if (parts.length === 3) {
    try {
      const payload = JSON.parse(Buffer.from(parts[1], "base64url").toString("utf8"));
      if (payload?.role === "service_role") return true;
    } catch {}
  }
  return false;
}

export default function handler(req, res) {
  if (req.method !== "GET") {
    return res.status(405).json({ error: "Method not allowed" });
  }
  const env = getPublicEnv();
  if (looksLikeSecretKey(env.supabaseAnonKey)) {
    return res.status(500).json({
      configured: false,
      error: "Misconfigured: SUPABASE_ANON_KEY is set to a secret/service_role key. Replace it with the publishable/anon key in Vercel and rotate the exposed secret key in Supabase.",
    });
  }
  return res.status(200).json({
    configured: Boolean(env.supabaseUrl && env.supabaseAnonKey),
    pushConfigured: Boolean(env.vapidPublicKey),
    supabaseUrl: env.supabaseUrl,
    supabaseAnonKey: env.supabaseAnonKey,
    vapidPublicKey: env.vapidPublicKey,
  });
}
