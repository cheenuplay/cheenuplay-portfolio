import { requirePortfolioAdmin } from "../_lib/supabase.js";

function fallbackPun(now) {
  const hour = Number(
    now.toLocaleString("en-US", { hour: "numeric", hour12: false, timeZone: "Asia/Kolkata" })
  );
  const day = now.toLocaleDateString("en-US", { weekday: "long", timeZone: "Asia/Kolkata" });
  const month = Number(now.toLocaleString("en-US", { month: "numeric", timeZone: "Asia/Kolkata" }));
  const date = Number(now.toLocaleString("en-US", { day: "numeric", timeZone: "Asia/Kolkata" }));

  const pools = [
    month === 12 && date === 25 ? "Yule be sorry if you don't drink water today." : "",
    month === 12 && date === 26 ? `Happy ${day} — still unwrapping bugs, zero return policy.` : "",
    month === 12 && date >= 30 ? "Leaving bugs in this year, shipping fresh ones next year." : "",
    month === 1 && date === 1 ? "New year, same 8gb RAM screaming for mercy." : "",
    hour < 5 ? `It's ${day} at owl-o'clock. Go sleep before your RAM does.` : "",
    hour >= 5 && hour < 12 ? `Good ${day} morning — espresso yourself before compiling.` : "",
    hour >= 12 && hour < 17 ? `${day} afternoon check: hydrate or dye-drate.` : "",
    hour >= 17 && hour < 21 ? `Evening ${day} vibe: bug-free code is a bedtime story.` : "",
    hour >= 21 ? `Late ${day} ping: save your work before Windows updates itself.` : "",
  ].filter(Boolean);

  return pools[Math.floor(Math.random() * pools.length)] || "Stay hydrated and push to main responsibly.";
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

    const title = `Chaos Check · ${istTime}`;

    // Try free, fast JokeAPI first on the server (Pollinations rate-limits shared datacenter IPs to 1/45s)
    try {
      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), 5000);
      const jResp = await fetch(
        "https://v2.jokeapi.dev/joke/Pun,Programming?blacklistFlags=nsfw,religious,political,racist,sexist,explicit&type=single",
        { signal: controller.signal }
      );
      clearTimeout(timer);
      if (jResp.ok) {
        const jData = await jResp.json();
        const joke = typeof jData?.joke === "string" ? jData.joke.replace(/\s+/g, " ").trim() : "";
        if (joke && joke.length <= 220) {
          return res.status(200).json({ ok: true, title, body: joke, source: "jokeapi", istDate, istTime });
        }
      }
    } catch {}

    // Final guaranteed fallback
    return res.status(200).json({
      ok: true,
      title,
      body: fallbackPun(now),
      source: "fallback",
      istDate,
      istTime,
    });
  } catch (err) {
    console.error("ai-pun error:", err.message);
    return res.status(500).json({ error: "Failed to generate pun" });
  }
}
