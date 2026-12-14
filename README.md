# OnlineHindi (Astro + GitHub Actions + Vercel, 100% Free)
Poora upgraded project `.github/workflows/fetch.yml` ke andar base64 mein embedded hai. Us file ko GitHub par `.github/workflows/fetch.yml` mein replace karke "Actions -> fetch-news -> Run workflow" chalao.
Secrets: `GEMINI_KEY` (required, Google AI Studio free key). Optional: `PEXELS_KEY` (free Pexels API key for extra HD photos).
Optional Vercel env: `PUBLIC_GA_ID` (`G-XXXXXXX`), `SITE_URL`.
Post chhupana: id ko `src/data/hidden.json` mein daalo. Ads: `src/data/ads.json`.
