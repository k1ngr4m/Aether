import type {
  AirQualityResponse,
  CoreForecastResponse,
  FloodResponse,
  ForecastModelId,
  ForecastModelOption,
  FullWeatherBundle,
  HistoricalComparisonResponse,
  LocationPoint,
  MarineResponse,
  MultiModelResponse,
  PressureLevelPoint,
  PressureLevelsResponse,
  RainViewerData,
  SpatialGridData,
  SpatialGridPoint,
} from '../types/weather';

const PRESSURE_LEVELS = [1000, 925, 850, 700, 500, 300, 200];
const CACHE_TTL_MS = 10 * 60 * 1000; // 10 minutes SWR cache

export type WeatherModuleKey =
  | 'forecast'
  | 'airQuality'
  | 'pressureLevels'
  | 'multiModel'
  | 'marine'
  | 'flood'
  | 'historical';

export interface StreamProgressState {
  phase: 'idle' | 'core' | 'streaming';
  completed: number;
  total: number;
  pending: WeatherModuleKey[];
  targetName: string;
}

const bundleCache = new Map<string, { bundle: FullWeatherBundle; cachedAt: number }>();
const geocodeSearchCache = new Map<string, LocationPoint[]>();
const reverseGeocodeCache = new Map<string, LocationPoint>();

function coordCacheKey(lat: number, lon: number, modelId: ForecastModelId = 'best_match'): string {
  return `${lat.toFixed(2)},${lon.toFixed(2)}:${modelId}`;
}

export function getCachedWeatherBundle(
  lat: number,
  lon: number,
  modelId: ForecastModelId = 'best_match'
): {
  bundle: FullWeatherBundle;
  isFresh: boolean;
} | null {
  const hit = bundleCache.get(coordCacheKey(lat, lon, modelId));
  if (!hit) return null;
  return {
    bundle: hit.bundle,
    isFresh: Date.now() - hit.cachedAt < CACHE_TTL_MS,
  };
}

export function setCachedWeatherBundle(bundle: FullWeatherBundle): void {
  bundleCache.set(
    coordCacheKey(bundle.location.latitude, bundle.location.longitude, bundle.modelId),
    {
      bundle,
      cachedAt: Date.now(),
    }
  );
}

export const FORECAST_MODELS: ForecastModelOption[] = [
  {
    id: 'qweather',
    name: '和风气象 QWeather',
    shortName: '和风气象',
    agency: '和风天气官方免费引擎',
    resolution: '1–3 km 网格',
    horizonDays: 7,
    description: '全站切换为和风免费 API（实况/逐时/7日/5分降水/灾害预警/16项指数/多标AQI/天文/时光机）',
    color: '#10b981',
    badge: '和风',
  },
  {
    id: 'best_match',
    name: '自动择优融合',
    shortName: '自动择优',
    agency: 'Open-Meteo Best Match',
    resolution: '多源自适应',
    horizonDays: 16,
    description: '按经纬度自动匹配最高精度区域/全球模式，并无缝拼接至完整 16 天',
    color: '#38bdf8',
    badge: '零Key',
  },
  {
    id: 'ecmwf_ifs',
    name: 'ECMWF IFS HRES',
    shortName: 'ECMWF IFS',
    agency: '欧洲中期天气预报中心',
    resolution: '~9 km',
    horizonDays: 14,
    description: '全球公认综合精度领先的高分辨率物理数值预报模式',
    color: '#0ea5e9',
    badge: '高精',
  },
  {
    id: 'ecmwf_ifs025',
    name: 'ECMWF IFS 0.25°',
    shortName: 'IFS 0.25°',
    agency: '欧洲中期天气预报中心',
    resolution: '25 km',
    horizonDays: 15,
    description: 'ECMWF 0.25° 全球开源确定性模式，覆盖 15 天中期演变',
    color: '#0284c7',
  },
  {
    id: 'ecmwf_aifs025_single',
    name: 'ECMWF AIFS AI',
    shortName: 'ECMWF AIFS',
    agency: '欧洲中心 AI 气象大模型',
    resolution: '25 km',
    horizonDays: 15,
    description: '基于深度学习驱动的新一代全球人工智能天气预报系统',
    color: '#c084fc',
    badge: 'AI',
  },
  {
    id: 'gfs_seamless',
    name: 'NOAA GFS',
    shortName: 'NOAA GFS',
    agency: '美国国家海洋和大气管理局',
    resolution: '13–25 km',
    horizonDays: 16,
    description: '美国全球预报系统，单一模式即可提供完整 16 天连续预报',
    color: '#f59e0b',
    badge: '16天',
  },
  {
    id: 'cma_grapes_global',
    name: 'CMA GRAPES',
    shortName: 'CMA GRAPES',
    agency: '中国气象局地球系统数值预报中心',
    resolution: '15 km',
    horizonDays: 5,
    description: '中国气象局自主研发全球同化与预报系统，东亚区域针对性强',
    color: '#fb7185',
    badge: '中国',
  },
  {
    id: 'icon_seamless',
    name: 'DWD ICON',
    shortName: 'DWD ICON',
    agency: '德国气象局',
    resolution: '11 km',
    horizonDays: 7,
    description: '二十面体网格非静力大气模式，欧洲与短中期降水表现优异',
    color: '#34d399',
  },
  {
    id: 'jma_seamless',
    name: 'JMA GSM',
    shortName: 'JMA GSM',
    agency: '日本气象厅',
    resolution: '5–20 km',
    horizonDays: 10,
    description: '日本气象厅无缝拼接模式，对东亚及西太平洋天气系统刻画细致',
    color: '#f472b6',
  },
  {
    id: 'gem_seamless',
    name: 'CMC GEM',
    shortName: 'CMC GEM',
    agency: '加拿大气象中心',
    resolution: '15 km',
    horizonDays: 10,
    description: '加拿大全球环境多尺度数值预报模式，北美与中高纬表现稳健',
    color: '#a78bfa',
  },
];

