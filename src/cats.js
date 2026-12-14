// 11 categories. u = Google News Hindi RSS query (latest = homepage mix of all feeds, no own feed).
const G = q => `https://news.google.com/rss/search?q=${encodeURIComponent(q + ' when:2d')}&hl=hi&gl=IN&ceid=IN:hi`;
export const CATS = [
 {k:'Latest',s:'latest',h:'ताज़ा खबर',e:'🔥',u:''},
 {k:'Desh',s:'desh',h:'देश',e:'🇮🇳',u:G('भारत OR देश OR "केंद्र सरकार" OR संसद OR सुप्रीम कोर्ट')},
 {k:'Duniya',s:'duniya',h:'दुनिया',e:'🌍',u:G('अंतरराष्ट्रीय OR दुनिया OR अमेरिका OR चीन OR रूस OR यूक्रेन OR पाकिस्तान')},
 {k:'Delhi',s:'delhi-ncr',h:'दिल्ली-एनसीआर',e:'🏙️',u:G('दिल्ली OR नोएडा OR गाज़ियाबाद OR गुरुग्राम OR फरीदाबाद')},
 {k:'Sarkari',s:'sarkari-yojana-jobs',h:'सरकारी योजना & जॉब्स',e:'📋',u:G('सरकारी योजना OR सरकारी नौकरी OR भर्ती OR सरकारी जॉब OR रिजल्ट')},
 {k:'Tech',s:'technology',h:'टेक्नोलॉजी',e:'💻',u:G('टेक्नोलॉजी OR स्मार्टफोन OR गैजेट OR AI OR इंटरनेट')},
 {k:'Auto',s:'automobile',h:'ऑटोमोबाइल',e:'🚗',u:G('ऑटोमोबाइल OR कार OR बाइक OR इलेक्ट्रिक वाहन OR SUV')},
 {k:'Business',s:'business',h:'बिज़नेस',e:'💼',u:G('बिज़नेस OR शेयर बाजार OR सेंसेक्स OR अर्थव्यवस्था OR RBI')},
 {k:'Manoranjan',s:'manoranjan',h:'मनोरंजन',e:'🎬',u:G('बॉलीवुड OR फिल्म OR वेब सीरीज OR मनोरंजन')},
 {k:'Khel',s:'khel',h:'खेल',e:'🏏',u:G('क्रिकेट OR खेल OR IPL OR फुटबॉल OR ओलंपिक')},
 {k:'Dharm',s:'dharm-rashifal',h:'धर्म & राशिफल',e:'🕉️',u:G('राशिफल OR धर्म OR त्योहार OR पंचांग OR मंदिर OR ज्योतिष')}];
// old category keys -> new
export const CAT_ALIAS = { TechAuto: 'Tech' };

// ---- IST date helpers (no ICU dependency, same output on server and browser) ----
const WD = ['रविवार','सोमवार','मंगलवार','बुधवार','गुरुवार','शुक्रवार','शनिवार'];
const MO = ['जनवरी','फ़रवरी','मार्च','अप्रैल','मई','जून','जुलाई','अगस्त','सितंबर','अक्टूबर','नवंबर','दिसंबर'];
const p2 = n => String(n).padStart(2, '0');
const ist = d => new Date(new Date(d).getTime() + 19800000);
const tm = u => { const h = u.getUTCHours(); return `${p2(h % 12 || 12)}:${p2(u.getUTCMinutes())} ${h >= 12 ? 'PM' : 'AM'}`; };
export const fmtIST = d => { const u = ist(d); return `${u.getUTCDate()} ${MO[u.getUTCMonth()]} ${u.getUTCFullYear()}, ${tm(u)} IST`; };
export const fmtFull = d => { const u = ist(d); return `${WD[u.getUTCDay()]}, ${u.getUTCDate()} ${MO[u.getUTCMonth()]} ${u.getUTCFullYear()} | ${tm(u)}`; };
