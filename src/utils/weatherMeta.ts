import type { LocationPoint, SceneOverride, UnitSettings } from '../types/weather';

export interface WmoMeta {
  code: number;
  zh: string;
  en: string;
  scene: Exclude<SceneOverride, 'auto'>;
  severity: 'calm' | 'moderate' | 'advisory' | 'severe';
  accent: string;
  iconKey:
    | 'sun'
    | 'moon'
    | 'cloud-sun'
    | 'cloud'
    | 'fog'
    | 'drizzle'
    | 'rain'
    | 'heavy-rain'
    | 'snow'
    | 'sleet'
    | 'thunder';
}

export const WMO_CODES: Record<number, WmoMeta> = {
  0: { code: 0, zh: '晴朗无云', en: 'Clear Sky', scene: 'clear-day', severity: 'calm', accent: '#38bdf8', iconKey: 'sun' },
  1: { code: 1, zh: '大部晴朗', en: 'Mainly Clear', scene: 'clear-day', severity: 'calm', accent: '#38bdf8', iconKey: 'cloud-sun' },
  2: { code: 2, zh: '局部多云', en: 'Partly Cloudy', scene: 'cloudy', severity: 'calm', accent: '#60a5fa', iconKey: 'cloud-sun' },
  3: { code: 3, zh: '阴天厚云', en: 'Overcast', scene: 'cloudy', severity: 'calm', accent: '#94a3b8', iconKey: 'cloud' },
  45: { code: 45, zh: '浓雾弥漫', en: 'Fog', scene: 'fog', severity: 'advisory', accent: '#cbd5e1', iconKey: 'fog' },
  48: { code: 48, zh: '冻雾雾凇', en: 'Depositing Rime Fog', scene: 'fog', severity: 'advisory', accent: '#bae6fd', iconKey: 'fog' },
  51: { code: 51, zh: '毛毛细雨', en: 'Light Drizzle', scene: 'rain', severity: 'moderate', accent: '#38bdf8', iconKey: 'drizzle' },
  53: { code: 53, zh: '中等毛雨', en: 'Moderate Drizzle', scene: 'rain', severity: 'moderate', accent: '#0ea5e9', iconKey: 'drizzle' },
  55: { code: 55, zh: '密集毛雨', en: 'Dense Drizzle', scene: 'rain', severity: 'moderate', accent: '#0284c7', iconKey: 'drizzle' },
  56: { code: 56, zh: '轻度冻毛雨', en: 'Light Freezing Drizzle', scene: 'snow', severity: 'advisory', accent: '#7dd3fc', iconKey: 'sleet' },
  57: { code: 57, zh: '密集冻毛雨', en: 'Dense Freezing Drizzle', scene: 'snow', severity: 'advisory', accent: '#38bdf8', iconKey: 'sleet' },
  61: { code: 61, zh: '小雨', en: 'Slight Rain', scene: 'rain', severity: 'moderate', accent: '#38bdf8', iconKey: 'rain' },
  63: { code: 63, zh: '中雨', en: 'Moderate Rain', scene: 'rain', severity: 'moderate', accent: '#0ea5e9', iconKey: 'rain' },
  65: { code: 65, zh: '大雨倾盆', en: 'Heavy Rain', scene: 'rain', severity: 'advisory', accent: '#2563eb', iconKey: 'heavy-rain' },
  66: { code: 66, zh: '轻度冻雨', en: 'Light Freezing Rain', scene: 'rain', severity: 'advisory', accent: '#67e8f9', iconKey: 'sleet' },
  67: { code: 67, zh: '强冻雨', en: 'Heavy Freezing Rain', scene: 'rain', severity: 'severe', accent: '#22d3ee', iconKey: 'sleet' },
  71: { code: 71, zh: '小雪飘落', en: 'Slight Snowfall', scene: 'snow', severity: 'moderate', accent: '#e0f2fe', iconKey: 'snow' },
  73: { code: 73, zh: '中雪纷飞', en: 'Moderate Snowfall', scene: 'snow', severity: 'advisory', accent: '#bae6fd', iconKey: 'snow' },
  75: { code: 75, zh: '大雪暴雪', en: 'Heavy Snowfall', scene: 'snow', severity: 'severe', accent: '#7dd3fc', iconKey: 'snow' },
  77: { code: 77, zh: '米雪冰粒', en: 'Snow Grains', scene: 'snow', severity: 'moderate', accent: '#e0f2fe', iconKey: 'snow' },
  80: { code: 80, zh: '小阵雨', en: 'Slight Rain Showers', scene: 'rain', severity: 'moderate', accent: '#38bdf8', iconKey: 'rain' },
  81: { code: 81, zh: '中等阵雨', en: 'Moderate Rain Showers', scene: 'rain', severity: 'moderate', accent: '#0284c7', iconKey: 'rain' },
  82: { code: 82, zh: '强暴阵雨', en: 'Violent Rain Showers', scene: 'thunderstorm', severity: 'severe', accent: '#3b82f6', iconKey: 'heavy-rain' },
  85: { code: 85, zh: '小阵雪', en: 'Slight Snow Showers', scene: 'snow', severity: 'moderate', accent: '#bae6fd', iconKey: 'snow' },
  86: { code: 86, zh: '强阵雪', en: 'Heavy Snow Showers', scene: 'snow', severity: 'severe', accent: '#7dd3fc', iconKey: 'snow' },
  95: { code: 95, zh: '雷暴交加', en: 'Thunderstorm', scene: 'thunderstorm', severity: 'severe', accent: '#f59e0b', iconKey: 'thunder' },
  96: { code: 96, zh: '雷暴伴小冰雹', en: 'Thunderstorm + Slight Hail', scene: 'thunderstorm', severity: 'severe', accent: '#f97316', iconKey: 'thunder' },
  99: { code: 99, zh: '强雷暴大冰雹', en: 'Thunderstorm + Heavy Hail', scene: 'thunderstorm', severity: 'severe', accent: '#ef4444', iconKey: 'thunder' },
};