export const QWEATHER_MODEL: ForecastModelOption = FORECAST_MODELS[0];

export const OPEN_METEO_MODELS: ForecastModelOption[] = FORECAST_MODELS.filter(
  (m) => m.id !== 'qweather'
);

export function isValidForecastModel(val: string | null | undefined): val is ForecastModelId {
  return Boolean(val && FORECAST_MODELS.some((m) => m.id === val));
}

export function getForecastModelMeta(modelId: ForecastModelId): ForecastModelOption {
  return FORECAST_MODELS.find((m) => m.id === modelId) ?? FORECAST_MODELS[1];
}

export const NWP_MODELS = [
  { id: 'ecmwf_ifs025', name: 'ECMWF IFS', agency: '欧洲中期天气预报中心', color: '#38bdf8' },
  { id: 'gfs_seamless', name: 'NOAA GFS', agency: '美国国家海洋和大气管理局', color: '#f59e0b' },
  { id: 'icon_seamless', name: 'DWD ICON', agency: '德国气象局', color: '#34d399' },
  { id: 'jma_seamless', name: 'JMA GSM', agency: '日本气象厅', color: '#f472b6' },
  { id: 'gem_seamless', name: 'CMC GEM', agency: '加拿大气象中心', color: '#a78bfa' },
];

async function fetchJson<T>(url: string, timeoutMs = 12000, externalSignal?: AbortSignal): Promise<T> {
  const controller = new AbortController();
  const onExternalAbort = () => controller.abort();
  if (externalSignal) {
    if (externalSignal.aborted) {
      throw new DOMException('Aborted', 'AbortError');
    }
    externalSignal.addEventListener('abort', onExternalAbort, { once: true });
  }
  const timer = window.setTimeout(() => controller.abort(), timeoutMs);
  try {
    const res = await fetch(url, { signal: controller.signal });
    if (!res.ok) {
      const txt = await res.text().catch(() => '');
      throw new Error(`HTTP ${res.status}: ${txt.slice(0, 180)}`);
    }
    return (await res.json()) as T;
  } finally {
    window.clearTimeout(timer);
    externalSignal?.removeEventListener('abort', onExternalAbort);
  }
}

