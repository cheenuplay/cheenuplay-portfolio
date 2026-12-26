import { requirePortfolioAdmin } from "../_lib/supabase.js";

function fallbackPun(now) {
  const hour = now.getHours();
  const day = now.toLocaleDateString("en-US", { weekday: "long", timeZone: "Asia/Kolkata" });
  const month = now.getMonth() + 1;
  const date = now.getDate();

  if (month === 12 && date === 25) return "Yule be sorry if you don't drink water today.";
  if (month === 12 && date === 26) return `Happy ${day} — still unwrapping bugs, zero return policy.`;
  if (month === 12 && date >= 30) return "Leaving bugs in this year, shipping fresh ones next year.";
  if (month === 1 && date === 1) return "New year, same 8gb RAM screaming for mercy.";
  if (hour >= 0 && hour < 5) return `It's ${day} at owl-o'clock. Go sleep before your RAM does.`;
  if (hour < 12) return `Good ${day} morning — espresso yourself before compiling.`;
  if (hour < 17) return `${day} afternoon check: hydrate or dye-drate (just kidding, drink water).`;
  if (hour < 21) return `Evening ${day} vibe: bug-free code is just a myth we tell ourselves.`;
  return `Late ${day} ping: save your work before Windows updates itself.`;
}

export default async function handler(req, res) {
  if (req.method !== "GET" && req.method !== "POST") {
    return res.status(405).json({ error: "Method not allowed" });
  }

  try {
    const auth = await requirePortfolioAdmin(req);
    if (auth.error) {
      return res.status(auth.status).json({ error: auth.error });
    }

    const now = new Date();
    const istDate = now.toLocaleDateString("en-US", {
      weekday: "long",
      month: "long",
      day: "numeric",
      year: "numeric",
      timeZone: "Asia/Kolkata",
    });
    const istTime = now.toLocaleTimeString("en-US", {
      hour: "numeric",
      minute: "2-digit",
      hour12: true,
      timeZone: "Asia/Kolkata",
    });

    const prompt = `Write ONE short, witty, cheesy pun or dad-joke notification message (max 16 words) inspired by the current date and time: ${istTime} on ${istDate}. Lighthearted friend vibe. Output ONLY the joke text, no quotes or hashtags.`;
    const apiUrl = `https://text.pollinations.ai/${encodeURIComponent(prompt)}?seed=${Date.now()}`;

    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 7000);
    let pun = "";
    let source = "pollinations";

    try {
      const resp = await fetch(apiUrl, { signal: controller.signal });
      if (resp.ok) {
        const text = (await resp.text()).trim().replace(/^["']|["']$/g, "");
        if (text && text.length <= 220 && !text.startsWith("<")) {
          pun = text;
        }
      }
    } catch {
      // Fall back gracefully below
    } finally {
      clearTimeout(timer);
    }

    if (!pun) {
      pun = fallbackPun(now);
      source = "fallback";
    }

    const title = `Chaos Check · ${istTime}`;
    return res.status(200).json({ ok: true, title, body: pun, source, istDate, istTime });
  } catch (err) {
    console.error("ai-pun error:", err.message);
    return res.status(500).json({ error: "Failed to generate pun" });
  }
}
