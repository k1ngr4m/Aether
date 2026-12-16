import type { LocationPoint } from '../types/weather';
import type {
  QWeatherAirCurrentData,
  QWeatherAirDailyPoint,
  QWeatherAirHourlyPoint,
  QWeatherAirQualityBundle,
  QWeatherAlertsData,
  QWeatherAstronomyData,
  QWeatherConfig,
  QWeatherDailyPoint,
  QWeatherGeoLocation,
  QWeatherHourlyPoint,
  QWeatherIndicesData,
  QWeatherMinutelyData,
  QWeatherNowData,
  QWeatherPoiItem,
  QWeatherSolarAngleData,
  QWeatherTimeMachineData,
} from '../types/qweather';

const CACHE_TTL_MS = 10 * 60 * 1000; // 10 min cache to preserve free quota

const QWEATHER_ERROR_CODES: Record<string, string> = {
  '204': '当前位置暂无该类气象数据',
  '400': '请求参数错误（请检查坐标格式或日期范围）',
  '401': '身份认证失败（API Key / JWT 无效或已过期）',
  '402': '免费或订阅请求次数已达上限',
  '403': '无访问权限（请检查控制台项目订阅权限或专属 API Host）',
  '404': '查询的数据或地区不存在',
  '429': '请求过于频繁，超过 QPM 限制',
  '500': '和风气象服务端临时异常',
};

const COMPASS_ZH_MAP: Record<string, string> = {
  n: '北风',
  nne: '北偏东风',
  ne: '东北风',
  ene: '东偏北风',
  e: '东风',
  ese: '东偏南风',
  se: '东南风',
  sse: '南偏东风',
  s: '南风',
  ssw: '南偏西风',
  sw: '西南风',
  wsw: '西偏南风',
  w: '西风',
  wnw: '西偏北风',
  nw: '西北风',
  nnw: '北偏西风',
};

const MOON_PHASE_ZH: Record<string, string> = {
  'new-moon': '新月',
  'waxing-crescent': '峨眉月',
  'first-quarter': '上弦月',
  'waxing-gibbous': '盈凸月',
  'full-moon': '满月',
  'waning-gibbous': '亏凸月',
  'last-quarter': '下弦月',
  'waning-crescent': '残月',
};

// Lightweight caches keyed by host + request signature
const responseCache = new Map<string, { data: unknown; ts: number }>();