export async function fetchCoreForecast(
  lat: number,
  lon: number,
  modelId: ForecastModelId = 'best_match',
  signal?: AbortSignal
): Promise<CoreForecastResponse> {
  const currentVars = [
    'temperature_2m',
    'relative_humidity_2m',
    'apparent_temperature',
    'is_day',
    'precipitation',
    'rain',
    'showers',
    'snowfall',
    'weather_code',
    'cloud_cover',
    'pressure_msl',
    'surface_pressure',
    'wind_speed_10m',
    'wind_direction_10m',
    'wind_gusts_10m',
  ].join(',');

  const minutely15Vars = [
    'temperature_2m',
    'relative_humidity_2m',
    'dew_point_2m',
    'apparent_temperature',
    'precipitation',
    'rain',
    'snowfall',
    'visibility',
    'wind_speed_10m',
    'wind_direction_10m',
    'wind_gusts_10m',
    'sunshine_duration',
    'shortwave_radiation',
    'direct_radiation',
    'diffuse_radiation',
    'lightning_potential',
    'cape',
    'weather_code',
    'is_day',
  ].join(',');

  const hourlyVars = [
    'temperature_2m',
    'relative_humidity_2m',
    'dew_point_2m',
    'apparent_temperature',
    'wet_bulb_temperature_2m',
    'vapour_pressure_deficit',
    'precipitation_probability',
    'precipitation',
    'rain',
    'showers',
    'snowfall',
    'snow_depth',
    'weather_code',
    'pressure_msl',
    'surface_pressure',
    'cloud_cover',
    'cloud_cover_low',
    'cloud_cover_mid',
    'cloud_cover_high',
    'visibility',
    'is_day',
    'wind_speed_10m',
    'wind_speed_80m',
    'wind_speed_120m',
    'wind_speed_180m',
    'wind_direction_10m',
    'wind_direction_80m',
    'wind_direction_120m',
    'wind_direction_180m',
    'wind_gusts_10m',
    'temperature_80m',
    'temperature_120m',
    'temperature_180m',
    'soil_temperature_0cm',
    'soil_temperature_6cm',
    'soil_temperature_18cm',
    'soil_temperature_54cm',
    'soil_moisture_0_to_1cm',
    'soil_moisture_1_to_3cm',
    'soil_moisture_3_to_9cm',
    'soil_moisture_9_to_27cm',
    'soil_moisture_27_to_81cm',
    'uv_index',
    'uv_index_clear_sky',
    'sunshine_duration',
    'shortwave_radiation',
    'direct_radiation',
    'diffuse_radiation',
    'direct_normal_irradiance',
    'global_tilted_irradiance',
    'terrestrial_radiation',
    'evapotranspiration',
    'et0_fao_evapotranspiration',
    'cape',
    'lifted_index',
    'convective_inhibition',
    'freezing_level_height',
    'boundary_layer_height',
    'total_column_integrated_water_vapour',
  ].join(',');

  const dailyVars = [
    'weather_code',
    'temperature_2m_max',
    'temperature_2m_min',
    'apparent_temperature_max',
    'apparent_temperature_min',
    'sunrise',
    'sunset',
    'daylight_duration',
    'sunshine_duration',
    'uv_index_max',
    'uv_index_clear_sky_max',
    'rain_sum',
    'showers_sum',
    'snowfall_sum',
    'precipitation_sum',
    'precipitation_hours',
    'precipitation_probability_max',
    'precipitation_probability_mean',
    'precipitation_probability_min',
    'wind_speed_10m_max',
    'wind_gusts_10m_max',
    'wind_direction_10m_dominant',
    'shortwave_radiation_sum',
    'et0_fao_evapotranspiration',
  ].join(',');

  const modelParam = modelId !== 'best_match' ? `&models=${encodeURIComponent(modelId)}` : '';
  const url =
    `https://api.open-meteo.com/v1/forecast?latitude=${lat.toFixed(5)}&longitude=${lon.toFixed(5)}` +
    `&current=${currentVars}` +
    `&minutely_15=${minutely15Vars}` +
    `&hourly=${hourlyVars}` +
    `&daily=${dailyVars}` +
    `&timezone=auto&forecast_days=16&forecast_minutely_15=96${modelParam}`;

  return fetchJson<CoreForecastResponse>(url, 14000, signal);
}

