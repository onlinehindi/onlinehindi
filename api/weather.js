// Server-side live Weather endpoint via Open-Meteo (no API key, 30-min CDN cache)
// Coordinates are loaded from src/config/weather.js for easy city switching.

import { DEFAULT_CITY, CITIES } from '../src/config/weather.js';

function weatherInfo(code) {
  if (code === 0) return { icon: '☀️', label: 'साफ़' };
  if (code <= 3) return { icon: '⛅', label: 'हल्के बादल' };
  if (code <= 48) return { icon: '🌫️', label: 'कोहरा' };
  if (code <= 67) return { icon: '🌧️', label: 'बारिश' };
  if (code <= 77) return { icon: '❄️', label: 'बर्फबारी' };
  if (code <= 82) return { icon: '🌦️', label: 'बौछार' };
  return { icon: '⛈️', label: 'तेज़ आंधी' };
}

export default async function handler(req, res) {
  res.setHeader('Content-Type', 'application/json; charset=utf-8');
  try {
    const urlObj = new URL(req.url || '/api/weather', 'https://onlinehindi-three.vercel.app');
    const cityParam = (urlObj.searchParams.get('city') || '').toLowerCase();
    const selected = CITIES.find((c) => c.id === cityParam) || DEFAULT_CITY;

    const apiUrl = `https://api.open-meteo.com/v1/forecast?latitude=${selected.lat}&longitude=${selected.lon}&current_weather=true`;
    const resp = await fetch(apiUrl, {
      headers: { 'User-Agent': 'OnlineHindi/1.0' },
      signal: AbortSignal.timeout(6000),
    });
    if (!resp.ok) throw new Error(`HTTP ${resp.status}`);
    const data = await resp.json();
    const cw = data?.current_weather;
    if (!cw || typeof cw.temperature !== 'number') throw new Error('Invalid weather payload');

    const { icon, label } = weatherInfo(Number(cw.weathercode ?? 0));

    res.setHeader('Cache-Control', 'public, s-maxage=1800, stale-while-revalidate=300');
    return res.status(200).json({
      ok: true,
      city: selected.name,
      cityId: selected.id,
      latitude: selected.lat,
      longitude: selected.lon,
      temp: Math.round(cw.temperature),
      windspeed: Math.round(cw.windspeed || 0),
      icon,
      label,
      time: cw.time || new Date().toISOString(),
    });
  } catch (err) {
    res.setHeader('Cache-Control', 'public, s-maxage=60');
    return res.status(200).json({
      ok: false,
      city: DEFAULT_CITY.name,
      error: 'Weather temporarily unavailable',
    });
  }
}
