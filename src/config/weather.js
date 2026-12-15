/**
 * Weather Widget & API Configuration
 * भविष्य में डिफ़ॉल्ट शहर बदलने के लिए केवल DEFAULT_CITY के coordinates बदलें।
 */

export const DEFAULT_CITY = {
  id: 'delhi',
  name: 'दिल्ली',
  lat: 28.61,
  lon: 77.21,
};

export const CITIES = [
  DEFAULT_CITY,
  { id: 'mumbai', name: 'मुंबई', lat: 19.076, lon: 72.8777 },
  { id: 'lucknow', name: 'लखनऊ', lat: 26.8467, lon: 80.9462 },
  { id: 'patna', name: 'पटना', lat: 25.5941, lon: 85.1376 },
  { id: 'jaipur', name: 'जयपुर', lat: 26.9124, lon: 75.7873 },
  { id: 'bhopal', name: 'भोपाल', lat: 23.2599, lon: 77.4126 },
];
