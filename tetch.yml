# OnlineHindi (Astro, free)
Key (free): sirf Gemini (aistudio.google.com/apikey). News = Google News RSS (no key). Images = Pollinations (no key).
1. GitHub repo -> Settings > Secrets > Actions: GEMINI_KEY. Run "fetch-news" once.
2. Cloudflare Pages: build `npm run build`, output `dist`.
3. Replace YOURSITE.pages.dev (astro.config.mjs, public/robots.txt); edit name/email in src/pages/[page].astro.
4. Hide a post: put its id in src/data/hidden.json.
Cron: every 3h.
Rates (gold/silver/USD/etc.) auto-update in the same workflow via scripts/fetch-rates.mjs (no key needed).
Ads: edit src/data/ads.json (enabled:true, client id, slot ids). Ads show only when enabled.
