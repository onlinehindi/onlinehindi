// 11 categories. Direct Hindi RSS (Amar Ujala) + BBC/AajTak + Google News Hindi RSS fallback.
const G = q => `https://news.google.com/rss/search?q=${encodeURIComponent(q + ' when:2d')}&hl=hi&gl=IN&ceid=IN:hi`;
const AU = s => `https://www.amarujala.com/rss/${s}.xml`;

export const CATS = [
  { k: 'Latest', s: 'latest', h: 'ताज़ा खबर', m: 'ताज़ा', e: '🔥', c: '#d90429', u: '', au: '' },
  { k: 'Desh', s: 'desh', h: 'देश', m: 'देश', e: '🇮🇳', c: '#ea580c', au: AU('india-news'), u: G('भारत OR देश OR "केंद्र सरकार" OR संसद OR सुप्रीम कोर्ट') },
  { k: 'Duniya', s: 'duniya', h: 'दुनिया', m: 'दुनिया', e: '🌍', c: '#2563eb', au: AU('world'), u: G('अंतरराष्ट्रीय OR दुनिया OR अमेरिका OR चीन OR रूस OR यूक्रेन') },
  { k: 'Delhi', s: 'delhi-ncr', h: 'दिल्ली-एनसीआर', m: 'दिल्ली-NCR', e: '🏙️', c: '#0891b2', au: AU('delhi-ncr'), u: G('दिल्ली OR नोएडा OR गाज़ियाबाद OR गुरुग्राम OR फरीदाबाद') },
  { k: 'Sarkari', s: 'sarkari-yojana-jobs', h: 'सरकारी योजना & जॉब्स', m: 'जॉब्स', e: '📋', c: '#059669', au: AU('jobs'), u: G('"सरकारी नौकरी" OR "सरकारी भर्ती" OR "एडमिट कार्ड" OR "सरकारी योजना" OR "ऑनलाइन आवेदन" OR वैकेंसी OR पेंशन OR छात्रवृत्ति OR "राशन कार्ड"') },
  { k: 'Tech', s: 'technology', h: 'टेक्नोलॉजी', m: 'टेक्नोलॉजी', e: '💻', c: '#7c3aed', au: AU('technology'), u: G('टेक्नोलॉजी OR स्मार्टफोन OR गैजेट OR AI OR इंटरनेट') },
  { k: 'Auto', s: 'automobile', h: 'ऑटोमोबाइल', m: 'ऑटोमोबाइल', e: '🚗', c: '#4f46e5', au: AU('automobiles'), u: G('ऑटोमोबाइल OR कार OR बाइक OR इलेक्ट्रिक वाहन OR SUV') },
  { k: 'Business', s: 'business', h: 'बिज़नेस', m: 'बिज़नेस', e: '💼', c: '#0d9488', au: AU('business'), u: G('बिज़नेस OR शेयर बाजार OR सेंसेक्स OR अर्थव्यवस्था OR RBI') },
  { k: 'Manoranjan', s: 'manoranjan', h: 'मनोरंजन', m: 'मनोरंजन', e: '🎬', c: '#db2777', au: AU('entertainment'), u: G('बॉलीवुड OR फिल्म OR वेब सीरीज OR मनोरंजन') },
  { k: 'Khel', s: 'khel', h: 'खेल', m: 'खेल', e: '🏏', c: '#16a34a', au: AU('cricket'), u: G('क्रिकेट OR खेल OR IPL OR फुटबॉल OR ओलंपिक') },
  { k: 'Dharm', s: 'dharm-rashifal', h: 'धर्म & राशिफल', m: 'धर्म', e: '🕉️', c: '#b45309', au: AU('spirituality'), u: G('राशिफल OR धर्म OR त्योहार OR पंचांग OR मंदिर OR ज्योतिष') }
];

// old category keys -> new
export const CAT_ALIAS = { TechAuto: 'Tech' };

// ---- IST date helpers (no ICU dependency, same output on server and browser) ----
const WD = ['रविवार', 'सोमवार', 'मंगलवार', 'बुधवार', 'गुरुवार', 'शुक्रवार', 'शनिवार'];
const MO = ['जनवरी', 'फ़रवरी', 'मार्च', 'अप्रैल', 'मई', 'जून', 'जुलाई', 'अगस्त', 'सितंबर', 'अक्टूबर', 'नवंबर', 'दिसंबर'];
const p2 = n => String(n).padStart(2, '0');
const ist = d => new Date(new Date(d).getTime() + 19800000);
const tm = u => { const h = u.getUTCHours(); return `${p2(h % 12 || 12)}:${p2(u.getUTCMinutes())} ${h >= 12 ? 'PM' : 'AM'}`; };
export const fmtIST = d => { const u = ist(d); return `${u.getUTCDate()} ${MO[u.getUTCMonth()]} ${u.getUTCFullYear()}, ${tm(u)} IST`; };
export const fmtFull = d => { const u = ist(d); return `${WD[u.getUTCDay()]}, ${u.getUTCDate()} ${MO[u.getUTCMonth()]} ${u.getUTCFullYear()} | ${tm(u)}`; };