export async function fetchPressureLevels(
  lat: number,
  lon: number,
  signal?: AbortSignal
): Promise<PressureLevelsResponse | null> {
  try {
    const vars: string[] = [];
    for (const lvl of PRESSURE_LEVELS) {
      vars.push(
        `temperature_${lvl}hPa`,
        `relative_humidity_${lvl}hPa`,
        `cloud_cover_${lvl}hPa`,
        `wind_speed_${lvl}hPa`,
        `wind_direction_${lvl}hPa`,
        `geopotential_height_${lvl}hPa`
      );
    }
    const url =
      `https://api.open-meteo.com/v1/forecast?latitude=${lat.toFixed(5)}&longitude=${lon.toFixed(5)}` +
      `&hourly=${vars.join(',')}&timezone=auto&forecast_days=3`;

    const raw = await fetchJson<{
      utc_offset_seconds?: number;
      hourly: Record<string, (number | null)[]> & { time: string[] };
    }>(url, 12000, signal);

    const times = raw.hourly.time ?? [];
    // Compute local current hour prefix immediately using returned utc_offset_seconds
    const localMs = Date.now() + (raw.utc_offset_seconds ?? 0) * 1000;
    const targetHour = new Date(localMs).toISOString().slice(0, 13);
    const found = times.findIndex((t) => t.startsWith(targetHour));
    const currentIdx = found >= 0 ? found : 0;

    const currentProfile: PressureLevelPoint[] = PRESSURE_LEVELS.map((lvl) => ({
      levelHpa: lvl,
      altitudeM: raw.hourly[`geopotential_height_${lvl}hPa`]?.[currentIdx] ?? null,
      temperature: raw.hourly[`temperature_${lvl}hPa`]?.[currentIdx] ?? null,
      relativeHumidity: raw.hourly[`relative_humidity_${lvl}hPa`]?.[currentIdx] ?? null,
      cloudCover: raw.hourly[`cloud_cover_${lvl}hPa`]?.[currentIdx] ?? null,
      windSpeed: raw.hourly[`wind_speed_${lvl}hPa`]?.[currentIdx] ?? null,
      windDirection: raw.hourly[`wind_direction_${lvl}hPa`]?.[currentIdx] ?? null,
    }));

    return {
      time: times,
      levels: PRESSURE_LEVELS,
      hourly: raw.hourly,
      currentIndex: currentIdx,
      currentProfile,
    };
  } catch {
    return null;
  }
}

export async function fetchAirQuality(
  lat: number,
  lon: number,
  signal?: AbortSignal
): Promise<AirQualityResponse | null> {
  try {
    const currentVars = [
      'us_aqi',
      'european_aqi',
      'pm10',
      'pm2_5',
      'carbon_monoxide',
      'carbon_dioxide',
      'nitrogen_dioxide',
      'sulphur_dioxide',
      'ozone',
      'aerosol_optical_depth',
      'dust',
      'uv_index',
      'uv_index_clear_sky',
      'ammonia',
      'methane',
      'alder_pollen',
      'birch_pollen',
      'grass_pollen',
      'mugwort_pollen',
      'olive_pollen',
      'ragweed_pollen',
    ].join(',');

    const hourlyVars = [
      'us_aqi',
      'european_aqi',
      'pm2_5',
      'pm10',
      'ozone',
      'nitrogen_dioxide',
      'sulphur_dioxide',
      'carbon_monoxide',
      'dust',
      'aerosol_optical_depth',
    ].join(',');

    const url =
      `https://air-quality-api.open-meteo.com/v1/air-quality?latitude=${lat.toFixed(5)}&longitude=${lon.toFixed(5)}` +
      `&current=${currentVars}&hourly=${hourlyVars}&timezone=auto&forecast_days=5`;

    return await fetchJson<AirQualityResponse>(url, 12000, signal);
  } catch {
    return null;
  }
}

export async function fetchMarineWeather(
  lat: number,
  lon: number,
  signal?: AbortSignal
): Promise<MarineResponse | null> {
  try {
    const currentVars = [
      'wave_height',
      'wave_direction',
      'wave_period',
      'wind_wave_height',
      'wind_wave_direction',
      'wind_wave_period',
      'swell_wave_height',
      'swell_wave_direction',
      'swell_wave_period',
      'secondary_swell_wave_height',
      'ocean_current_velocity',
      'ocean_current_direction',
      'sea_surface_temperature',
      'sea_level_height_msl',
    ].join(',');

    const hourlyVars = [
      'wave_height',
      'wind_wave_height',
      'swell_wave_height',
      'wave_period',
      'wave_direction',
      'sea_surface_temperature',
      'sea_level_height_msl',
      'ocean_current_velocity',
    ].join(',');

    const dailyVars = [
      'wave_height_max',
      'wave_direction_dominant',
      'wave_period_max',
      'wind_wave_height_max',
      'swell_wave_height_max',
    ].join(',');

    const url =
      `https://marine-api.open-meteo.com/v1/marine?latitude=${lat.toFixed(5)}&longitude=${lon.toFixed(5)}` +
      `&current=${currentVars}&hourly=${hourlyVars}&daily=${dailyVars}&timezone=auto&forecast_days=5`;

    const raw = await fetchJson<Omit<MarineResponse, 'available'>>(url, 10000, signal);
    const hasWaveData =
      raw.current?.wave_height !== null && raw.current?.wave_height !== undefined;
    const hasSst =
      raw.current?.sea_surface_temperature !== null &&
      raw.current?.sea_surface_temperature !== undefined;

    return {
      ...raw,
      available: hasWaveData || hasSst,
    };
  } catch {
    return { available: false, latitude: lat, longitude: lon };
  }
}

