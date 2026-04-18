// api/trends.js — Vercel Serverless Function
// Wywołuje Anthropic API, cachuje wyniki na 24h w Vercel KV (lub pliku tymczasowym)

const ANTHROPIC_API_URL = "https://api.anthropic.com/v1/messages";

const SYSTEM_PROMPT = `Jesteś ekspertem ds. trendów konsumenckich dla polskich sieci handlowych (Dealz, Carrefour, Auchan, Lidl, Biedronka). 
Odpowiadasz WYŁĄCZNIE czystym JSON array bez żadnego tekstu przed ani po. Zero markdown, zero backticks.
Każdy obiekt ma pola:
- name: string (nazwa trendu po polsku)
- category: "sweets" | "toys" | "cosmetics"
- heat: number 1-100
- origin: string (skąd pochodzi trend)
- description: string (2-3 zdania po polsku)
- products: array of strings (min. 6 konkretnych produktów/marek)
- networks: array (wartości tylko z: Dealz, Carrefour, Auchan, Lidl, Biedronka)
- timing: string
- sourcing: string (konkretne strony/firmy do sourcingu)
- whyItWorks: string (1 zdanie dlaczego kupiec to kupi)
- searchUrl: string (URL do Google z filtrem ostatni miesiąc dla tego trendu)`;

const USER_PROMPT = `Aktualna data: ${new Date().toLocaleDateString("pl-PL")}.

Podaj 9 AKTUALNYCH trendów konsumenckich (3 słodycze, 3 zabawki, 3 kosmetyki) które są VIRALOWE w ciągu ostatnich 30 dni na TikToku, Instagramie lub w branżowych mediach (Candy Industry, The Toy Insider, WWD Beauty).

Skup się na:
SŁODYCZE: nowe launche dużych marek (Mars, Ferrara, Mondelez), viral snacks, exotic candy, freeze-dried, swicy
ZABAWKI: viral TikTok toys (fidget, collectibles, blind box, squishy), nowe kolekcje
KOSMETYKI: viral beauty TikTok, skin longevity, lash trends, lip trends, dewy skin

Dla każdego trendu w polu searchUrl podaj URL:
https://www.google.com/search?q=NAZWA+PRODUKTU+wholesale+2026&tbs=qdr:m

Odpowiedz TYLKO tablicą JSON z 9 obiektami.`;

// Simple in-memory cache (resets on cold start, good enough for serverless)
let cache = { data: null, timestamp: 0 };
const CACHE_DURATION = 24 * 60 * 60 * 1000; // 24 godziny

export default async function handler(req, res) {
  // CORS headers
  res.setHeader("Access-Control-Allow-Origin", "*");
  res.setHeader("Access-Control-Allow-Methods", "GET, POST, OPTIONS");
  res.setHeader("Access-Control-Allow-Headers", "Content-Type");

  if (req.method === "OPTIONS") return res.status(200).end();

  const forceRefresh = req.query.refresh === "1";
  const now = Date.now();

  // Return cached data if fresh
  if (!forceRefresh && cache.data && (now - cache.timestamp) < CACHE_DURATION) {
    return res.status(200).json({
      trends: cache.data,
      cached: true,
      lastUpdated: new Date(cache.timestamp).toISOString(),
      nextUpdate: new Date(cache.timestamp + CACHE_DURATION).toISOString(),
    });
  }

  const apiKey = process.env.ANTHROPIC_API_KEY;
  if (!apiKey) {
    return res.status(500).json({ error: "Brak ANTHROPIC_API_KEY w zmiennych środowiskowych" });
  }

  try {
    const response = await fetch(ANTHROPIC_API_URL, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "x-api-key": apiKey,
        "anthropic-version": "2023-06-01",
      },
      body: JSON.stringify({
        model: "claude-sonnet-4-6",
        max_tokens: 4000,
        system: SYSTEM_PROMPT,
        messages: [{ role: "user", content: USER_PROMPT }],
      }),
    });

    if (!response.ok) {
      const errText = await response.text();
      throw new Error(`Anthropic API error ${response.status}: ${errText.slice(0, 200)}`);
    }

    const data = await response.json();
    if (data.error) throw new Error(data.error.message);

    const rawText = data.content?.[0]?.text ?? "";
    const cleaned = rawText.replace(/```json\n?/gi, "").replace(/```\n?/g, "").trim();

    let trends;
    try {
      trends = JSON.parse(cleaned);
    } catch {
      const match = cleaned.match(/\[[\s\S]*\]/);
      if (!match) throw new Error("Nieprawidłowy format JSON od AI");
      trends = JSON.parse(match[0]);
    }

    if (!Array.isArray(trends) || trends.length === 0) {
      throw new Error("Pusta odpowiedź od AI");
    }

    // Update cache
    cache = { data: trends, timestamp: now };

    return res.status(200).json({
      trends,
      cached: false,
      lastUpdated: new Date(now).toISOString(),
      nextUpdate: new Date(now + CACHE_DURATION).toISOString(),
    });

  } catch (err) {
    // If we have stale cache, return it with error info
    if (cache.data) {
      return res.status(200).json({
        trends: cache.data,
        cached: true,
        stale: true,
        error: err.message,
        lastUpdated: new Date(cache.timestamp).toISOString(),
      });
    }
    return res.status(500).json({ error: err.message });
  }
}
