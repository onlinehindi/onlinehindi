# OnlineHindi Upgrade Summary (100% Free & Additive)

सभी पुराने पेजों (`/`, `/news/*`, `/category/*`, `/stories/*`, `/quiz/`, `/rashifal/`, `/rates/`, `/archive/`, `/saved/`, `sitemap.xml`, `rss.xml`, `search.json`) और डिज़ाइन (`Noto Sans Devanagari`, `lang="hi"`, डार्क हेडर) को बिना तोड़े ये नए मुफ़्त फ़ीचर्स जोड़े गए हैं:

---

## ℹ️ Email सेटअप (`src/pages/contact.astro`)

1. **`src/pages/contact.astro`** में पहले से ही पुरानी वेबसाइट का ईमेल **`contact@onlinehindi.in`** सेट कर दिया गया है:
   ```astro
   const CONTACT_ACTION = 'https://formsubmit.co/contact@onlinehindi.in';
   ```
   पहली बार कोई संदेश भेजने पर FormSubmit.co से `contact@onlinehindi.in` पर एक verification ईमेल आएगा — उस पर एक क्लिक करते ही फ़ॉर्म हमेशा के लिए चालू हो जाएगा (कोई API key या अकाउंट नहीं चाहिए)। चाहें तो भविष्य में इसे बदल सकते हैं।

---

## ✅ क्या-क्या नया जोड़ा गया है

1. **Security Headers & Asset Caching (`vercel.json`)**
   - `Content-Security-Policy`, `X-Content-Type-Options: nosniff`, `X-Frame-Options: SAMEORIGIN`, `Referrer-Policy`, `Permissions-Policy` जोड़े गए।
   - `/_astro/*` और `/cats/*` पर `Cache-Control: public, max-age=31536000, immutable`।
   - `/api/trends.json`, `/api/gold.json`, `/api/weather.json` के लिए Vercel rewrites जोड़े गए।

2. **Contact Form (`/contact/` — `src/pages/contact.astro`)**
   - FormSubmit.co पर आधारित मुफ़्त कॉन्टैक्ट फ़ॉर्म (हिंदी लेबल: नाम, ईमेल, विषय, संदेश)।
   - `_honey` स्पैम हनीपॉट और सबमिट के बाद `?sent=1` इनलाइन सफलता संदेश।
   - `src/pages/[page].astro` से `contact` की एंट्री हटाकर अलग पेज को बिना किसी रूट टकराव के जोड़ा गया।

3. **Article Social Share Buttons (`src/components/Share.astro`, `src/pages/news/[slug].astro`, `src/layouts/Base.astro`)**
   - हर ख़बर के ऊपर और अंत में प्रमुख हरे रंग का **WhatsApp** शेयर बटन (`https://wa.me/?text=...`), साथ में **Facebook**, **X**, **Telegram**, और **कॉपी लिंक** बटन।

4. **Free Live Server-Side APIs (30-min CDN Cache: `Cache-Control: public, s-maxage=1800`)**
   - **`api/trends.js` (`/api/trends.json`)**: Google Trends India RSS (`trends.google.com/trending/rss?geo=IN`) से ट्रेंडिंग विषय — होमपेज (`src/pages/index.astro`) पर **"🔥 Trending in India (भारत में ट्रेंडिंग)"** सेक्शन में दिखते हैं।
   - **`api/gold.js` (`/api/gold.json`)**: सोना 24K, 22K और चांदी के लाइव भाव (`api.metals.live` प्राथमिक + मुफ़्त `api.gold-api.com` व `open.er-api.com` बैकअप के साथ) — साइडबार (`src/components/Rates.astro`) और `/rates/` (`src/pages/rates.astro`) में लाइव अपडेट होते हैं।
   - **`api/weather.js` (`/api/weather.json`)**: Open-Meteo API से दिल्ली (व प्रमुख भारतीय शहरों) का लाइव मौसम; शहर और coordinates अलग फ़ाइल **`src/config/weather.js`** में रखे गए हैं।
   - **Error Fallback**: किसी API के अस्थायी रूप से बंद होने पर साइट कभी नहीं टूटती — स्टैटिक डेटा दिखता रहता है या सेक्शन साफ़ तरीके से छुप जाता है।

5. **Daily Random GK Quiz (`/quiz/daily/` — `src/pages/quiz/daily.astro`)**
   - पुराने `/quiz/` पेज को छुए बिना नया `/quiz/daily/` रूट जोड़ा गया।
   - Wikipedia REST API (`page/random/summary`) से हर बार नया 4-विकल्प वाला GK फ़ैक्ट क्विज़ बनाता है (और ऑफ़लाइन बैकअप प्रश्न भी शामिल हैं)।
   - `/quiz/daily/` को `src/pages/sitemap.xml.js` और `scripts/check-build.mjs` में भी शामिल किया गया।
