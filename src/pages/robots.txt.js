export const GET = ({ site }) => {
  const sm = new URL('/sitemap.xml', site).href;
  const nsm = new URL('/news-sitemap.xml', site).href;
  const snm = new URL('/sitemap-news.xml', site).href;
  return new Response(`User-agent: *\nAllow: /\n\nSitemap: ${sm}\nSitemap: ${snm}\nSitemap: ${nsm}\n`, {
    headers: { 'Content-Type': 'text/plain; charset=utf-8' }
  });
};