export function getWmoMeta(code: number | null | undefined, isDay = 1): WmoMeta {
  const c = code ?? 0;
  const base = WMO_CODES[c] ?? WMO_CODES[0];
  if (!isDay && (c === 0 || c === 1)) {
    return { ...base, scene: 'clear-night', iconKey: 'moon' };
  }
  return base;
}

export function resolveEffectiveScene(
  override: SceneOverride,
  weatherCode: number,
  isDay: number,
  localTimeIso?: string,
  sunriseIso?: string,
  sunsetIso?: string
): Exclude<SceneOverride, 'auto'> {
  if (override !== 'auto') return override;
  const meta = getWmoMeta(weatherCode, isDay);
  if (meta.scene === 'clear-day' && localTimeIso && sunriseIso && sunsetIso) {
    const cur = parseLocalMinutes(localTimeIso);
    const sr = parseLocalMinutes(sunriseIso);
    const ss = parseLocalMinutes(sunsetIso);
    if (Math.abs(cur - sr) <= 55 || Math.abs(cur - ss) <= 55) {
      return 'golden-hour';
    }
  }
  return meta.scene;
}

export function parseLocalMinutes(iso: string): number {
  const match = iso.match(/T(\d{2}):(\d{2})/);
  if (!match) return 720;
  return parseInt(match[1], 10) * 60 + parseInt(match[2], 10);
}

export function formatTemp(val: number | null | undefined, unit: UnitSettings['temp'], decimals = 1): string {
  if (val === null || val === undefined || Number.isNaN(val)) return '--';
  const num = unit === 'F' ? val * 1.8 + 32 : val;
  return `${num.toFixed(decimals)}°`;
}

export function convertTemp(val: number | null | undefined, unit: UnitSettings['temp']): number | null {
  if (val === null || val === undefined || Number.isNaN(val)) return null;
  return unit === 'F' ? Number((val * 1.8 + 32).toFixed(1)) : Number(val.toFixed(1));
}

export function formatWind(valKmh: number | null | undefined, unit: UnitSettings['wind']): string {
  if (valKmh === null || valKmh === undefined || Number.isNaN(valKmh)) return '--';
  if (unit === 'ms') return `${(valKmh / 3.6).toFixed(1)} m/s`;
  if (unit === 'kt') return `${(valKmh * 0.539957).toFixed(1)} kt`;
  return `${valKmh.toFixed(1)} km/h`;
}

export function convertWind(valKmh: number | null | undefined, unit: UnitSettings['wind']): number | null {
  if (valKmh === null || valKmh === undefined || Number.isNaN(valKmh)) return null;
  if (unit === 'ms') return Number((valKmh / 3.6).toFixed(1));
  if (unit === 'kt') return Number((valKmh * 0.539957).toFixed(1));
  return Number(valKmh.toFixed(1));
}

export function windUnitLabel(unit: UnitSettings['wind']): string {
  return unit === 'ms' ? 'm/s' : unit === 'kt' ? 'kt' : 'km/h';
}

export function formatPressure(hpa: number | null | undefined, unit: UnitSettings['pressure']): string {
  if (hpa === null || hpa === undefined || Number.isNaN(hpa)) return '--';
  if (unit === 'mmHg') return `${(hpa * 0.750062).toFixed(1)} mmHg`;
  return `${hpa.toFixed(1)} hPa`;
}

export function formatPrecip(mm: number | null | undefined, unit: UnitSettings['precip']): string {
  if (mm === null || mm === undefined || Number.isNaN(mm)) return '--';
  if (unit === 'in') return `${(mm / 25.4).toFixed(2)} in`;
  return `${mm.toFixed(1)} mm`;
}