export async function fetchFloodData(
  lat: number,
  lon: number,
  signal?: AbortSignal
): Promise<FloodResponse | null> {
  try {
    const url =
      `https://flood-api.open-meteo.com/v1/flood?latitude=${lat.toFixed(5)}&longitude=${lon.toFixed(5)}` +
      `&daily=river_discharge,river_discharge_mean,river_discharge_median,river_discharge_max,river_discharge_min,river_discharge_p25,river_discharge_p75` +
      `&past_days=7&forecast_days=30`;

    const raw = await fetchJson<{ daily?: FloodResponse['daily'] }>(url, 10000, signal);
    const hasValues = Boolean(raw.daily?.river_discharge?.some((v) => v !== null && v !== undefined));
    return { available: hasValues, daily: raw.daily };
  } catch {
    return { available: false };
  }
}

export async function fetchMultiModel(
  lat: number,
  lon: number,
  signal?: AbortSignal
): Promise<MultiModelResponse | null> {
  try {
    const modelIds = NWP_MODELS.map((m) => m.id).join(',');
    const url =
      `https://api.open-meteo.com/v1/forecast?latitude=${lat.toFixed(5)}&longitude=${lon.toFixed(5)}` +
      `&hourly=temperature_2m,precipitation,wind_speed_10m,pressure_msl` +
      `&models=${modelIds}&timezone=auto&forecast_days=5`;

    const raw = await fetchJson<{ hourly: Record<string, (number | null)[]> & { time: string[] } }>(
      url,
      12000,
      signal
    );
    return {
      time: raw.hourly.time ?? [],
      models: NWP_MODELS,
      hourly: raw.hourly,
    };
  } catch {
    return null;
  }
}

export async function fetchHistoricalComparison(
  lat: number,
  lon: number,
  signal?: AbortSignal
): Promise<HistoricalComparisonResponse | null> {
  try {
    // Compute 14-day window starting 1 year ago directly — zero dependency on coreForecast!
    const start = new Date();
    start.setUTCFullYear(start.getUTCFullYear() - 1);
    const end = new Date(start.getTime() + 13 * 86400000);
    const startDate = start.toISOString().slice(0, 10);
    const endDate = end.toISOString().slice(0, 10);

    const url =
      `https://archive-api.open-meteo.com/v1/archive?latitude=${lat.toFixed(5)}&longitude=${lon.toFixed(5)}` +
      `&start_date=${startDate}&end_date=${endDate}` +
      `&daily=temperature_2m_max,temperature_2m_min,precipitation_sum,wind_speed_10m_max&timezone=auto`;

    const raw = await fetchJson<{ daily?: HistoricalComparisonResponse['daily'] }>(url, 10000, signal);
    return {
      available: Boolean(raw.daily?.time?.length),
      yearAgoDates: raw.daily?.time ?? [],
      daily: raw.daily,
    };
  } catch {
    return { available: false, yearAgoDates: [] };
  }
}

export async function fetchRainViewerFrames(): Promise<RainViewerData | null> {
  try {
    const raw = await fetchJson<{
      host: string;
      radar?: { past?: { time: number; path: string }[]; nowcast?: { time: number; path: string }[] };
      satellite?: { infrared?: { time: number; path: string }[] };
    }>('https://api.rainviewer.com/public/weather-maps.json', 8000);

    const past = (raw.radar?.past ?? []).map((f) => ({ ...f, isNowcast: false }));
    const nowcast = (raw.radar?.nowcast ?? []).map((f) => ({ ...f, isNowcast: true }));
    const satellite = (raw.satellite?.infrared ?? []).map((f) => ({ ...f, isNowcast: false }));

    return {
      host: raw.host || 'https://tilecache.rainviewer.com',
      radarFrames: [...past, ...nowcast],
      satelliteFrames: satellite,
    };
  } catch {
    return null;
  }
}

