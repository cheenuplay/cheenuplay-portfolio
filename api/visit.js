import {
  getAdminClient,
  isValidUUID,
  normalizeRoute,
  readJsonBody,
  sanitizeName,
} from "./_lib/supabase.js";

export default async function handler(req, res) {
  if (req.method !== "POST") {
    return res.status(405).json({ error: "Method not allowed" });
  }

  const body = readJsonBody(req);
  const id = typeof body.id === "string" ? body.id.trim() : "";
  const displayName = sanitizeName(body.displayName);
  const route = normalizeRoute(body.route);
  const isReturning = Boolean(body.isReturning);

  if (!isValidUUID(id)) {
    return res.status(400).json({ error: "Invalid visitor UUID" });
  }
  if (!displayName) {
    return res.status(400).json({ error: "Display name is required" });
  }

  const lower = displayName.toLowerCase();
  const isCarterLike = /carter|\bpcs?\b|carterpc/i.test(displayName);
  const isVip =
    route === "/home"
      ? isCarterLike || lower.includes("bothballs")
      : isCarterLike ||
        lower.includes("cheenuplay") ||
        lower.includes("bothballs");

  try {
    const supabase = getAdminClient();
    const { data: existing, error: findErr } = await supabase
      .from("portfolio_visitors")
      .select("id, visit_count")
      .eq("id", id)
      .maybeSingle();

    if (findErr) throw findErr;

    const now = new Date().toISOString();
    if (!existing) {
      const { error: insErr } = await supabase.from("portfolio_visitors").insert({
        id,
        display_name: displayName,
        route,
        is_vip: isVip,
        visit_count: 1,
        created_at: now,
        last_seen_at: now,
      });
      if (insErr) throw insErr;
    } else {
      const nextCount = isReturning ? (existing.visit_count || 1) + 1 : existing.visit_count || 1;
      const { error: updErr } = await supabase
        .from("portfolio_visitors")
        .update({
          display_name: displayName,
          route,
          is_vip: isVip,
          visit_count: nextCount,
          last_seen_at: now,
        })
        .eq("id", id);
      if (updErr) throw updErr;
    }

    return res.status(200).json({ ok: true, isVip });
  } catch (err) {
    console.error("visit error:", err.message);
    return res.status(500).json({ error: "Failed to record visit" });
  }
}
