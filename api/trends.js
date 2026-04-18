export const maxDuration = 60;
const URL = "https://api.anthropic.com/v1/messages";
let cache = { data: null, ts: 0 };

export default async function handler(req, res) {
  res.setHeader("Access-Control-Allow-Origin", "*");
  if (req.method === "OPTIONS") return res.status(200).end();
  const now = Date.now();
  if (cache.data && (now - cache.ts) < 86400000) {
    return res.status(200).json({ trends: cache.data, cached: true, lastUpdated: new Date(cache.ts).toISOString(), nextUpdate: new Date(cache.ts + 86400000).toISOString() });
  }
  const key = process.env.ANTHROPIC_API_KEY;
  if (!key) return res.status(500).json({ error: "Brak klucza API" });
  try {
    const r = await fetch(URL, {
      method: "POST",
      headers: { "Content-Type": "application/json", "x-api-key": key, "anthropic-version": "2023-06-01" },
      body: JSON.stringify({
        model: "claude-haiku-4-5-20251001",
        max_tokens: 1500,
        messages: [{ role: "user", content: `Podaj 6 trendów (2 sweets, 2 toys, 2 cosmetics) dla polskich sieci handlowych 2026. Tylko JSON array: [{"name":"nazwa","category":"sweets|toys|cosmetics","heat":85,"origin":"skąd","description":"opis po polsku","products":["p1","p2","p3"],"networks":["Dealz","Carrefour"],"timing":"kiedy","sourcing":"gdzie kupić","whyItWorks":"dlaczego","searchUrl":"https://www.google.com/search?q=nazwa+wholesale+2026&tbs=qdr:m"}]` }]
      }),
    });
    const d = await r.json();
    if (!r.ok || d.error) throw new Error(d.error?.message || r.status);
    const txt = d.content?.[0]?.text || "";
    const clean = txt.replace(/```json\n?/gi,"").replace(/```\n?/g,"").trim();
    let trends;
    try { trends = JSON.parse(clean); }
    catch { const m = clean.match(/\[[\s\S]*\]/); trends = m ? JSON.parse(m[0]) : []; }
    if (!trends.length) throw new Error("Pusta odpowiedź");
    cache = { data: trends, ts: now };
    return res.status(200).json({ trends, cached: false, lastUpdated: new Date(now).toISOString(), nextUpdate: new Date(now + 86400000).toISOString() });
  } catch(e) {
    if (cache.data) return res.status(200).json({ trends: cache.data, cached: true, stale: true, error: e.message });
    return res.status(500).json({ error: e.message });
  }
}