export async function fetchSpatialWeatherGrid(
  bounds: { minLat: number; maxLat: number; minLon: number; maxLon: number },
  includeAqi = false,
  gridSize = 7,
  signal?: AbortSignal
): Promise<SpatialGridData | null> {
  try {
    const minLat = Math.max(-80, Math.min(80, bounds.minLat));
    const maxLat = Math.max(-80, Math.min(80, bounds.maxLat));
    const minLon = Math.max(-179.5, Math.min(179.5, bounds.minLon));
    const maxLon = Math.max(-179.5, Math.min(179.5, bounds.maxLon));

    if (maxLat - minLat < 0.05 || maxLon - minLon < 0.05) return null;

    const lats: number[] = [];
    const lons: number[] = [];
    const coordsMeta: { row: number; col: number; lat: number; lon: number }[] = [];

    for (let r = 0; r < gridSize; r++) {
      const lat = minLat + ((maxLat - minLat) * r) / (gridSize - 1);
      for (let c = 0; c < gridSize; c++) {
        const lon = minLon + ((maxLon - minLon) * c) / (gridSize - 1);
        lats.push(Number(lat.toFixed(3)));
        lons.push(Number(lon.toFixed(3)));
        coordsMeta.push({ row: r, col: c, lat, lon });
      }
    }

    const latStr = lats.join(',');
    const lonStr = lons.join(',');
    const weatherUrl =
      `https://api.open-meteo.com/v1/forecast?latitude=${latStr}&longitude=${lonStr}` +
      `&current=temperature_2m,relative_humidity_2m,precipitation,weather_code,cloud_cover,pressure_msl,wind_speed_10m,wind_direction_10m` +
      `&hourly=uv_index&forecast_days=1`;

    const aqiUrl = includeAqi
      ? `https://air-quality-api.open-meteo.com/v1/air-quality?latitude=${latStr}&longitude=${lonStr}&current=us_aqi`
      : null;

    const [weatherRes, aqiRes] = await Promise.all([
      fetchJson<
        Array<{
          current: {
            temperature_2m: number;
            relative_humidity_2m: number;
            precipitation: number;
            weather_code: number;
            cloud_cover: number;
            pressure_msl: number;
            wind_speed_10m: number;
            wind_direction_10m: number;
          };
          hourly?: { uv_index?: (number | null)[] };
        }>
      >(weatherUrl, 12000, signal),
      aqiUrl
        ? fetchJson<Array<{ current?: { us_aqi?: number | null } }>>(aqiUrl, 10000, signal).catch(
            () => null
          )
        : Promise.resolve(null),
    ]);

    const arr = Array.isArray(weatherRes) ? weatherRes : [weatherRes];
    const aqiArr = aqiRes ? (Array.isArray(aqiRes) ? aqiRes : [aqiRes]) : null;
    const currentHourUtc = new Date().getUTCHours();

    const points: SpatialGridPoint[] = coordsMeta.map((meta, idx) => {
      const item = arr[idx];
      const cur = item?.current;
      const windSpeed = cur?.wind_speed_10m ?? 0;
      const windDir = cur?.wind_direction_10m ?? 0;
      const rad = ((windDir + 180) * Math.PI) / 180;
      const u = windSpeed * Math.sin(rad);
      const v = windSpeed * Math.cos(rad);
      const uvArr = item?.hourly?.uv_index;
      const uv = uvArr?.[Math.min(currentHourUtc, (uvArr?.length ?? 1) - 1)] ?? 0;
      const aqi = aqiArr?.[idx]?.current?.us_aqi ?? null;

      return {
        lat: meta.lat,
        lon: meta.lon,
        row: meta.row,
        col: meta.col,
        temperature: cur?.temperature_2m ?? 0,
        windSpeed,
        windDir,
        u,
        v,
        pressure: cur?.pressure_msl ?? 1013.25,
        precipitation: cur?.precipitation ?? 0,
        clouds: cur?.cloud_cover ?? 0,
        humidity: cur?.relative_humidity_2m ?? 50,
        uv: uv ?? 0,
        aqi,
        weatherCode: cur?.weather_code ?? 0,
      };
    });

    return {
      rows: gridSize,
      cols: gridSize,
      minLat,
      maxLat,
      minLon,
      maxLon,
      points,
      fetchedAt: Date.now(),
    };
  } catch {
    return null;
  }
}

