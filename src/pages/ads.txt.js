import ads from '../data/ads.json';
export const GET = () => new Response(ads.enabled && ads.client ? `google.com, ${ads.client.replace('ca-', '')}, DIRECT, f08c47fec0942fa0\n` : '', { headers: { 'Content-Type': 'text/plain' } });