const COMPASS_ZH = ['北', '北偏东', '东北', '东偏北', '东', '东偏南', '东南', '南偏东', '南', '南偏西', '西南', '西偏南', '西', '西偏北', '西北', '北偏西'];
const COMPASS_EN = ['N', 'NNE', 'NE', 'ENE', 'E', 'ESE', 'SE', 'SSE', 'S', 'SSW', 'SW', 'WSW', 'W', 'WNW', 'NW', 'NNW'];

export function degreesToCompass(deg: number | null | undefined): { zh: string; en: string } {
  if (deg === null || deg === undefined || Number.isNaN(deg)) return { zh: '--', en: '--' };
  const idx = Math.round((((deg % 360) + 360) % 360) / 22.5) % 16;
  return { zh: COMPASS_ZH[idx], en: COMPASS_EN[idx] };
}

export function getBeaufortScale(kmh: number): { level: number; label: string } {
  const limits = [1, 5, 11, 19, 28, 38, 49, 61, 74, 88, 102, 117];
  const labels = ['无风', '软风', '轻风', '微风', '和风', '清风', '强风', '疾风', '大风', '烈风', '狂风', '暴风', '飓风'];
  let idx = limits.findIndex((lim) => kmh <= lim);
  if (idx === -1) idx = 12;
  return { level: idx, label: `${idx}级 ${labels[idx]}` };
}

export function getAqiMeta(usAqi: number | null | undefined): {
  label: string;
  advice: string;
  color: string;
  bg: string;
} {
  if (usAqi === null || usAqi === undefined) {
    return { label: '无数据', advice: '暂无实时监测值', color: '#94a3b8', bg: 'rgba(148,163,184,0.15)' };
  }
  if (usAqi <= 50) return { label: '优 · 极佳', advice: '空气洁净，适宜户外有氧运动', color: '#34d399', bg: 'rgba(52,211,153,0.16)' };
  if (usAqi <= 100) return { label: '良 · 舒适', advice: '空气质量可接受，敏感人群适度防护', color: '#facc15', bg: 'rgba(250,204,21,0.16)' };
  if (usAqi <= 150) return { label: '轻度污染', advice: '敏感人群减少长时间高强度户外活动', color: '#fb923c', bg: 'rgba(251,146,60,0.16)' };
  if (usAqi <= 200) return { label: '中度污染', advice: '建议佩戴防护口罩，减少剧烈运动', color: '#f87171', bg: 'rgba(248,113,113,0.16)' };
  if (usAqi <= 300) return { label: '重度污染', advice: '尽量室内活动并开启空气净化设备', color: '#c084fc', bg: 'rgba(192,132,252,0.16)' };
  return { label: '严重污染', advice: '健康警示，避免一切非必要户外暴露', color: '#e11d48', bg: 'rgba(225,29,72,0.18)' };
}

export function getUvMeta(uv: number | null | undefined): { label: string; color: string; advice: string } {
  if (uv === null || uv === undefined) return { label: '--', color: '#94a3b8', advice: '暂无紫外线数据' };
  if (uv < 3) return { label: '低', color: '#34d399', advice: '无需特殊防晒' };
  if (uv < 6) return { label: '中等', color: '#facc15', advice: '建议遮阳帽与 SPF30+ 防晒' };
  if (uv < 8) return { label: '强', color: '#fb923c', advice: '正午前后尽量减少直射曝晒' };
  if (uv < 11) return { label: '极强', color: '#f87171', advice: '务必做好全面物理防晒措施' };
  return { label: '极端', color: '#e879f9', advice: '避免中午户外暴晒' };
}

export function getCapeRisk(cape: number | null | undefined): { label: string; color: string } {
  if (cape === null || cape === undefined) return { label: '--', color: '#94a3b8' };
  if (cape < 300) return { label: '层结稳定', color: '#34d399' };
  if (cape < 1000) return { label: '弱对流潜势', color: '#38bdf8' };
  if (cape < 2000) return { label: '中等对流', color: '#facc15' };
  if (cape < 3000) return { label: '强对流风险', color: '#fb923c' };
  return { label: '极端雷暴潜势', color: '#f87171' };
}

export function formatCoordinatePair(lat: number, lon: number): string {
  const ns = lat >= 0 ? 'N' : 'S';
  const ew = lon >= 0 ? 'E' : 'W';
  return `${Math.abs(lat).toFixed(4)}°${ns}, ${Math.abs(lon).toFixed(4)}°${ew}`;
}

/**
 * Parses direct latitude/longitude input in formats like:
 * "39.9042, 116.4074", "39.9042 116.4074", "39.9042°N, 116.4074°E", "-33.8688, 151.2093"
 */