export async function searchLocations(query: string, signal?: AbortSignal): Promise<LocationPoint[]> {
  const q = query.trim();
  if (!q) return [];
  const cacheKey = q.toLowerCase();
  const cached = geocodeSearchCache.get(cacheKey);
  if (cached) return cached;

  try {
    const url = `https://geocoding-api.open-meteo.com/v1/search?name=${encodeURIComponent(q)}&count=8&language=zh&format=json`;
    const raw = await fetchJson<{
      results?: Array<{
        id: number;
        name: string;
        latitude: number;
        longitude: number;
        elevation?: number;
        country?: string;
        country_code?: string;
        admin1?: string;
        admin2?: string;
        timezone?: string;
        population?: number;
      }>;
    }>(url, 6000, signal);

    const mapped = (raw.results ?? []).map((r) => {
      const parts = [r.country, r.admin1, r.admin2].filter((p) => p && p !== r.name);
      return {
        id: String(r.id),
        name: r.name,
        sublabel: parts.join(' · ') || `${r.latitude.toFixed(3)}, ${r.longitude.toFixed(3)}`,
        country: r.country,
        countryCode: r.country_code,
        admin1: r.admin1,
        latitude: r.latitude,
        longitude: r.longitude,
        elevation: r.elevation,
        timezone: r.timezone,
        population: r.population,
      };
    });
    geocodeSearchCache.set(cacheKey, mapped);
    return mapped;
  } catch {
    return [];
  }
}

export async function reverseGeocode(
  lat: number,
  lon: number,
  signal?: AbortSignal
): Promise<LocationPoint> {
  const key = `${lat.toFixed(3)},${lon.toFixed(3)}`;
  const cached = reverseGeocodeCache.get(key);
  if (cached) return cached;

  try {
    const [bdc, photon, elevRes] = await Promise.all([
      fetchJson<{
        countryName?: string;
        countryCode?: string;
        principalSubdivision?: string;
        city?: string;
        locality?: string;
        localityInfo?: {
          informative?: Array<{ name?: string; description?: string }>;
        };
      }>(
        `https://api.bigdatacloud.net/data/reverse-geocode-client?latitude=${lat.toFixed(5)}&longitude=${lon.toFixed(5)}&localityLanguage=zh-Hans`,
        4000,
        signal
      ).catch(() => null),
      fetchJson<{
        features?: Array<{
          properties?: {
            name?: string;
            city?: string;
            district?: string;
            county?: string;
            state?: string;
            country?: string;
            countrycode?: string;
          };
        }>;
      }>(`https://photon.komoot.io/reverse?lon=${lon.toFixed(5)}&lat=${lat.toFixed(5)}`, 4000, signal).catch(
        () => null
      ),
      fetchJson<{ elevation?: number[] }>(
        `https://api.open-meteo.com/v1/elevation?latitude=${lat.toFixed(5)}&longitude=${lon.toFixed(5)}`,
        4000,
        signal
      ).catch(() => null),
    ]);

    const elevation = elevRes?.elevation?.[0];

    // 1. Prefer BigDataCloud (fast, CORS-friendly, accurate Chinese administrative names)
    if (bdc) {
      const country = bdc.countryName === '中华人民共和国' ? '中国' : bdc.countryName;
      const primary =
        bdc.locality ||
        bdc.city ||
        bdc.principalSubdivision ||
        bdc.localityInfo?.informative?.find((item) => item.name)?.name;
      if (primary) {
        const secondaryParts = [country, bdc.principalSubdivision, bdc.city].filter(
          (v, i, a): v is string => Boolean(v) && v !== primary && a.indexOf(v) === i
        );
        const result: LocationPoint = {
          name: primary,
          sublabel: secondaryParts.join(' · ') || '自定义坐标点',
          country,
          countryCode: bdc.countryCode,
          admin1: bdc.principalSubdivision,
          latitude: lat,
          longitude: lon,
          elevation,
        };
        if (!signal?.aborted) reverseGeocodeCache.set(key, result);
        return result;
      }
    }

    // 2. Fallback to Photon (OpenStreetMap)
    const props = photon?.features?.[0]?.properties;
    if (props) {
      const primary = props.district || props.city || props.county || props.name || props.state;
      const secondaryParts = [props.country, props.state, props.city].filter(
        (v, i, a) => v && v !== primary && a.indexOf(v) === i
      );
      if (primary) {
        const result: LocationPoint = {
          name: primary,
          sublabel: secondaryParts.join(' · ') || '自定义坐标点',
          country: props.country,
          countryCode: props.countrycode,
          admin1: props.state,
          latitude: lat,
          longitude: lon,
          elevation,
        };
        if (!signal?.aborted) reverseGeocodeCache.set(key, result);
        return result;
      }
    }

    const fallback: LocationPoint = {
      name: `观测点 ${lat.toFixed(3)}°, ${lon.toFixed(3)}°`,
      sublabel: '海洋或无人区精确经纬度坐标',
      latitude: lat,
      longitude: lon,
      elevation,
    };
    if (!signal?.aborted) reverseGeocodeCache.set(key, fallback);
    return fallback;
  } catch {
    return {
      name: `观测点 ${lat.toFixed(3)}°, ${lon.toFixed(3)}°`,
      sublabel: '自定义精确坐标',
      latitude: lat,
      longitude: lon,
    };
  }
}

