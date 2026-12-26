import webpush from "web-push";
import { isValidUUID, readJsonBody, requirePortfolioAdmin } from "../_lib/supabase.js";

function safeEndpointHost(endpoint) {
  try {
    return new URL(endpoint).host;
  } catch {
    return "unknown";
  }
}

function safeClickUrl(raw) {
  if (typeof raw !== "string") return "/";
  const u = raw.trim().slice(0, 500);
  if (!u) return "/";
  if (u.startsWith("/") && !u.startsWith("//")) return u;
  try {
    const parsed = new URL(u);
    if (parsed.protocol === "https:") return parsed.toString();
  } catch {}
  return "/";
}

function safeImageUrl(raw) {
  if (typeof raw !== "string") return "";
  const u = raw.trim().slice(0, 500);
  if (!u) return "";
  if (u.startsWith("/") && !u.startsWith("//")) return u;
  try {
    const parsed = new URL(u);
    if (parsed.protocol === "https:") return parsed.toString();
  } catch {}
  return "";
}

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

    const vapidPublic = (process.env.VAPID_PUBLIC_KEY || "").trim();
    const vapidPrivate = (process.env.VAPID_PRIVATE_KEY || "").trim();
    const vapidSubject = (process.env.VAPID_SUBJECT || "mailto:cheenuplay@outlook.in").trim();
    if (!vapidPublic || !vapidPrivate) {
      return res.status(500).json({ error: "VAPID keys not configured on server" });
    }

    webpush.setVapidDetails(vapidSubject, vapidPublic, vapidPrivate);

    const body = readJsonBody(req);
    const title = typeof body.title === "string" ? body.title.trim().slice(0, 80) : "";
    const message = typeof body.body === "string" ? body.body.trim().slice(0, 240) : "";
    const url = safeClickUrl(body.url);
    const image = safeImageUrl(body.image);
    const targetVisitorId = typeof body.targetVisitorId === "string" ? body.targetVisitorId.trim() : "";
    const targetRoute = body.targetRoute === "/" || body.targetRoute === "/home" ? body.targetRoute : "";

    if (!title || !message) {
      return res.status(400).json({ error: "Title and message are required" });
    }
    if (targetVisitorId && !isValidUUID(targetVisitorId)) {
      return res.status(400).json({ error: "Invalid target visitor UUID" });
    }

    // Never use .single() for broadcasts — filter out non-subscribers / incomplete rows cleanly
    let query = supabase
      .from("portfolio_push_subscriptions")
      .select("id, visitor_id, endpoint, p256dh, auth, route")
      .eq("enabled", true)
      .not("endpoint", "is", null)
      .not("p256dh", "is", null)
      .not("auth", "is", null);

    // Apply target filter ONLY when a target is actually specified
    if (targetVisitorId) {
      query = query.eq("visitor_id", targetVisitorId);
    } else if (targetRoute) {
      query = query.eq("route", targetRoute);
    }

    const { data: subs, error: subsErr } = await query;
    if (subsErr) throw subsErr;

    const validSubs = (subs || []).filter(
      (s) =>
        typeof s.endpoint === "string" &&
        s.endpoint.startsWith("https://") &&
        typeof s.p256dh === "string" &&
        s.p256dh.length > 0 &&
        typeof s.auth === "string" &&
        s.auth.length > 0
    );

    if (validSubs.length === 0) {
      return res.status(404).json({ error: "No active valid push subscribers found for target" });
    }

    const payloadObj = {
      title,
      body: message,
      url,
      icon: "/icon-192.png",
      badge: "/badge-96.png",
      tag: `chaos-${Date.now()}`,
    };
    if (image) payloadObj.image = image;
    const payload = JSON.stringify(payloadObj);

    const pushOptions = {
      TTL: 86400, // 24 hours so sleeping devices receive it
      urgency: "high", // prevents FCM / OS battery throttling from dropping pushes
    };

    // Promise.allSettled guarantees one dead/bad sub never kills the batch
    const results = await Promise.allSettled(
      validSubs.map(async (sub) => {
        const resp = await webpush.sendNotification(
          {
            endpoint: sub.endpoint,
            keys: { p256dh: sub.p256dh, auth: sub.auth },
          },
          payload,
          pushOptions
        );
        return { id: sub.id, host: safeEndpointHost(sub.endpoint), statusCode: resp?.statusCode || 201 };
      })
    );

    let sentCount = 0;
    let failedCount = 0;
    const deadIds = [];
    const details = [];

    results.forEach((result, i) => {
      const sub = validSubs[i];
      if (result.status === "fulfilled") {
        sentCount++;
        details.push({
          host: result.value.host,
          ok: true,
          statusCode: result.value.statusCode,
        });
      } else {
        failedCount++;
        const err = result.reason || {};
        const statusCode = err.statusCode || 0;
        if (statusCode === 404 || statusCode === 410) {
          deadIds.push(sub.id);
        }
        details.push({
          host: safeEndpointHost(sub.endpoint),
          ok: false,
          statusCode,
          error: String(err.body || err.message || "Unknown push error").slice(0, 140),
        });
      }
    });

    // Delete permanently expired (404/410) subscriptions instead of leaving dead rows behind
    if (deadIds.length > 0) {
      await supabase
        .from("portfolio_push_subscriptions")
        .delete()
        .in("id", deadIds);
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

    return res.status(200).json({
      ok: true,
      matchedCount: validSubs.length,
      sentCount,
      failedCount,
      expiredDeleted: deadIds.length,
      details,
    });
  } catch (err) {
    console.error("dev send error:", err.message);
    return res.status(500).json({ error: err.message || "Failed to send notifications" });
  }
}
