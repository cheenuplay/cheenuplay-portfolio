import { requirePortfolioAdmin } from "../_lib/supabase.js";

export default async function handler(req, res) {
  if (req.method !== "GET") {
    return res.status(405).json({ error: "Method not allowed" });
  }

  try {
    const auth = await requirePortfolioAdmin(req);
    if (auth.error) {
      return res.status(auth.status).json({ error: auth.error });
    }
    const { supabase, user } = auth;

    const [visitorsRes, subsRes, logsRes] = await Promise.all([
      supabase
        .from("portfolio_visitors")
        .select("id, display_name, route, is_vip, tags, hidden, visit_count, created_at, last_seen_at")
        .order("last_seen_at", { ascending: false })
        .limit(200),
      supabase
        .from("portfolio_push_subscriptions")
        .select("visitor_id, route, enabled, updated_at")
        .eq("enabled", true),
      supabase
        .from("portfolio_push_logs")
        .select("id, title, body, url, sent_count, failed_count, target_visitor_id, created_at")
        .order("created_at", { ascending: false })
        .limit(30),
    ]);

    if (visitorsRes.error) throw visitorsRes.error;
    if (subsRes.error) throw subsRes.error;
    if (logsRes.error) throw logsRes.error;

    const activeSubVisitorIds = new Set((subsRes.data || []).map((s) => s.visitor_id));
    const visitors = (visitorsRes.data || []).map((v) => ({
      ...v,
      has_push: activeSubVisitorIds.has(v.id),
    }));

    return res.status(200).json({
      adminEmail: user.email,
      stats: {
        totalVisitors: visitors.length,
        returningVisitors: visitors.filter((v) => (v.visit_count || 1) > 1).length,
        vipVisitors: visitors.filter((v) => v.is_vip).length,
        activeSubscribers: (subsRes.data || []).length,
      },
      visitors,
      logs: logsRes.data || [],
    });
  } catch (err) {
    console.error("dev overview error:", err.message);
    return res.status(500).json({ error: "Failed to load dashboard data" });
  }
}