export function normalizeQWeatherHost(rawHost: string): string {
  const trimmed = rawHost.trim().replace(/\/+$/, '');
  if (!trimmed) return '';
  if (/^https?:\/\//i.test(trimmed)) return trimmed;
  return `https://${trimmed}`;
}

export function isQWeatherConfigured(config: QWeatherConfig): boolean {
  return Boolean(config.apiKey.trim() && normalizeQWeatherHost(config.apiHost));
}

export function isJwtCredential(credential: string): boolean {
  const c = credential.trim();
  if (/^Bearer\s+/i.test(c)) return true;
  return /^[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+$/.test(c);
}

function buildAuthHeaders(apiKey: string): Record<string, string> {
  const trimmed = apiKey.trim();
  if (isJwtCredential(trimmed)) {
    const token = trimmed.replace(/^Bearer\s+/i, '').trim();
    return { Authorization: `Bearer ${token}` };
  }
  return { 'X-QW-Api-Key': trimmed };
}

/** QWeather enforces at most 2 decimal places for lat/lon coordinates */
export function fmtQwCoord(val: number): string {
  return Number(val.toFixed(2)).toString();
}

export function fmtQwLonLat(lon: number, lat: number): string {
  return `${fmtQwCoord(lon)},${fmtQwCoord(lat)}`;
}

function getCached<T>(key: string): T | null {
  const hit = responseCache.get(key);
  if (!hit) return null;
  if (Date.now() - hit.ts > CACHE_TTL_MS) {
    responseCache.delete(key);
    return null;
  }
  return hit.data as T;
}

function setCached(key: string, data: unknown): void {
  responseCache.set(key, { data, ts: Date.now() });
}

export function clearQWeatherCache(): void {
  responseCache.clear();
}

export class QWeatherError extends Error {
  status: number;
  code?: string;
  constructor(message: string, status = 0, code?: string) {
    super(message);
    this.name = 'QWeatherError';
    this.status = status;
    this.code = code;
  }
}

async function qwFetchJson<T>(
  config: QWeatherConfig,
  pathWithQuery: string,
  signal?: AbortSignal,
  timeoutMs = 10000
): Promise<T> {
  const base = normalizeQWeatherHost(config.apiHost);
  if (!base || !config.apiKey.trim()) {
    throw new QWeatherError('请先配置和风天气专属 API Host 与 API Key / JWT', 401, '401');
  }

  const url = `${base}${pathWithQuery.startsWith('/') ? '' : '/'}${pathWithQuery}`;
  const controller = new AbortController();
  const onExternalAbort = () => controller.abort();
  if (signal) {
    if (signal.aborted) throw new DOMException('Aborted', 'AbortError');
    signal.addEventListener('abort', onExternalAbort, { once: true });
  }
  const timer = window.setTimeout(() => controller.abort(), timeoutMs);

  try {
    const res = await fetch(url, {
      method: 'GET',
      headers: buildAuthHeaders(config.apiKey),
      signal: controller.signal,
    });

    const text = await res.text();
    let json: Record<string, unknown> | null = null;
    try {
      json = text ? (JSON.parse(text) as Record<string, unknown>) : null;
    } catch {
      json = null;
    }

    if (!res.ok) {
      const errObj = json?.error as { title?: string; detail?: string; status?: number } | undefined;
      const statusStr = String(res.status);
      const msg =
        errObj?.detail ||
        errObj?.title ||
        QWEATHER_ERROR_CODES[statusStr] ||
        `HTTP ${res.status} 请求失败`;
      throw new QWeatherError(msg, res.status, statusStr);
    }

    // Classic v7 / geo/v2 status code check
    if (json && typeof json.code === 'string' && json.code !== '200') {
      if (json.code === '204') {
        return json as T;
      }
      const msg = QWEATHER_ERROR_CODES[json.code] || `和风接口返回状态码 ${json.code}`;
      throw new QWeatherError(msg, Number(json.code) || 400, json.code);
    }

    return (json ?? {}) as T;
  } catch (err) {
    if ((err as Error)?.name === 'AbortError') throw err;
    if (err instanceof QWeatherError) throw err;
    throw new QWeatherError(
      '网络请求失败，请确认 API Host 域名正确且网络可访问',
      0,
      'NETWORK'
    );
  } finally {
    window.clearTimeout(timer);
    signal?.removeEventListener('abort', onExternalAbort);
  }
}

function compassToZh(compass?: string, degree?: number): string {
  if (compass) {
    const mapped = COMPASS_ZH_MAP[compass.toLowerCase()];
    if (mapped) return mapped;
  }
  if (degree !== undefined && !Number.isNaN(degree)) {
    const dirs = ['北风', '东北风', '东风', '东南风', '南风', '西南风', '西风', '西北风'];
    return dirs[Math.round((((degree % 360) + 360) % 360) / 45) % 8];
  }
  return '微风';
}

function speedToKmh(value?: number, unit?: string): number {
  if (value === undefined || value === null || Number.isNaN(value)) return 0;
  if (unit?.toLowerCase() === 'm/s') return Number((value * 3.6).toFixed(1));
  return Number(value.toFixed(1));
}

function ratioToPercent(val?: number | null): number | null {
  if (val === undefined || val === null || Number.isNaN(val)) return null;
  return val <= 1 ? Math.round(val * 100) : Math.round(val);
}

// ============================================================================
// 1. GeoAPI: City Lookup, Top City, POI Lookup, POI Range (scenic only — no ocean)
// ============================================================================

export async function qweatherCityLookup(
  config: QWeatherConfig,
  locationQuery: string,
  options?: { number?: number; signal?: AbortSignal }
): Promise<QWeatherGeoLocation[]> {
  const num = options?.number ?? 10;
  const cacheKey = `${config.apiHost}:geo:city:${locationQuery}:${num}`;
  const cached = getCached<QWeatherGeoLocation[]>(cacheKey);
  if (cached) return cached;

  const qs = new URLSearchParams({
    location: locationQuery,
    lang: 'zh',
    number: String(num),
  });
  const res = await qwFetchJson<{ code?: string; location?: QWeatherGeoLocation[] }>(
    config,
    `/geo/v2/city/lookup?${qs.toString()}`,
    options?.signal
  );
  const list = res.location ?? [];
  setCached(cacheKey, list);
  return list;
}

export async function qweatherTopCities(
  config: QWeatherConfig,
  range: 'cn' | 'world' = 'cn',
  number = 12,
  signal?: AbortSignal
): Promise<QWeatherGeoLocation[]> {
  const cacheKey = `${config.apiHost}:geo:top:${range}:${number}`;
  const cached = getCached<QWeatherGeoLocation[]>(cacheKey);
  if (cached) return cached;

  const qs = new URLSearchParams({
    range,
    number: String(number),
    lang: 'zh',
  });
  const res = await qwFetchJson<{ code?: string; topCityList?: QWeatherGeoLocation[] }>(
    config,
    `/geo/v2/city/top?${qs.toString()}`,
    signal
  );
  const list = res.topCityList ?? [];
  setCached(cacheKey, list);
  return list;
}

export async function qweatherPoiLookup(
  config: QWeatherConfig,
  keyword: string,
  number = 6,
  signal?: AbortSignal
): Promise<QWeatherPoiItem[]> {
  const cacheKey = `${config.apiHost}:geo:poilookup:${keyword}:${number}`;
  const cached = getCached<QWeatherPoiItem[]>(cacheKey);
  if (cached) return cached;

  const qs = new URLSearchParams({
    location: keyword,
    type: 'scenic', // Scenic POI only (excludes ocean CSTA/TSTA per user requirement)
    number: String(number),
    lang: 'zh',
  });
  const res = await qwFetchJson<{ code?: string; poi?: QWeatherPoiItem[] }>(
    config,
    `/geo/v2/poi/lookup?${qs.toString()}`,
    signal
  );
  const list = res.poi ?? [];
  setCached(cacheKey, list);
  return list;
}

export async function qweatherPoiRange(
  config: QWeatherConfig,
  lat: number,
  lon: number,
  radiusKm = 30,
  number = 12,
  signal?: AbortSignal
): Promise<QWeatherPoiItem[]> {
  const locParam = fmtQwLonLat(lon, lat);
  const cacheKey = `${config.apiHost}:geo:poirange:${locParam}:${radiusKm}`;
  const cached = getCached<QWeatherPoiItem[]>(cacheKey);
  if (cached) return cached;

  const qs = new URLSearchParams({
    location: locParam,
    type: 'scenic', // Scenic POI only (excludes ocean CSTA/TSTA)
    radius: String(Math.min(50, Math.max(1, radiusKm))),
    number: String(number),
    lang: 'zh',
  });
  const res = await qwFetchJson<{ code?: string; poi?: QWeatherPoiItem[] }>(
    config,
    `/geo/v2/poi/range?${qs.toString()}`,
    signal
  );
  const list = res.poi ?? [];
  setCached(cacheKey, list);
  return list;
}

export function mapQWeatherGeoToLocationPoint(
  item: QWeatherGeoLocation | QWeatherPoiItem,
  source: 'qweather-city' | 'qweather-poi' = 'qweather-city'
): LocationPoint {
  const parts = [item.country, item.adm1, item.adm2].filter(
    (p, idx, arr) => Boolean(p) && p !== item.name && arr.indexOf(p) === idx
  );
  return {
    id: `qw-${item.id}`,
    qweatherId: item.id,
    name: item.name,
    sublabel:
      parts.join(' · ') + (source === 'qweather-poi' ? ' · 景区 POI' : ''),
    country: item.country,
    admin1: item.adm1,
    latitude: parseFloat(item.lat),
    longitude: parseFloat(item.lon),
    timezone: item.tz,
    source,
  };
}

/** Combined GeoAPI city + scenic POI search for the top omnibox */
export async function searchQWeatherLocations(
  config: QWeatherConfig,
  query: string,
  signal?: AbortSignal
): Promise<LocationPoint[]> {
  if (!isQWeatherConfigured(config) || !query.trim()) return [];
  const [cities, pois] = await Promise.all([
    qweatherCityLookup(config, query.trim(), { number: 8, signal }).catch(() => []),
    qweatherPoiLookup(config, query.trim(), 4, signal).catch(() => []),
  ]);
  return [
    ...cities.map((c) => mapQWeatherGeoToLocationPoint(c, 'qweather-city')),
    ...pois.map((p) => mapQWeatherGeoToLocationPoint(p, 'qweather-poi')),
  ];
}

// ============================================================================
// 2. Weather: Current / Hourly / Daily (Weather v1 primary, automatic v7 fallback)
// ============================================================================

interface RawWeatherV1Current {
  validTime?: string;
  condition?: { text?: string; code?: string };
  temperature?: { value?: number };
  feelsLike?: { value?: number };
  humidity?: number;
  wind?: {
    direction?: { degree?: number; compass?: string };
    speed?: { value?: number; unit?: string };
    scale?: number | string;
  };
  windGust?: { value?: number; unit?: string };
  precipitation?: { amount?: { value?: number } };
  pressure?: { value?: number };
  visibility?: { value?: number; unit?: string };
  dewPoint?: { value?: number };
  cloudCover?: number;
  uvIndex?: number;
}

interface RawWeatherV7Now {
  code?: string;
  now?: {
    obsTime: string;
    temp: string;
    feelsLike: string;
    icon: string;
    text: string;
    wind360: string;
    windDir: string;
    windScale: string;
    windSpeed: string;
    humidity: string;
    precip: string;
    pressure: string;
    vis: string;
    cloud?: string;
    dew?: string;
  };
}

export async function qweatherFetchNow(
  config: QWeatherConfig,
  lat: number,
  lon: number,
  signal?: AbortSignal
): Promise<QWeatherNowData> {
  const lat2 = fmtQwCoord(lat);
  const lon2 = fmtQwCoord(lon);
  const cacheKey = `${config.apiHost}:weather:now:${lat2},${lon2}`;
  const cached = getCached<QWeatherNowData>(cacheKey);
  if (cached) return cached;

  try {
    const v1 = await qwFetchJson<RawWeatherV1Current>(
      config,
      `/weather/v1/current/${lat2}/${lon2}?localTime=true&lang=zh`,
      signal
    );
    if (v1 && v1.temperature?.value !== undefined) {
      const visRaw = v1.visibility?.value;
      const visKm =
        visRaw !== undefined
          ? v1.visibility?.unit === 'km'
            ? visRaw
            : Number((visRaw / 1000).toFixed(1))
          : null;
      const normalized: QWeatherNowData = {
        sourceVersion: 'v1',
        obsTime: v1.validTime ?? '',
        temp: Number(v1.temperature.value.toFixed(1)),
        feelsLike: Number((v1.feelsLike?.value ?? v1.temperature.value).toFixed(1)),
        conditionText: v1.condition?.text ?? '--',
        conditionCode: v1.condition?.code ?? '100',
        humidity: ratioToPercent(v1.humidity) ?? 0,
        windDegree: v1.wind?.direction?.degree ?? 0,
        windDir: compassToZh(v1.wind?.direction?.compass, v1.wind?.direction?.degree),
        windSpeedKmh: speedToKmh(v1.wind?.speed?.value, v1.wind?.speed?.unit),
        windScale: v1.wind?.scale !== undefined ? `${v1.wind.scale}级` : '--',
        windGustKmh:
          v1.windGust?.value !== undefined
            ? speedToKmh(v1.windGust.value, v1.windGust.unit)
            : null,
        precipMm: v1.precipitation?.amount?.value ?? 0,
        pressureHpa: v1.pressure?.value ?? 1013,
        visibilityKm: visKm,
        cloudCover: ratioToPercent(v1.cloudCover),
        dewPoint: v1.dewPoint?.value !== undefined ? Number(v1.dewPoint.value.toFixed(1)) : null,
        uvIndex: v1.uvIndex ?? null,
      };
      setCached(cacheKey, normalized);
      return normalized;
    }
  } catch (err) {
    if ((err as Error)?.name === 'AbortError') throw err;
    // If auth error (401/402), rethrow immediately instead of masking
    if (err instanceof QWeatherError && (err.status === 401 || err.status === 402)) {
      throw err;
    }
  }

  // Automatic fallback to WebAPI v7
  const v7 = await qwFetchJson<RawWeatherV7Now>(
    config,
    `/v7/weather/now?location=${encodeURIComponent(`${lon2},${lat2}`)}&lang=zh`,
    signal
  );
  if (!v7.now) {
    throw new QWeatherError('和风实时天气返回为空', 204, '204');
  }
  const n = v7.now;
  const normalized: QWeatherNowData = {
    sourceVersion: 'v7',
    obsTime: n.obsTime,
    temp: parseFloat(n.temp),
    feelsLike: parseFloat(n.feelsLike),
    conditionText: n.text,
    conditionCode: n.icon,
    humidity: parseFloat(n.humidity),
    windDegree: parseFloat(n.wind360) || 0,
    windDir: n.windDir,
    windSpeedKmh: parseFloat(n.windSpeed) || 0,
    windScale: n.windScale ? `${n.windScale}级` : '--',
    windGustKmh: null,
    precipMm: parseFloat(n.precip) || 0,
    pressureHpa: parseFloat(n.pressure) || 1013,
    visibilityKm: n.vis ? parseFloat(n.vis) : null,
    cloudCover: n.cloud !== undefined && n.cloud !== '' ? parseFloat(n.cloud) : null,
    dewPoint: n.dew !== undefined && n.dew !== '' ? parseFloat(n.dew) : null,
    uvIndex: null,
  };
  setCached(cacheKey, normalized);
  return normalized;
}

interface RawWeatherV1Hourly {
  hours?: Array<{
    forecastTime: string;
    condition?: { text?: string; code?: string };
    temperature?: { value?: number };
    feelsLike?: { value?: number };
    humidity?: number;
    wind?: {
      direction?: { degree?: number; compass?: string };
      speed?: { value?: number; unit?: string };
      scale?: number | string;
    };
    precipitation?: {
      amount?: { value?: number };
      probability?: number;
    };
    pressure?: { value?: number };
    dewPoint?: { value?: number };
    cloudCover?: number;
    uvIndex?: number;
  }>;
}

interface RawWeatherV7Hourly {
  hourly?: Array<{
    fxTime: string;
    temp: string;
    icon: string;
    text: string;
    wind360: string;
    windDir: string;
    windScale: string;
    windSpeed: string;
    humidity: string;
    pop?: string;
    precip: string;
    pressure: string;
    cloud?: string;
    dew?: string;
  }>;
}

export async function qweatherFetchHourly(
  config: QWeatherConfig,
  lat: number,
  lon: number,
  hours = 48,
  signal?: AbortSignal
): Promise<QWeatherHourlyPoint[]> {
  const lat2 = fmtQwCoord(lat);
  const lon2 = fmtQwCoord(lon);
  const cacheKey = `${config.apiHost}:weather:hourly:${lat2},${lon2}:${hours}`;
  const cached = getCached<QWeatherHourlyPoint[]>(cacheKey);
  if (cached) return cached;

  try {
    const v1 = await qwFetchJson<RawWeatherV1Hourly>(
      config,
      `/weather/v1/hourly/${lat2}/${lon2}?hours=${hours}&localTime=true&lang=zh`,
      signal
    );
    if (v1.hours?.length) {
      const list: QWeatherHourlyPoint[] = v1.hours.map((h) => ({
        fxTime: h.forecastTime,
        temp: Number((h.temperature?.value ?? 0).toFixed(1)),
        feelsLike:
          h.feelsLike?.value !== undefined ? Number(h.feelsLike.value.toFixed(1)) : null,
        conditionText: h.condition?.text ?? '--',
        conditionCode: h.condition?.code ?? '100',
        windDegree: h.wind?.direction?.degree ?? 0,
        windDir: compassToZh(h.wind?.direction?.compass, h.wind?.direction?.degree),
        windScale: h.wind?.scale !== undefined ? `${h.wind.scale}级` : '--',
        windSpeedKmh: speedToKmh(h.wind?.speed?.value, h.wind?.speed?.unit),
        humidity: ratioToPercent(h.humidity) ?? 0,
        pop: ratioToPercent(h.precipitation?.probability),
        precipMm: h.precipitation?.amount?.value ?? 0,
        pressureHpa: h.pressure?.value ?? 1013,
        cloudCover: ratioToPercent(h.cloudCover),
        dewPoint: h.dewPoint?.value !== undefined ? Number(h.dewPoint.value.toFixed(1)) : null,
        uvIndex: h.uvIndex ?? null,
      }));
      setCached(cacheKey, list);
      return list;
    }
  } catch (err) {
    if ((err as Error)?.name === 'AbortError') throw err;
    if (err instanceof QWeatherError && (err.status === 401 || err.status === 402)) {
      throw err;
    }
  }

  // Fallback to v7/weather/24h
  const v7 = await qwFetchJson<RawWeatherV7Hourly>(
    config,
    `/v7/weather/24h?location=${encodeURIComponent(`${lon2},${lat2}`)}&lang=zh`,
    signal
  );
  const list: QWeatherHourlyPoint[] = (v7.hourly ?? []).map((h) => ({
    fxTime: h.fxTime,
    temp: parseFloat(h.temp),
    feelsLike: null,
    conditionText: h.text,
    conditionCode: h.icon,
    windDegree: parseFloat(h.wind360) || 0,
    windDir: h.windDir,
    windScale: h.windScale ? `${h.windScale}级` : '--',
    windSpeedKmh: parseFloat(h.windSpeed) || 0,
    humidity: parseFloat(h.humidity) || 0,
    pop: h.pop !== undefined && h.pop !== '' ? parseFloat(h.pop) : null,
    precipMm: parseFloat(h.precip) || 0,
    pressureHpa: parseFloat(h.pressure) || 1013,
    cloudCover: h.cloud !== undefined && h.cloud !== '' ? parseFloat(h.cloud) : null,
    dewPoint: h.dew !== undefined && h.dew !== '' ? parseFloat(h.dew) : null,
    uvIndex: null,
  }));
  setCached(cacheKey, list);
  return list;
}

interface RawWeatherV1Daily {
  days?: Array<{
    forecastStartTime: string;
    astro?: {
      sunrise?: string;
      sunset?: string;
      moonrise?: string;
      moonset?: string;
      moonPhase?: string;
    };
    temperatureMax?: { value?: number };
    temperatureMin?: { value?: number };
    uvIndexMax?: number;
    daytime?: {
      condition?: { text?: string; code?: string };
      wind?: {
        direction?: { degree?: number; compass?: string };
        speed?: { value?: number; unit?: string };
        scale?: number | string;
      };
      precipitation?: { amount?: { value?: number }; probability?: number };
      humidity?: number;
    };
    nighttime?: {
      condition?: { text?: string; code?: string };
    };
  }>;
}

interface RawWeatherV7Daily {
  daily?: Array<{
    fxDate: string;
    sunrise?: string;
    sunset?: string;
    moonrise?: string;
    moonset?: string;
    moonPhase?: string;
    tempMax: string;
    tempMin: string;
    iconDay: string;
    textDay: string;
    iconNight: string;
    textNight: string;
    windDirDay: string;
    windScaleDay: string;
    windSpeedDay: string;
    humidity: string;
    precip: string;
    pressure: string;
    uvIndex: string;
  }>;
}

export async function qweatherFetchDaily(
  config: QWeatherConfig,
  lat: number,
  lon: number,
  days = 7,
  signal?: AbortSignal
): Promise<QWeatherDailyPoint[]> {
  const lat2 = fmtQwCoord(lat);
  const lon2 = fmtQwCoord(lon);
  const cacheKey = `${config.apiHost}:weather:daily:${lat2},${lon2}:${days}`;
  const cached = getCached<QWeatherDailyPoint[]>(cacheKey);
  if (cached) return cached;

  try {
    const v1 = await qwFetchJson<RawWeatherV1Daily>(
      config,
      `/weather/v1/daily/${lat2}/${lon2}?days=${days}&localTime=true&lang=zh`,
      signal
    );
    if (v1.days?.length) {
      const list: QWeatherDailyPoint[] = v1.days.map((d) => ({
        fxDate: (d.forecastStartTime || '').slice(0, 10),
        tempMax: Number((d.temperatureMax?.value ?? 0).toFixed(1)),
        tempMin: Number((d.temperatureMin?.value ?? 0).toFixed(1)),
        textDay: d.daytime?.condition?.text ?? '--',
        iconDay: d.daytime?.condition?.code ?? '100',
        textNight: d.nighttime?.condition?.text ?? d.daytime?.condition?.text ?? '--',
        iconNight: d.nighttime?.condition?.code ?? d.daytime?.condition?.code ?? '150',
        windDirDay: compassToZh(
          d.daytime?.wind?.direction?.compass,
          d.daytime?.wind?.direction?.degree
        ),
        windScaleDay:
          d.daytime?.wind?.scale !== undefined ? `${d.daytime.wind.scale}级` : '--',
        windSpeedDayKmh:
          d.daytime?.wind?.speed?.value !== undefined
            ? speedToKmh(d.daytime.wind.speed.value, d.daytime.wind.speed.unit)
            : null,
        humidity: ratioToPercent(d.daytime?.humidity),
        precipMm: d.daytime?.precipitation?.amount?.value ?? null,
        pop: ratioToPercent(d.daytime?.precipitation?.probability),
        pressureHpa: null,
        uvIndex: d.uvIndexMax ?? null,
        sunrise: d.astro?.sunrise?.slice(11, 16),
        sunset: d.astro?.sunset?.slice(11, 16),
        moonrise: d.astro?.moonrise?.slice(11, 16),
        moonset: d.astro?.moonset?.slice(11, 16),
        moonPhase: d.astro?.moonPhase
          ? MOON_PHASE_ZH[d.astro.moonPhase.toLowerCase()] ?? d.astro.moonPhase
          : undefined,
      }));
      setCached(cacheKey, list);
      return list;
    }
  } catch (err) {
    if ((err as Error)?.name === 'AbortError') throw err;
    if (err instanceof QWeatherError && (err.status === 401 || err.status === 402)) {
      throw err;
    }
  }

  const v7 = await qwFetchJson<RawWeatherV7Daily>(
    config,
    `/v7/weather/7d?location=${encodeURIComponent(`${lon2},${lat2}`)}&lang=zh`,
    signal
  );
  const list: QWeatherDailyPoint[] = (v7.daily ?? []).map((d) => ({
    fxDate: d.fxDate,
    tempMax: parseFloat(d.tempMax),
    tempMin: parseFloat(d.tempMin),
    textDay: d.textDay,
    iconDay: d.iconDay,
    textNight: d.textNight,
    iconNight: d.iconNight,
    windDirDay: d.windDirDay,
    windScaleDay: d.windScaleDay ? `${d.windScaleDay}级` : '--',
    windSpeedDayKmh: parseFloat(d.windSpeedDay) || null,
    humidity: parseFloat(d.humidity) || null,
    precipMm: parseFloat(d.precip) || 0,
    pop: null,
    pressureHpa: parseFloat(d.pressure) || null,
    uvIndex: parseFloat(d.uvIndex) || null,
    sunrise: d.sunrise,
    sunset: d.sunset,
    moonrise: d.moonrise,
    moonset: d.moonset,
    moonPhase: d.moonPhase,
  }));
  setCached(cacheKey, list);
  return list;
}

// ============================================================================
// 3. Minutely Precipitation (GET /v7/minutely/5m)
// ============================================================================

export async function qweatherFetchMinutely(
  config: QWeatherConfig,
  lat: number,
  lon: number,
  signal?: AbortSignal
): Promise<QWeatherMinutelyData | null> {
  const locParam = fmtQwLonLat(lon, lat);
  const cacheKey = `${config.apiHost}:minutely:${locParam}`;
  const cached = getCached<QWeatherMinutelyData | null>(cacheKey);
  if (cached !== null) return cached;

  const res = await qwFetchJson<{
    code?: string;
    updateTime?: string;
    summary?: string;
    fxLink?: string;
    minutely?: Array<{ fxTime: string; precip: string; type: string }>;
  }>(config, `/v7/minutely/5m?location=${encodeURIComponent(locParam)}&lang=zh`, signal);

  if (res.code === '204' || !res.minutely?.length) {
    return null;
  }

  const data: QWeatherMinutelyData = {
    updateTime: res.updateTime ?? '',
    summary: res.summary ?? '未来 2 小时分钟级降水预报',
    fxLink: res.fxLink,
    minutely: res.minutely.map((m) => ({
      fxTime: m.fxTime,
      precip: parseFloat(m.precip) || 0,
      type: m.type,
    })),
  };
  setCached(cacheKey, data);
  return data;
}

// ============================================================================
// 4. Weather Alert v1 (GET /weatheralert/v1/current/{latitude}/{longitude})
// ============================================================================

export async function qweatherFetchAlerts(
  config: QWeatherConfig,
  lat: number,
  lon: number,
  signal?: AbortSignal
): Promise<QWeatherAlertsData> {
  const lat2 = fmtQwCoord(lat);
  const lon2 = fmtQwCoord(lon);
  const cacheKey = `${config.apiHost}:alerts:${lat2},${lon2}`;
  const cached = getCached<QWeatherAlertsData>(cacheKey);
  if (cached) return cached;

  const res = await qwFetchJson<{
    metadata?: { zeroResult?: boolean; attributions?: string[] };
    alerts?: QWeatherAlertsData['alerts'];
  }>(config, `/weatheralert/v1/current/${lat2}/${lon2}?localTime=true&lang=zh`, signal);

  const data: QWeatherAlertsData = {
    zeroResult: Boolean(res.metadata?.zeroResult || !res.alerts?.length),
    alerts: res.alerts ?? [],
    attributions: res.metadata?.attributions,
  };
  setCached(cacheKey, data);
  return data;
}

// ============================================================================
// 5. Weather Life Indices (GET /v7/indices/{1d|3d}?type=0)
// ============================================================================

export async function qweatherFetchIndices(
  config: QWeatherConfig,
  lat: number,
  lon: number,
  days: '1d' | '3d' = '1d',
  signal?: AbortSignal
): Promise<QWeatherIndicesData> {
  const locParam = fmtQwLonLat(lon, lat);
  const cacheKey = `${config.apiHost}:indices:${days}:${locParam}`;
  const cached = getCached<QWeatherIndicesData>(cacheKey);
  if (cached) return cached;

  const res = await qwFetchJson<{
    code?: string;
    updateTime?: string;
    daily?: QWeatherIndicesData['daily'];
  }>(
    config,
    `/v7/indices/${days}?type=0&location=${encodeURIComponent(locParam)}&lang=zh`,
    signal
  );

  const data: QWeatherIndicesData = {
    updateTime: res.updateTime ?? '',
    days,
    daily: res.daily ?? [],
  };
  setCached(cacheKey, data);
  return data;
}

// ============================================================================
// 6. Air Quality v1 (current / hourly / daily)
// ============================================================================

export async function qweatherFetchAirQuality(
  config: QWeatherConfig,
  lat: number,
  lon: number,
  signal?: AbortSignal
): Promise<QWeatherAirQualityBundle> {
  const lat2 = fmtQwCoord(lat);
  const lon2 = fmtQwCoord(lon);
  const cacheKey = `${config.apiHost}:airquality:${lat2},${lon2}`;
  const cached = getCached<QWeatherAirQualityBundle>(cacheKey);
  if (cached) return cached;

  const [curRes, hourRes, dayRes] = await Promise.all([
    qwFetchJson<{
      indexes?: QWeatherAirCurrentData['indexes'];
      pollutants?: QWeatherAirCurrentData['pollutants'];
      stations?: QWeatherAirCurrentData['stations'];
    }>(config, `/airquality/v1/current/${lat2}/${lon2}?lang=zh`, signal).catch(() => null),
    qwFetchJson<{ hours?: QWeatherAirHourlyPoint[] }>(
      config,
      `/airquality/v1/hourly/${lat2}/${lon2}?localTime=true&lang=zh`,
      signal
    ).catch(() => null),
    qwFetchJson<{ days?: QWeatherAirDailyPoint[] }>(
      config,
      `/airquality/v1/daily/${lat2}/${lon2}?localTime=true&lang=zh`,
      signal
    ).catch(() => null),
  ]);

  const data: QWeatherAirQualityBundle = {
    current: curRes
      ? {
          indexes: curRes.indexes ?? [],
          pollutants: curRes.pollutants ?? [],
          stations: curRes.stations ?? [],
        }
      : null,
    hourly: hourRes?.hours ?? [],
    daily: dayRes?.days ?? [],
  };
  setCached(cacheKey, data);
  return data;
}

// ============================================================================
// 7. Astronomy: Sunrise/Sunset, Moon & Moon Phase, Solar Elevation Angle
// ============================================================================

function formatDateYmd(date: Date): string {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}${m}${d}`;
}

function formatLocalTzOffset(utcOffsetSeconds?: number): {
  dateStr: string;
  timeStr: string;
  tzParam: string;
} {
  const offsetSec =
    utcOffsetSeconds !== undefined ? utcOffsetSeconds : -new Date().getTimezoneOffset() * 60;
  const local = new Date(Date.now() + offsetSec * 1000);
  const y = local.getUTCFullYear();
  const m = String(local.getUTCMonth() + 1).padStart(2, '0');
  const d = String(local.getUTCDate()).padStart(2, '0');
  const hh = String(local.getUTCHours()).padStart(2, '0');
  const mm = String(local.getUTCMinutes()).padStart(2, '0');

  const sign = offsetSec >= 0 ? '' : '-';
  const absMin = Math.round(Math.abs(offsetSec) / 60);
  const tzH = String(Math.floor(absMin / 60)).padStart(2, '0');
  const tzM = String(absMin % 60).padStart(2, '0');
  return {
    dateStr: `${y}${m}${d}`,
    timeStr: `${hh}${mm}`,
    tzParam: `${sign}${tzH}${tzM}`,
  };
}

export async function qweatherFetchAstronomy(
  config: QWeatherConfig,
  lat: number,
  lon: number,
  options?: { elevationM?: number; utcOffsetSeconds?: number; signal?: AbortSignal }
): Promise<QWeatherAstronomyData> {
  const locParam = fmtQwLonLat(lon, lat);
  const { dateStr, timeStr, tzParam } = formatLocalTzOffset(options?.utcOffsetSeconds);
  const alt = Math.max(0, Math.round(options?.elevationM ?? 0));
  const cacheKey = `${config.apiHost}:astro:${locParam}:${dateStr}:${timeStr.slice(0, 3)}`;
  const cached = getCached<QWeatherAstronomyData>(cacheKey);
  if (cached) return cached;

  const [sunRes, moonRes, angleRes] = await Promise.all([
    qwFetchJson<{ sunrise?: string; sunset?: string }>(
      config,
      `/v7/astronomy/sun?location=${encodeURIComponent(locParam)}&date=${dateStr}`,
      options?.signal
    ).catch(() => null),
    qwFetchJson<{
      moonrise?: string;
      moonset?: string;
      moonPhase?: QWeatherAstronomyData['moonPhase'];
    }>(
      config,
      `/v7/astronomy/moon?location=${encodeURIComponent(locParam)}&date=${dateStr}&lang=zh`,
      options?.signal
    ).catch(() => null),
    qwFetchJson<{
      solarElevationAngle?: string;
      solarAzimuthAngle?: string;
      solarHour?: string;
      hourAngle?: string;
    }>(
      config,
      `/v7/astronomy/solar-elevation-angle?location=${encodeURIComponent(locParam)}&date=${dateStr}&time=${timeStr}&tz=${encodeURIComponent(tzParam)}&alt=${alt}`,
      options?.signal
    ).catch(() => null),
  ]);

  const solarAngle: QWeatherSolarAngleData | null =
    angleRes && angleRes.solarElevationAngle !== undefined
      ? {
          solarElevationAngle: parseFloat(angleRes.solarElevationAngle),
          solarAzimuthAngle: parseFloat(angleRes.solarAzimuthAngle ?? '0'),
          solarHour: angleRes.solarHour ?? '',
          hourAngle: parseFloat(angleRes.hourAngle ?? '0'),
        }
      : null;

  const data: QWeatherAstronomyData = {
    date: `${dateStr.slice(0, 4)}-${dateStr.slice(4, 6)}-${dateStr.slice(6, 8)}`,
    sunrise: sunRes?.sunrise,
    sunset: sunRes?.sunset,
    moonrise: moonRes?.moonrise,
    moonset: moonRes?.moonset,
    moonPhase: moonRes?.moonPhase ?? [],
    solarAngle,
  };
  setCached(cacheKey, data);
  return data;
}

// ============================================================================
// 8. Time Machine (GET /v7/historical/weather — past 1..10 days, requires LocationID)
// ============================================================================

export function getTimeMachineDateOptions(count = 10): { ymd: string; label: string; iso: string }[] {
  const list: { ymd: string; label: string; iso: string }[] = [];
  const now = new Date();
  for (let i = 1; i <= count; i++) {
    const d = new Date(now.getTime() - i * 86400000);
    const ymd = formatDateYmd(d);
    const iso = `${ymd.slice(0, 4)}-${ymd.slice(4, 6)}-${ymd.slice(6, 8)}`;
    const label = i === 1 ? `昨天 (${iso.slice(5)})` : i === 2 ? `前天 (${iso.slice(5)})` : iso.slice(5);
    list.push({ ymd, label, iso });
  }
  return list;
}

export async function qweatherFetchTimeMachine(
  config: QWeatherConfig,
  locationId: string,
  dateYmd: string,
  signal?: AbortSignal
): Promise<QWeatherTimeMachineData> {
  const cacheKey = `${config.apiHost}:timemachine:${locationId}:${dateYmd}`;
  const cached = getCached<QWeatherTimeMachineData>(cacheKey);
  if (cached) return cached;

  const res = await qwFetchJson<{
    code?: string;
    weatherDaily?: QWeatherTimeMachineData['weatherDaily'];
    weatherHourly?: QWeatherTimeMachineData['weatherHourly'];
  }>(
    config,
    `/v7/historical/weather?location=${encodeURIComponent(locationId)}&date=${encodeURIComponent(dateYmd)}&lang=zh`,
    signal
  );

  const data: QWeatherTimeMachineData = {
    date: `${dateYmd.slice(0, 4)}-${dateYmd.slice(4, 6)}-${dateYmd.slice(6, 8)}`,
    locationId,
    weatherDaily: res.weatherDaily ?? null,
    weatherHourly: res.weatherHourly ?? [],
  };
  setCached(cacheKey, data);
  return data;
}

// ============================================================================
// Weather Code -> WMO / Day-Night Mappers (for WeatherIcon & 3D Sky Engine)
// ============================================================================

export function isQWeatherNightCode(codeStr?: string | null): boolean {
  const n = parseInt(String(codeStr ?? '100'), 10);
  return (n >= 150 && n <= 153) || n === 350 || n === 351 || n === 456 || n === 457;
}

export function qweatherCodeToWmo(codeStr?: string | null): number {
  const n = parseInt(String(codeStr ?? '100'), 10);
  if (Number.isNaN(n)) return 0;
  if (n === 100 || n === 150) return 0; // 晴
  if (n === 102 || n === 152) return 1; // 少云
  if (n === 101 || n === 103 || n === 151 || n === 153) return 2; // 多云 / 晴间多云
  if (n === 104) return 3; // 阴
  if (n === 302 || n === 303) return 95; // 雷阵雨
  if (n === 304) return 96; // 雷阵雨伴冰雹
  if (n === 300 || n === 350) return 80; // 阵雨
  if (n === 301 || n === 351) return 81; // 强阵雨
  if (n === 309) return 51; // 毛毛雨
  if (n === 305 || n === 314 || n === 399) return 61; // 小雨
  if (n === 306 || n === 315) return 63; // 中雨
  if (n === 313) return 66; // 冻雨
  if (n >= 307 && n <= 318) return 65; // 大雨/暴雨
  if (n === 400 || n === 408 || n === 457 || n === 499) return 71; // 小雪
  if (n === 401 || n === 404 || n === 405 || n === 406 || n === 409 || n === 456) return 73; // 中雪/雨夹雪
  if (n === 402 || n === 403 || n === 407 || n === 410) return 75; // 大雪/暴雪
  if (n >= 500 && n <= 515) return 45; // 雾/霾/扬沙
  return 2;
}

/** Pure QWeather GeoAPI reverse geocode (zero Open-Meteo calls) */
export async function qweatherReverseGeocode(
  config: QWeatherConfig,
  lat: number,
  lon: number,
  signal?: AbortSignal
): Promise<LocationPoint> {
  try {
    const list = await qweatherCityLookup(config, fmtQwLonLat(lon, lat), {
      number: 1,
      signal,
    });
    if (list[0]) {
      return {
        ...mapQWeatherGeoToLocationPoint(list[0], 'qweather-city'),
        latitude: lat,
        longitude: lon,
      };
    }
  } catch {
    // fallback below
  }
  return {
    name: `坐标 ${lat.toFixed(2)}°, ${lon.toFixed(2)}°`,
    sublabel: '和风坐标观测点',
    latitude: lat,
    longitude: lon,
    source: 'qweather-city',
  };
}

// ============================================================================
// Connection Self-Test (for ApiKeysDrawer)
// ============================================================================

export async function testQWeatherConnection(
  config: QWeatherConfig
): Promise<{ ok: boolean; message: string; sampleCity?: string; authMode: 'JWT' | 'API Key' }> {
  const authMode = isJwtCredential(config.apiKey) ? 'JWT' : 'API Key';
  if (!normalizeQWeatherHost(config.apiHost)) {
    return { ok: false, message: '请填写和风控制台分配的专属 API Host（如 xxx.re.qweatherapi.com）', authMode };
  }
  if (!config.apiKey.trim()) {
    return { ok: false, message: '请填写 API Key 或 Ed25519 JWT 凭据', authMode };
  }
  try {
    const cities = await qweatherCityLookup(config, '116.41,39.92', { number: 1 });
    const first = cities[0];
    if (first) {
      return {
        ok: true,
        authMode,
        sampleCity: `${first.name} (${first.id})`,
        message: `连接成功（${authMode} 鉴权）· 已验证 GeoAPI 返回：${first.country} ${first.adm1} ${first.name} #${first.id}`,
      };
    }
    return {
      ok: true,
      authMode,
      message: `连接成功（${authMode} 鉴权）`,
    };
  } catch (err) {
    return {
      ok: false,
      authMode,
      message: err instanceof Error ? err.message : '连接验证失败，请检查 Host 与凭据',
    };
  }
}
