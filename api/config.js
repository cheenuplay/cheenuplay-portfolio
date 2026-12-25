import { getPublicEnv } from "./_lib/supabase.js";

export default function handler(req, res) {
  if (req.method !== "GET") {
    return res.status(405).json({ error: "Method not allowed" });
  }
  const env = getPublicEnv();
  return res.status(200).json({
    configured: Boolean(env.supabaseUrl && env.supabaseAnonKey),
    pushConfigured: Boolean(env.vapidPublicKey),
    supabaseUrl: env.supabaseUrl,
    supabaseAnonKey: env.supabaseAnonKey,
    vapidPublicKey: env.vapidPublicKey,
  });
}
