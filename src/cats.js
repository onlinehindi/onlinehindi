const G = q => `https://news.google.com/rss/search?q=${encodeURIComponent(q)}%20when:1d&hl=hi&gl=IN&ceid=IN:hi`;
const T = t => `https://news.google.com/rss/headlines/section/topic/${t}?hl=hi&gl=IN&ceid=IN:hi`;
export const CATS = [
 {k:'Latest',s:'latest',h:'ताज़ा खबर',e:'🔥',u:'https://news.google.com/rss?hl=hi&gl=IN&ceid=IN:hi'},
 {k:'Desh',s:'desh',h:'देश',e:'🇮🇳',u:T('NATION')},
 {k:'Delhi',s:'delhi-ncr',h:'दिल्ली-एनसीआर',e:'🏙️',u:G('दिल्ली OR नोएडा OR गाज़ियाबाद OR गुरुग्राम OR फरीदाबाद')},
 {k:'Sarkari',s:'sarkari-yojana-jobs',h:'सरकारी योजना & जॉब्स',e:'📋',u:G('सरकारी योजना OR सरकारी नौकरी OR भर्ती OR सरकारी जॉब')},
 {k:'TechAuto',s:'tech-auto',h:'टेक & ऑटो',e:'🚗',u:G('टेक OR स्मार्टफोन OR गैजेट OR कार OR बाइक')},
 {k:'Manoranjan',s:'manoranjan',h:'मनोरंजन',e:'🎬',u:T('ENTERTAINMENT')},
 {k:'Khel',s:'khel',h:'खेल',e:'🏏',u:T('SPORTS')}];
export const ago = d => { const m = (Date.now() - new Date(d)) / 6e4; return m < 60 ? `${Math.max(1, ~~m)} मिनट पहले` : m < 1440 ? `${~~(m / 60)} घंटे पहले` : `${~~(m / 1440)} दिन पहले`; };
export const host = u => { try { return new URL(u).hostname.replace('www.', ''); } catch { return ''; } };
