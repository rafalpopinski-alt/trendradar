export const maxDuration = 60;

const API_URL = "https://api.anthropic.com/v1/messages";
const FETCH_INTERVAL = 24 * 60 * 60 * 1000;
const KEEP_DAYS = 30;

async function kvGet(key) {
  const url = `${process.env.KV_REST_API_URL}/get/${key}`;
  const r = await fetch(url, { headers: { Authorization: `Bearer ${process.env.KV_REST_API_TOKEN}` } });
  const d = await r.json();
  return d.result ? JSON.parse(d.result) : null;
}

async function kvSet(key, value) {
  const url = `${process.env.KV_REST_API_URL}/set/${key}`;
  await fetch(url, { method: "POST", headers: { Authorization: `Bearer ${process.env.KV_REST_API_TOKEN}`, "Content-Type": "application/json" }, body: JSON.stringify(value) });
}

export default async function handler(req, res) {
  res.setHeader("Access-Control-Allow-Origin", "*");
  res.setHeader("Access-Control-Allow-Methods", "GET, POST, OPTIONS");
  res.setHeader("Access-Control-Allow-Headers", "Content-Type");
  if (req.method === "OPTIONS") return res.status(200).end();

  const forceRefresh = req.query.refresh === "1";
  const now = Date.now();

  const stored = await kvGet("trendradar_data");
  
  if (!forceRefresh && stored && stored.trends?.length > 0 && (now - stored.lastFetch) < FETCH_INTERVAL) {
    return res.status(200).json({ trends: stored.trends, cached: true, totalTrends: stored.trends.length, lastUpdated: new Date(stored.lastFetch).toISOString(), nextUpdate: new Date(stored.lastFetch + FETCH_INTERVAL).toISOString() });
  }

  const apiKey = process.env.ANTHROPIC_API_KEY;
  if (!apiKey) return res.status(500).json({ error: "Brak ANTHROPIC_API_KEY" });

  try {
    const existingTrends = stored?.trends || [];
    const existingNames = existingTrends.map(t => t.name).join(", ");
    const avoidDupes = existingNames ? `NIE powtarzaj: ${existingNames.slice(0, 300)}.` : "";
    const today = new Date().toISOString().split("T")[0];

    const r = await fetch(API_URL, {
      method: "POST",
      headers: { "Content-Type": "application/json", "x-api-key": apiKey, "anthropic-version": "2023-06-01" },
      body: JSON.stringify({
        model: "claude-haiku-4-5-20251001",
        max_tokens: 2500,
        messages: [{ role: "user", content: `Podaj 6 NOWYCH aktualnych trendów (2 sweets, 2 toys, 2 cosmetics) dla polskich sieci Dealz/Carrefour/Auchan/Lidl/Biedronka. ${avoidDupes} Odpowiedz TYLKO JSON array: [{"name":"nazwa PL","category":"sweets|toys|cosmetics","heat":85,"origin":"skąd","description":"2 zdania PL","products":["p1","p2","p3","p4"],"networks":["Dealz","Carrefour"],"timing":"kiedy","sourcing":"gdzie kupić hurtowo","whyItWorks":"dlaczego kupiec kupi","searchUrl":"https://www.google.com/search?q=nazwa+wholesale+2026&tbs=qdr:m","addedDate":"${today}"}]` }]
      }),
    });

    const d = await r.json();
    if (!r.ok || d.error) throw new Error(d.error?.message || r.status);

    const txt = d.content?.[0]?.text || "";
    const clean = txt.replace(/```json\n?/gi, "").replace(/```\n?/g, "").trim();
    let newTrends;
    try { newTrends = JSON.parse(clean); }
    catch { const m = clean.match(/\[[\s\S]*\]/); newTrends = m ? JSON.parse(m[0]) : []; }
    if (!newTrends.length) throw new Error("Pusta odpowiedź");

    newTrends = newTrends.map(t => ({ ...t, addedDate: t.addedDate || today }));

    const cutoff = now - KEEP_DAYS * 86400000;
    const freshOld = existingTrends.filter(t => new Date(t.addedDate || 0).getTime() > cutoff);
    const existSet = new Set(freshOld.map(t => t.name.toLowerCase()));
    const unique = newTrends.filter(t => !existSet.has(t.name.toLowerCase()));
    const allTrends = [...freshOld, ...unique];

    await kvSet("trendradar_data", { trends: allTrends, lastFetch: now });

    return res.status(200).json({ trends: allTrends, cached: false, newTrendsAdded: unique.length, totalTrends: allTrends.length, lastUpdated: new Date(now).toISOString(), nextUpdate: new Date(now + FETCH_INTERVAL).toISOString() });

  } catch (e) {
    if (stored?.trends?.length > 0) return res.status(200).json({ trends: stored.trends, cached: true, stale: true, error: e.message, totalTrends: stored.trends.length });
    return res.status(500).json({ error: e.message });
  }
}
