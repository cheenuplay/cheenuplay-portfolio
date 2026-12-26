import { requirePortfolioAdmin } from "../_lib/supabase.js";

function pickLocalPun(now) {
  const hour = Number(
    now.toLocaleString("en-US", { hour: "numeric", hour12: false, timeZone: "Asia/Kolkata" })
  );
  const day = now.toLocaleDateString("en-US", { weekday: "long", timeZone: "Asia/Kolkata" });
  const month = Number(now.toLocaleString("en-US", { month: "numeric", timeZone: "Asia/Kolkata" }));
  const date = Number(now.toLocaleString("en-US", { day: "numeric", timeZone: "Asia/Kolkata" }));

  const pools = [];

  if (month === 12 && date === 25) {
    pools.push(
      "Yule be sorry if you don't drink water today.",
      "Santa checked the logs — you pushed straight to main."
    );
  }
  if (month === 12 && date === 26) {
    pools.push(
      `Happy ${day} — still unwrapping bugs, zero return policy.`,
      "Boxing Day energy: putting my broken code back in a box."
    );
  }
  if (month === 12 && date >= 27 && date <= 31) {
    pools.push(
      "Leaving old bugs in this year, shipping fresh ones next year.",
      "New year's resolution: finally fix that one CSS line."
    );
  }
  if (month === 1 && date === 1) {
    pools.push(
      "New year, same 8gb RAM screaming for mercy.",
      "365 new days to say 'I'll refactor it tomorrow'."
    );
  }

  if (hour < 5) {
    pools.push(
      `It's ${day} at owl-o'clock. Go sleep before your RAM does.`,
      "3am debugging hits different (because nothing works).",
      "Even Chrome gave up on your tabs. Sleep."
    );
  } else if (hour < 12) {
    pools.push(
      `Good ${day} morning — espresso yourself before compiling.`,
      `${day} AM check: hydrate first, break prod second.`,
      "Rise and grind — or rise and scroll for 40 minutes."
    );
  } else if (hour < 17) {
    pools.push(
      `${day} afternoon check: hydrate or dye-drate.`,
      "Afternoon productivity is just staring at the screen thoughtfully.",
      "Quick reminder: drink water, fix your posture, close 12 Chrome tabs."
    );
  } else if (hour < 21) {
    pools.push(
      `Evening ${day} vibe: bug-free code is a bedtime story.`,
      "Golden hour? Nah, glowing VS Code hour.",
      "Still building on 8gb RAM and pure vibes."
    );
  } else {
    pools.push(
      `Late ${day} ping: save your work before Windows updates itself.`,
      "Night shift check: drink water, not cold coffee from 4pm.",
      "Just one more commit... (famous last words)."
    );
  }

  if (day === "Monday") pools.push("Monday called — I sent it to voicemail.");
  if (day === "Friday") pools.push("Friday rule: deploy nothing you can't explain.");
  if (day === "Saturday" || day === "Sunday") {
    pools.push(`${day} check: touching grass is optional, water is not.`);
  }

  return pools[Math.floor(Math.random() * pools.length)];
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

    return res.status(200).json({
      ok: true,
      title: `Chaos Check · ${istTime}`,
      body: pickLocalPun(now),
      source: "local",
      istDate,
      istTime,
    });
  } catch (err) {
    console.error("ai-pun error:", err.message);
    return res.status(500).json({ error: "Failed to generate pun" });
  }
}
