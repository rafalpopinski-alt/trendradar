# 📡 TrendRadar — Instrukcja wdrożenia na Vercel

## Co dostajesz
Aplikacja webowa która:
- Co 24 godziny **automatycznie** pobiera świeże trendy od AI (Claude)
- Działa na Twoim własnym adresie URL (np. trendradar-pl.vercel.app)
- Nie wymaga żadnego serwera ani wiedzy technicznej
- Jest darmowa (Vercel free tier + Anthropic API ~$0.05/dzień)

---

## Krok 1 — Przygotowanie plików (2 minuty)

Pobierz i rozpakuj folder `trendradar/`. Powinny być 4 pliki:
```
trendradar/
├── api/
│   └── trends.js          ← backend (logika AI)
├── public/
│   └── index.html         ← frontend (aplikacja)
├── package.json
└── vercel.json
```

---

## Krok 2 — Konto Vercel (3 minuty)

1. Wejdź na **vercel.com**
2. Kliknij **"Sign Up"** → zaloguj się przez GitHub (lub e-mail)
3. GitHub jest wygodniejszy — jeśli nie masz, utwórz konto na github.com (zajmuje 2 minuty)

---

## Krok 3 — Klucz API Anthropic (2 minuty)

1. Wejdź na **console.anthropic.com**
2. Zaloguj się lub utwórz konto
3. Kliknij **"API Keys"** → **"Create Key"**
4. Skopiuj klucz (zaczyna się od `sk-ant-...`)
5. **Ważne:** zachowaj go bezpiecznie — będzie potrzebny w kroku 5

---

## Krok 4 — Wgranie plików na GitHub (5 minut)

### Opcja A — przez stronę GitHub (łatwiejsza, bez komputera)
1. Wejdź na **github.com** → kliknij **"+"** → **"New repository"**
2. Nazwa: `trendradar-pl` → kliknij **"Create repository"**
3. Kliknij **"uploading an existing file"**
4. Przeciągnij WSZYSTKIE pliki z folderu `trendradar/` (zachowaj strukturę katalogów)
5. Kliknij **"Commit changes"**

### Opcja B — przez terminal (szybsza)
```bash
cd trendradar
git init
git add .
git commit -m "TrendRadar initial"
gh repo create trendradar-pl --public --push
```

---

## Krok 5 — Deploy na Vercel (3 minuty)

1. Wejdź na **vercel.com** → kliknij **"Add New Project"**
2. Wybierz repozytorium `trendradar-pl`
3. Kliknij **"Deploy"** (bez żadnych zmian ustawień)
4. Po deployu (ok. 30 sekund) kliknij **"Settings"** → **"Environment Variables"**
5. Kliknij **"Add"**:
   - **Name:** `ANTHROPIC_API_KEY`
   - **Value:** wklej swój klucz `sk-ant-...`
6. Kliknij **"Save"**
7. Wróć do projektu → kliknij **"Redeploy"**

---

## Krok 6 — Gotowe! ✅

Twoja aplikacja działa pod adresem:
**https://trendradar-pl.vercel.app** (lub podobnym)

### Co się dzieje automatycznie:
- Pierwsze wejście → AI generuje 9 trendów (trwa ~5 sekund)
- Wyniki są cachowane na 24 godziny
- Następnego dnia → automatycznie nowe trendy
- Przycisk **"🔄 Pobierz świeże trendy teraz"** → wymusza natychmiastowe odświeżenie

---

## Koszty

| Usługa | Plan | Koszt |
|--------|------|-------|
| Vercel | Free (Hobby) | **0 zł** |
| Anthropic API | Pay as you go | **~0,20 zł/dzień** (~6 zł/miesiąc) |

Anthropic API: 9 trendów × ~1000 tokenów = ~9000 tokenów/dzień × 30 = ~270k tokenów/miesiąc
Koszt claude-sonnet: $3/1M tokenów = **~$0.80/miesiąc (~3 zł)**

---

## Aktualizacja trendów

Domyślnie: co 24 godziny automatycznie.

Aby zmienić częstotliwość, edytuj w `api/trends.js`:
```javascript
const CACHE_DURATION = 24 * 60 * 60 * 1000; // zmień 24 na np. 12
```

Aby dodać nowe kategorie lub zmienić co AI szuka, edytuj `USER_PROMPT` w `api/trends.js`.

---

## Problemy?

**"Error 500"** → sprawdź czy klucz API jest poprawnie wpisany w Environment Variables

**Trendy się nie odświeżają** → kliknij "🔄 Pobierz świeże trendy teraz" lub dodaj `?refresh=1` do URL

**Aplikacja wolno się ładuje przy pierwszym wejściu** → normalnie, Vercel "wybudza" funkcję (~2-3 sek)

---

## Pomoc

Jeśli coś nie działa — napisz do Claude z opisem błędu (screenshot) i pomożę w 2 minuty.