/**
 * Progressive Streaming Weather Engine:
 * 1. Fires ALL 7 Open-Meteo endpoints in parallel at t=0ms (zero waterfall!).
 * 2. Emits immediately as soon as Core Forecast resolves (~200-400ms) so Hero/15m/Hourly/16d paint right away.
 * 3. Streams Air Quality, Pressure Levels, Multi-Model, Marine, Flood, and Historical Archive incrementally.
 * 4. Caches completed bundles for 10 minutes (0ms instant switch on revisit).
 */
export async function streamWeatherBundle(
  location: LocationPoint,
  callbacks: {
    onProgress: (state: StreamProgressState) => void;
    onBundleUpdate: (bundle: FullWeatherBundle) => void;
  },
  modelId: ForecastModelId = 'best_match',
  signal?: AbortSignal
): Promise<FullWeatherBundle> {
  const { latitude: lat, longitude: lon } = location;
  const pendingSet = new Set<WeatherModuleKey>([
    'forecast',
    'airQuality',
    'pressureLevels',
    'multiModel',
    'marine',
    'flood',
    'historical',
  ]);
  const total = pendingSet.size;

  const emitProgress = (phase: StreamProgressState['phase']) => {
    if (signal?.aborted) return;
    callbacks.onProgress({
      phase,
      completed: total - pendingSet.size,
      total,
      pending: Array.from(pendingSet),
      targetName: location.name,
    });
  };

  emitProgress('core');

  // Fire ALL 7 endpoints simultaneously at t = 0ms!
  const corePromise = fetchCoreForecast(lat, lon, modelId, signal);
  const aqPromise = fetchAirQuality(lat, lon, signal);
  const plPromise = fetchPressureLevels(lat, lon, signal);
  const mmPromise = fetchMultiModel(lat, lon, signal);
  const marinePromise = fetchMarineWeather(lat, lon, signal);
  const floodPromise = fetchFloodData(lat, lon, signal);
  const histPromise = fetchHistoricalComparison(lat, lon, signal);

  // Stage 1: Wait ONLY for core forecast so UI updates immediately
  const forecast = await corePromise;
  if (signal?.aborted) throw new DOMException('Aborted', 'AbortError');

  pendingSet.delete('forecast');

  let currentBundle: FullWeatherBundle = {
    location: {
      ...location,
      elevation: forecast.elevation ?? location.elevation,
      timezone: forecast.timezone ?? location.timezone,
    },
    modelId,
    forecast,
    pressureLevels: null,
    airQuality: null,
    marine: null,
    flood: null,
    multiModel: null,
    historical: null,
    fetchedAt: Date.now(),
  };

  callbacks.onBundleUpdate(currentBundle);
  emitProgress('streaming');

  // Stage 2: Stream every secondary module independently as each resolves
  const attachModule = <K extends keyof FullWeatherBundle>(
    moduleKey: WeatherModuleKey,
    field: K,
    promise: Promise<FullWeatherBundle[K]>
  ) =>
    promise
      .then((data) => {
        if (signal?.aborted) return;
        pendingSet.delete(moduleKey);
        currentBundle = {
          ...currentBundle,
          [field]: data,
          fetchedAt: Date.now(),
        };
        callbacks.onBundleUpdate(currentBundle);
        emitProgress(pendingSet.size === 0 ? 'idle' : 'streaming');
      })
      .catch(() => {
        if (signal?.aborted) return;
        pendingSet.delete(moduleKey);
        emitProgress(pendingSet.size === 0 ? 'idle' : 'streaming');
      });

  await Promise.all([
    attachModule('airQuality', 'airQuality', aqPromise),
    attachModule('pressureLevels', 'pressureLevels', plPromise),
    attachModule('multiModel', 'multiModel', mmPromise),
    attachModule('marine', 'marine', marinePromise),
    attachModule('flood', 'flood', floodPromise),
    attachModule('historical', 'historical', histPromise),
  ]);

  if (!signal?.aborted) {
    bundleCache.set(coordCacheKey(lat, lon, modelId), {
      bundle: currentBundle,
      cachedAt: Date.now(),
    });
  }

  return currentBundle;
}
