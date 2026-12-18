// E-E-A-T Author Registry for /lekhak/[slug] & Person JSON-LD (Task 2)
export const AUTHORS = [
  {
    slug: 'rahul-sharma',
    name: 'राहुल शर्मा',
    role: 'मुख्य राष्ट्रीय व नीति संपादक',
    image: '/authors/rahul-sharma.svg',
    bio: 'राहुल शर्मा 9 वर्षों से राष्ट्रीय राजनीति, प्रशासनिक नीतियों, सरकारी योजनाओं और दिल्ली-एनसीआर से जुड़े जनहित मामलों पर लिख रहे हैं। हर रिपोर्ट आधिकारिक अधिसूचना और तथ्यों की पुष्टि के बाद प्रकाशित की जाती है।',
    expertise: ['राष्ट्रीय मामले', 'सरकारी योजनाएं व जॉब्स', 'दिल्ली-एनसीआर'],
    email: 'contact@onlinehindi.in',
    social: { x: 'https://x.com/onlinehindi', contact: '/contact/' },
    categories: ['Desh', 'Delhi', 'Sarkari'],
  },
  {
    slug: 'priya-verma',
    name: 'प्रिया वर्मा',
    role: 'तकनीक, ऑटो व व्यापार संपादक',
    image: '/authors/priya-verma.svg',
    bio: 'प्रिया वर्मा भारतीय बाज़ार, पर्सनल फाइनेंस, डिजिटल इंडिया, एआई और ऑटोमोबाइल सेक्टर की जटिल खबरों को आम पाठक के लिए सरल और उपयोगी हिंदी में प्रस्तुत करती हैं।',
    expertise: ['टेक्नोलॉजी व AI', 'बाज़ार व अर्थशास्त्र', 'ऑटोमोबाइल'],
    email: 'contact@onlinehindi.in',
    social: { x: 'https://x.com/onlinehindi', contact: '/contact/' },
    categories: ['Tech', 'Auto', 'Business'],
  },
  {
    slug: 'amit-tiwari',
    name: 'अमित तिवारी',
    role: 'विश्व, खेल व संस्कृति संपादक',
    image: '/authors/amit-tiwari.svg',
    bio: 'अमित तिवारी अंतरराष्ट्रीय कूटनीति, क्रिकेट व प्रमुख खेल प्रतियोगिताओं, मनोरंजन जगत और भारतीय सांस्कृतिक परंपराओं पर तथ्यात्मक व संतुलित कवरेज करते हैं।',
    expertise: ['अंतरराष्ट्रीय खबरें', 'क्रिकेट व खेल', 'मनोरंजन व संस्कृति'],
    email: 'contact@onlinehindi.in',
    social: { x: 'https://x.com/onlinehindi', contact: '/contact/' },
    categories: ['Duniya', 'Manoranjan', 'Khel', 'Dharm'],
  },
  {
    slug: 'onlinehindi-desk',
    name: 'OnlineHindi संपादकीय डेस्क',
    role: 'विशेष संपादकीय टीम',
    image: '/authors/onlinehindi-desk.svg',
    bio: 'OnlineHindi की विशेष संपादकीय टीम त्वरित ब्रेकिंग अपडेट, ग्राउंड रिपोर्ट और पाठकों के लिए विशेष व्याख्यात्मक लेख तैयार करती है।',
    expertise: ['ब्रेकिंग अपडेट', 'विशेष रिपोर्ट', 'तथ्य-जांच'],
    email: 'contact@onlinehindi.in',
    social: { x: 'https://x.com/onlinehindi', contact: '/editorial-policy/' },
    categories: [],
  },
];

export function authorForArticle(n) {
  if (!n) return AUTHORS[3];
  if (n.isManual && !n.authorSlug) return AUTHORS[3];
  if (n.authorSlug) {
    const bySlug = AUTHORS.find(a => a.slug === n.authorSlug);
    if (bySlug) return bySlug;
  }
  return AUTHORS.find(a => a.categories.includes(n.cat)) || AUTHORS[3];
}
