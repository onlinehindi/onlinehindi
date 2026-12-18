import ads from '../data/ads.json';
export const GET = () => {
  const line = ads.enabled && ads.client
    ? `google.com, ${ads.client.replace('ca-', '')}, DIRECT, f08c47fec0942fa0\n`
    : `# OnlineHindi ads.txt — TODO: Google AdSense लागू होने पर src/data/ads.json में अपना Publisher ID (ca-pub-...) जोड़ें\n`;
  return new Response(line, { headers: { 'Content-Type': 'text/plain; charset=utf-8' } });
};
