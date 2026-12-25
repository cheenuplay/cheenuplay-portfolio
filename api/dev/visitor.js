import { isValidUUID, readJsonBody, requirePortfolioAdmin } from "../_lib/supabase.js";

function normalizeTags(raw) {
  let list = [];
  if (Array.isArray(raw)) {
    list = raw;
  } else if (typeof raw === "string") {
    list = raw.split(",");
  } else {
    return null;
  }
  const seen = new Set();
  const out = [];
  for (const item of list) {
    if (typeof item !== "string") continue;
    const clean = item.replace(/\s+/g, " ").trim().slice(0, 20);
    if (!clean) continue;
    const key = clean.toLowerCase();
    if (seen.has(key)) continue;
    seen.add(key);
    out.push(clean);
    if (out.length >= 8) break;
  }
  return out;
}

export default async function handler(req, res) {
  if (req.method !== "PATCH") {
    return res.status(405).json({ error: "Method not allowed" });
  }

  try {
    const auth = await requirePortfolioAdmin(req);
    if (auth.error) {
      return res.status(auth.status).json({ error: auth.error });
    }
    const { supabase } = auth;

    const body = readJsonBody(req);
    const visitorId = typeof body.visitorId === "string" ? body.visitorId.trim() : "";
    if (!isValidUUID(visitorId)) {
      return res.status(400).json({ error: "Invalid visitor UUID" });
    }

    const patch = {};
    if ("hidden" in body) {
      if (typeof body.hidden !== "boolean") {
        return res.status(400).json({ error: "hidden must be boolean" });
      }
      patch.hidden = body.hidden;
    }
    if ("tags" in body) {
      const normalized = normalizeTags(body.tags);
      if (normalized === null) {
        return res.status(400).json({ error: "tags must be an array or comma-separated string" });
      }
      patch.tags = normalized;
    }

    if (Object.keys(patch).length === 0) {
      return res.status(400).json({ error: "Nothing to update" });
    }

    const { data, error } = await supabase
      .from("portfolio_visitors")
      .update(patch)
      .eq("id", visitorId)
      .select("id, tags, hidden")
      .single();

    if (error) throw error;
    return res.status(200).json({ ok: true, visitor: data });
  } catch (err) {
    console.error("dev visitor patch error:", err.message);
    return res.status(500).json({ error: err.message || "Failed to update visitor" });
  }
}
