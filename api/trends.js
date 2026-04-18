export const maxDuration = 60;
const ANTHROPIC_API_URL = "https://api.anthropic.com/v1/messages";
let cache = { trends: [], lastFetch: 0, startDate: null };
const FETCH_INTERVAL = 24 * 60 * 60 * 1000;
const KEEP_DAYS = 30;

export default async function handler(req, res) {
  res.setHeader("Access-Control-Allow-Origin", "*");
  res.setHeader("Access-Control-Allow-Methods", "GET, POST, OPTIONS");
  res.setHeader("Access-Control-Allow-Headers", "Content-Type");
  if (req.method === "OPTIONS") return res.status(200).end();
  const forceRefresh = req.query.refresh === "1";
  const now = Date.now();
  if (!forceRefresh && cache.trends.length > 0 && (now - cache.lastFetch) < FETCH_INTERVAL) {
    return res.status(200).json({ trends: cache.trends, cached: true, totalTrends: cache.trends.length, lastUpdated: new Date(cache.lastFetch).toISOString(), nextUpdate: new Date(cache.lastFetch + FETCH_INTERVAL).toISOString() });
  }
  const apiKey = process.env.ANTHROPIC_API_KEY;
  if (!apiKey) return res.status(500).json({ error: "Brak ANTHROPIC_API_KEY" });
  try {
    const existingNames = cache.trends.map(t => t.name).join(", ");
    const avoidDupes = existingNames ? `NIE powtarzaj tych trendów: ${existingNames}.` : "";
    const today = new Date().toISOString().split('T')[0];
    const r = await fetch(ANTHROPIC_API_URL, {
      method: "POST",
      headers: { "Content-Type": "application/json", "x-api-key": apiKey, "anthropic-version": "2023-06-01" },
      body: JSON.stringify({
        model: "claude-haiku-4-5-20251001",
        max_tokens: 2500,
        messages: [{ role: "user", content: `Podaj 6 NOWYCH aktualnych trendów (2 sweets, 2 toys, 2 cosmetics) dla polskich sieci Dealz/Carrefour/Auchan/Lidl/Biedronka. ${avoidDupes} Odpowiedz TYLKO JSON array: [{"name":"nazwa PL","category":"sweets|toys|cosmetics","heat":85,"origin":"skąd","description":"2 zdania PL","products":["p1","p2","p3","p4"],"networks":["Dealz"],"timing":"kiedy","sourcing":"gdzie kupić","whyItWorks":"dlaczego","searchUrl":"https://www.google.com/search?q=nazwa+wholesale+2026&tbs=qdr:m","addedDate":"${today}"}]` }]
      }),
    });
    const d = await r.json();
    if (!r.ok || d.error) throw new Error(d.error?.message || r.status);
    const txt = d.content?.[0]?.text || "";
    const clean = txt.replace(/```json\n?/gi,"").replace(/```\n?/g,"").trim();
    let newT;
    try { newT = JSON.parse(clean); } catch { const m = clean.match(/\[[\s\S]*\]/); newT = m ? JSON.parse(m[0]) : []; }
    if (!newT.length) throw new Error("Pusta odpowiedź");
    newT = newT.map(t => ({ ...t, addedDate: t.addedDate || today }));
    const cutoff = now - KEEP_DAYS * 86400000;
    const fresh = cache.trends.filter(t => new Date(t.addedDate||0).getTime() > cutoff);
    const existSet = new Set(fresh.map(t => t.name.toLowerCase()));
    const unique = newT.filter(t => !existSet.has(t.name.toLowerCase()));
    cache = { trends: [...fresh, ...unique], lastFetch: now, startDate: cache.startDate || new Date().toISOString() };
    return res.status(200).json({ trends: cache.trends, cached: false, newTrendsAdded: unique.length, totalTrends: cache.trends.length, lastUpdated: new Date(now).toISOString(), nextUpdate: new Date(now + FETCH_INTERVAL).toISOString() });
  } catch(e) {
    if (cache.trends.length > 0) return res.status(200).json({ trends: cache.trends, cached: true, stale: true, error: e.message, totalTrends: cache.trends.length });
    return res.status(500).json({ error: e.message });
  }
}
