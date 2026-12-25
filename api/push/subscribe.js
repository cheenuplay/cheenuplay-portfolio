import {
  getAdminClient,
  isValidUUID,
  normalizeRoute,
  readJsonBody,
  sanitizeName,
} from "../_lib/supabase.js";

export default async function handler(req, res) {
  if (req.method !== "POST") {
    return res.status(405).json({ error: "Method not allowed" });
  }

  const body = readJsonBody(req);
  const visitorId = typeof body.visitorId === "string" ? body.visitorId.trim() : "";
  const route = normalizeRoute(body.route);
  const displayName = sanitizeName(body.displayName) || "Guest";
  const sub = body.subscription;

  if (!isValidUUID(visitorId)) {
    return res.status(400).json({ error: "Invalid visitor UUID" });
  }
  if (!sub?.endpoint || !sub?.keys?.p256dh || !sub?.keys?.auth) {
    return res.status(400).json({ error: "Invalid push subscription payload" });
  }
  if (typeof sub.endpoint !== "string" || !sub.endpoint.startsWith("https://")) {
    return res.status(400).json({ error: "Invalid push endpoint" });
  }

  try {
    const supabase = getAdminClient();
    const now = new Date().toISOString();

    // Ensure visitor row exists (in case user skipped name prompt before opting in)
    const { data: existingVisitor } = await supabase
      .from("portfolio_visitors")
      .select("id")
      .eq("id", visitorId)
      .maybeSingle();

    if (!existingVisitor) {
      await supabase.from("portfolio_visitors").insert({
        id: visitorId,
        display_name: displayName,
        route,
        is_vip: false,
        visit_count: 1,
        created_at: now,
        last_seen_at: now,
      });
    }

    const { error } = await supabase
      .from("portfolio_push_subscriptions")
      .upsert(
        {
          visitor_id: visitorId,
          endpoint: sub.endpoint,
          p256dh: sub.keys.p256dh,
          auth: sub.keys.auth,
          route,
          enabled: true,
          updated_at: now,
        },
        { onConflict: "endpoint" }
      );

    if (error) throw error;
    return res.status(200).json({ ok: true });
  } catch (err) {
    console.error("push subscribe error:", err.message);
    return res.status(500).json({ error: "Failed to save subscription" });
  }
}
