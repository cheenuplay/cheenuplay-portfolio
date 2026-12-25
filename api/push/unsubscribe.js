import { getAdminClient, isValidUUID, readJsonBody } from "../_lib/supabase.js";

export default async function handler(req, res) {
  if (req.method !== "POST") {
    return res.status(405).json({ error: "Method not allowed" });
  }

  const body = readJsonBody(req);
  const endpoint = typeof body.endpoint === "string" ? body.endpoint.trim() : "";
  const visitorId = typeof body.visitorId === "string" ? body.visitorId.trim() : "";

  if (!endpoint && !isValidUUID(visitorId)) {
    return res.status(400).json({ error: "Endpoint or visitorId required" });
  }

  try {
    const supabase = getAdminClient();
    const now = new Date().toISOString();

    if (endpoint) {
      await supabase
        .from("portfolio_push_subscriptions")
        .update({ enabled: false, updated_at: now })
        .eq("endpoint", endpoint);
    } else {
      await supabase
        .from("portfolio_push_subscriptions")
        .update({ enabled: false, updated_at: now })
        .eq("visitor_id", visitorId);
    }

    return res.status(200).json({ ok: true });
  } catch (err) {
    console.error("push unsubscribe error:", err.message);
    return res.status(500).json({ error: "Failed to unsubscribe" });
  }
}