export function parseCoordinatesInput(raw: string): { lat: number; lon: number } | null {
  const cleaned = raw.trim().replace(/，/g, ',');
  const pattern = /^([+-]?\d+(?:\.\d+)?)\s*°?\s*([NnSs])?\s*[,\s]\s*([+-]?\d+(?:\.\d+)?)\s*°?\s*([EeWw])?$/;
  const match = cleaned.match(pattern);
  if (!match) return null;
  let lat = parseFloat(match[1]);
  let lon = parseFloat(match[3]);
  if (match[2] && /[Ss]/.test(match[2])) lat = -Math.abs(lat);
  if (match[4] && /[Ww]/.test(match[4])) lon = -Math.abs(lon);
  if (Number.isNaN(lat) || Number.isNaN(lon)) return null;
  if (lat < -90 || lat > 90 || lon < -180 || lon > 180) return null;
  return { lat: Number(lat.toFixed(5)), lon: Number(lon.toFixed(5)) };
}

export const FEATURED_LOCATIONS: LocationPoint[] = [
  { name: '北京', sublabel: '中国 · 北京市', country: '中国', countryCode: 'CN', latitude: 39.9042, longitude: 116.4074, elevation: 47, timezone: 'Asia/Shanghai' },
  { name: '上海 · 外滩', sublabel: '中国 · 上海市', country: '中国', countryCode: 'CN', latitude: 31.2304, longitude: 121.4737, elevation: 4, timezone: 'Asia/Shanghai' },
  { name: '三亚 · 亚龙湾海域', sublabel: '中国 · 海南（含完整海洋波浪）', country: '中国', countryCode: 'CN', latitude: 18.185, longitude: 109.642, elevation: 0, timezone: 'Asia/Shanghai' },
  { name: '东京', sublabel: '日本 · 东京都', country: '日本', countryCode: 'JP', latitude: 35.6762, longitude: 139.6503, elevation: 40, timezone: 'Asia/Tokyo' },
  { name: '雷克雅未克', sublabel: '冰岛 · 高纬极地气旋', country: '冰岛', countryCode: 'IS', latitude: 64.1466, longitude: -21.9426, elevation: 14, timezone: 'Atlantic/Reykjavik' },
  { name: '新加坡', sublabel: '新加坡 · 赤道对流带', country: '新加坡', countryCode: 'SG', latitude: 1.3521, longitude: 103.8198, elevation: 15, timezone: 'Asia/Singapore' },
  { name: '苏黎世', sublabel: '瑞士 · 阿尔卑斯山麓', country: '瑞士', countryCode: 'CH', latitude: 47.3769, longitude: 8.5417, elevation: 408, timezone: 'Europe/Zurich' },
  { name: '旧金山湾', sublabel: '美国 · 加利福尼亚（海雾与洋流）', country: '美国', countryCode: 'US', latitude: 37.7749, longitude: -122.4194, elevation: 16, timezone: 'America/Los_Angeles' },
];

export function formatWeekdayZh(dateStr: string, index: number): string {
  if (index === 0) return '今天';
  if (index === 1) return '明天';
  const d = new Date(`${dateStr}T12:00:00`);
  const days = ['周日', '周一', '周二', '周三', '周四', '周五', '周六'];
  return days[d.getDay()] ?? '';
}

export function buildWeatherBriefing(
  temp: number,
  apparent: number,
  weatherZh: string,
  windKmh: number,
  windDir: number,
  humidity: number,
  aqi: number | null | undefined,
  precipProbMax: number | null | undefined,
  tMax: number | null | undefined,
  tMin: number | null | undefined
): string {
  const compass = degreesToCompass(windDir).zh;
  const beaufort = getBeaufortScale(windKmh).label;
  const parts: string[] = [];
  parts.push(`当前${weatherZh}，实况气温 ${temp.toFixed(1)}°C（体感 ${apparent.toFixed(1)}°C），${compass}风 ${beaufort}，相对湿度 ${Math.round(humidity)}%。`);
  if (tMax !== null && tMax !== undefined && tMin !== null && tMin !== undefined) {
    parts.push(`今日气温区间 ${tMin.toFixed(0)}°C ~ ${tMax.toFixed(0)}°C，`);
    if ((precipProbMax ?? 0) >= 40) {
      parts.push(`降水概率高达 ${Math.round(precipProbMax ?? 0)}%，出行建议携带雨具。`);
    } else {
      parts.push(`降水概率较低，大气能见度整体平稳。`);
    }
  }
  if (aqi !== null && aqi !== undefined) {
    const aqiMeta = getAqiMeta(aqi);
    parts.push(`美国标准 AQI ${Math.round(aqi)}（${aqiMeta.label}）。`);
  }
  return parts.join('');
}
