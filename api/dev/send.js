import webpush from "web-push";
import { isValidUUID, readJsonBody, requirePortfolioAdmin } from "../_lib/supabase.js";

export default async function handler(req, res) {
  if (req.method !== "POST") {
    return res.status(405).json({ error: "Method not allowed" });
  }

  try {
    const auth = await requirePortfolioAdmin(req);
    if (auth.error) {
      return res.status(auth.status).json({ error: auth.error });
    }
    const { supabase, user } = auth;

    const vapidPublic = process.env.VAPID_PUBLIC_KEY;
    const vapidPrivate = process.env.VAPID_PRIVATE_KEY;
    const vapidSubject = process.env.VAPID_SUBJECT || "mailto:cheenuplay@outlook.in";
    if (!vapidPublic || !vapidPrivate) {
      return res.status(500).json({ error: "VAPID keys not configured on server" });
    }

    webpush.setVapidDetails(vapidSubject, vapidPublic, vapidPrivate);

    const body = readJsonBody(req);
    const title = typeof body.title === "string" ? body.title.trim().slice(0, 80) : "";
    const message = typeof body.body === "string" ? body.body.trim().slice(0, 240) : "";
    const url = typeof body.url === "string" && body.url.startsWith("/") ? body.url.slice(0, 120) : "/";
    const targetVisitorId = typeof body.targetVisitorId === "string" ? body.targetVisitorId.trim() : "";
    const targetRoute = body.targetRoute === "/" || body.targetRoute === "/home" ? body.targetRoute : "";

    if (!title || !message) {
      return res.status(400).json({ error: "Title and message are required" });
    }
    if (targetVisitorId && !isValidUUID(targetVisitorId)) {
      return res.status(400).json({ error: "Invalid target visitor UUID" });
    }

    let query = supabase
      .from("portfolio_push_subscriptions")
      .select("id, endpoint, p256dh, auth")
      .eq("enabled", true);

    if (targetVisitorId) {
      query = query.eq("visitor_id", targetVisitorId);
    } else if (targetRoute) {
      query = query.eq("route", targetRoute);
    }

    const { data: subs, error: subsErr } = await query;
    if (subsErr) throw subsErr;

    if (!subs || subs.length === 0) {
      return res.status(404).json({ error: "No active push subscribers found for target" });
    }

    const payload = JSON.stringify({
      title,
      body: message,
      url,
      icon: "/favicon.svg",
      badge: "/favicon.svg",
    });

    let sentCount = 0;
    let failedCount = 0;
    const expiredIds = [];

    await Promise.all(
      subs.map(async (sub) => {
        try {
          await webpush.sendNotification(
            {
              endpoint: sub.endpoint,
              keys: { p256dh: sub.p256dh, auth: sub.auth },
            },
            payload
          );
          sentCount++;
        } catch (err) {
          failedCount++;
          if (err?.statusCode === 404 || err?.statusCode === 410) {
            expiredIds.push(sub.id);
          }
        }
      })
    );

    if (expiredIds.length > 0) {
      await supabase
        .from("portfolio_push_subscriptions")
        .update({ enabled: false, updated_at: new Date().toISOString() })
        .in("id", expiredIds);
    }

    await supabase.from("portfolio_push_logs").insert({
      title,
      body: message,
      url,
      sent_count: sentCount,
      failed_count: failedCount,
      target_visitor_id: targetVisitorId || null,
      sent_by: user.id,
    });

    return res.status(200).json({ ok: true, sentCount, failedCount, expiredCleaned: expiredIds.length });
  } catch (err) {
    console.error("dev send error:", err.message);
    return res.status(500).json({ error: "Failed to send notifications" });
  }
}
