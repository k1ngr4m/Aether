import React, { Suspense, lazy, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { WarningCircle, Code, Key, ArrowClockwise } from '@phosphor-icons/react';
import type {
  ExternalApiKeys,
  ForecastModelId,
  FullWeatherBundle,
  LocationPoint,
  SceneOverride,
  UnitSettings,
} from './types/weather';
import type { QWeatherConfig, QWeatherLocationData } from './types/qweather';
import {
  clearQWeatherCache,
  fmtQwCoord,
  fmtQwLonLat,
  isQWeatherConfigured,
  qweatherCityLookup,
  qweatherFetchAirQuality,
  qweatherFetchAlerts,
  qweatherFetchAstronomy,
  qweatherFetchDaily,
  qweatherFetchHourly,
  qweatherFetchIndices,
  qweatherFetchMinutely,
  qweatherFetchNow,
  qweatherPoiRange,
} from './services/qweather';
import {
  fetchCoreForecast,
  getCachedWeatherBundle,
  getForecastModelMeta,
  isValidForecastModel,
  reverseGeocode,
  setCachedWeatherBundle,
  streamWeatherBundle,
  type StreamProgressState,
} from './services/openMeteo';
import { FEATURED_LOCATIONS, resolveEffectiveScene } from './utils/weatherMeta';
import { WeatherSky3D } from './components/three/WeatherSky3D';
import { TopControlIsland } from './components/nav/TopControlIsland';
import { HeroObservatory } from './components/sections/HeroObservatory';
import { ForecastExplorer } from './components/sections/ForecastExplorer';
import { TransitionLoader } from './components/common/TransitionLoader';

const WeatherMapDeck = lazy(() =>
  import('./components/map/WeatherMapDeck').then((m) => ({ default: m.WeatherMapDeck }))
);
const UpperAirAndModels = lazy(() =>
  import('./components/sections/UpperAirAndModels').then((m) => ({ default: m.UpperAirAndModels }))
);
const EnvironmentHydroDeck = lazy(() =>
  import('./components/sections/EnvironmentHydroDeck').then((m) => ({
    default: m.EnvironmentHydroDeck,
  }))
);
const QWeatherObservatoryDeck = lazy(() =>
  import('./components/sections/QWeatherObservatoryDeck').then((m) => ({
    default: m.QWeatherObservatoryDeck,
  }))
);
const ApiKeysDrawer = lazy(() =>
  import('./components/modals/ApiKeysDrawer').then((m) => ({ default: m.ApiKeysDrawer }))
);
const RawTelemetryModal = lazy(() =>
  import('./components/modals/RawTelemetryModal').then((m) => ({ default: m.RawTelemetryModal }))
);

const STORAGE_KEYS = {
  favorites: 'aether_weather_favorites_v1',
  history: 'aether_weather_history_v1',
  units: 'aether_weather_units_v1',
  apiKeys: 'aether_weather_apikeys_v1',
  lastLocation: 'aether_weather_last_loc_v1',
  forecastModel: 'aether_weather_model_v1',
};

const DEFAULT_UNITS: UnitSettings = {
  temp: 'C',
  wind: 'kmh',
  pressure: 'hPa',
  precip: 'mm',
};

const DEFAULT_API_KEYS: ExternalApiKeys = {
  openWeatherMap: '',
  mapbox: '',
  qweather: '',
  qweatherHost: '',
  waqi: '',
};

const IDLE_PROGRESS: StreamProgressState = {
  phase: 'idle',
  completed: 0,
  total: 7,
  pending: [],
  targetName: '',
};

function loadJson<T>(key: string, fallback: T): T {
  try {
    const raw = window.localStorage.getItem(key);
    if (!raw) return fallback;
    return { ...fallback, ...JSON.parse(raw) };
  } catch {
    return fallback;
  }
}

function loadArray<T>(key: string, fallback: T[]): T[] {
  try {
    const raw = window.localStorage.getItem(key);
    if (!raw) return fallback;
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : fallback;
  } catch {
    return fallback;
  }
}

function getInitialLocation(): LocationPoint {
  const params = new URLSearchParams(window.location.search);
  const latStr = params.get('lat');
  const lonStr = params.get('lon');
  if (latStr && lonStr) {
    const lat = parseFloat(latStr);
    const lon = parseFloat(lonStr);
    if (!Number.isNaN(lat) && !Number.isNaN(lon) && Math.abs(lat) <= 90 && Math.abs(lon) <= 180) {
      return {
        name: params.get('name') || `坐标 ${lat.toFixed(3)}°, ${lon.toFixed(3)}°`,
        sublabel: '自定义坐标观测点',
        latitude: lat,
        longitude: lon,
      };
    }
  }
  const saved = loadJson<LocationPoint | null>(STORAGE_KEYS.lastLocation, null as unknown as LocationPoint);
  if (saved && typeof saved.latitude === 'number' && typeof saved.longitude === 'number') {
    return saved;
  }
  return FEATURED_LOCATIONS[0];
}

function getInitialForecastModel(): ForecastModelId {
  try {
    const params = new URLSearchParams(window.location.search);
    const fromUrl = params.get('model');
    if (isValidForecastModel(fromUrl)) return fromUrl;
    const saved = window.localStorage.getItem(STORAGE_KEYS.forecastModel);
    if (isValidForecastModel(saved)) return saved;
  } catch {
    // ignore storage/url errors
  }
  return 'best_match';
}

function isPlaceholderLocation(loc: LocationPoint): boolean {
  return (
    loc.name.startsWith('坐标 ') ||
    loc.sublabel === '正在解析地名与高程...' ||
    loc.sublabel === '自定义坐标观测点'
  );
}

function isSameCoords(a: { latitude: number; longitude: number }, b: { latitude: number; longitude: number }): boolean {
  return Math.abs(a.latitude - b.latitude) < 0.002 && Math.abs(a.longitude - b.longitude) < 0.002;
}

function persistLocationUrl(loc: LocationPoint, modelId: ForecastModelId) {
  try {
    if (!isPlaceholderLocation(loc)) {
      window.localStorage.setItem(STORAGE_KEYS.lastLocation, JSON.stringify(loc));
    }
    const url = new URL(window.location.href);
    url.searchParams.set('lat', loc.latitude.toFixed(4));
    url.searchParams.set('lon', loc.longitude.toFixed(4));
    url.searchParams.set('name', loc.name);
    if (modelId !== 'best_match') {
      url.searchParams.set('model', modelId);
    } else {
      url.searchParams.delete('model');
    }
    window.history.replaceState({}, '', url.toString());
  } catch {
    // ignore storage/history errors
  }
}

export function App() {
  const [location, setLocation] = useState<LocationPoint>(getInitialLocation);
  const [bundle, setBundle] = useState<FullWeatherBundle | null>(null);
  const [streamProgress, setStreamProgress] = useState<StreamProgressState>(IDLE_PROGRESS);
  const [error, setError] = useState<string | null>(null);
  const [toast, setToast] = useState<string | null>(null);

  const [favorites, setFavorites] = useState<LocationPoint[]>(() =>
    loadArray<LocationPoint>(STORAGE_KEYS.favorites, [])
  );
  const [searchHistory, setSearchHistory] = useState<LocationPoint[]>(() =>
    loadArray<LocationPoint>(STORAGE_KEYS.history, [])
  );
  const [units, setUnits] = useState<UnitSettings>(() =>
    loadJson<UnitSettings>(STORAGE_KEYS.units, DEFAULT_UNITS)
  );
  const [apiKeys, setApiKeys] = useState<ExternalApiKeys>(() =>
    loadJson<ExternalApiKeys>(STORAGE_KEYS.apiKeys, DEFAULT_API_KEYS)
  );
  const [forecastModel, setForecastModel] = useState<ForecastModelId>(getInitialForecastModel);
  const [sceneOverride, setSceneOverride] = useState<SceneOverride>('auto');

  const [apiDrawerOpen, setApiDrawerOpen] = useState(false);
  const [rawModalOpen, setRawModalOpen] = useState(false);

  // QWeather Free API State
  const [qweatherData, setQweatherData] = useState<QWeatherLocationData | null>(null);
  const [qweatherLoading, setQweatherLoading] = useState<Record<string, boolean>>({});
  const [qweatherRefreshTick, setQweatherRefreshTick] = useState(0);
  const qweatherAbortRef = useRef<AbortController | null>(null);
  const qweatherDataRef = useRef<QWeatherLocationData | null>(null);
  qweatherDataRef.current = qweatherData;

  const qweatherConfig = useMemo<QWeatherConfig>(
    () => ({
      apiKey: apiKeys.qweather,
      apiHost: apiKeys.qweatherHost,
    }),
    [apiKeys.qweather, apiKeys.qweatherHost]
  );

  const activeAbortRef = useRef<AbortController | null>(null);
  const resolvedLocationRef = useRef<LocationPoint | null>(null);
  const forecastModelRef = useRef<ForecastModelId>(forecastModel);
  forecastModelRef.current = forecastModel;

  const recordHistory = useCallback((loc: LocationPoint) => {
    setSearchHistory((prev) => {
      const filtered = prev.filter(
        (h) =>
          !(
            Math.abs(h.latitude - loc.latitude) < 0.02 &&
            Math.abs(h.longitude - loc.longitude) < 0.02
          )
      );
      const next = [loc, ...filtered].slice(0, 8);
      try {
        window.localStorage.setItem(STORAGE_KEYS.history, JSON.stringify(next));
      } catch {
        // ignore storage quota errors
      }
      return next;
    });
  }, []);

  const handleRemoveHistoryItem = useCallback((loc: LocationPoint) => {
    setSearchHistory((prev) => {
      const next = prev.filter(
        (h) =>
          !(
            Math.abs(h.latitude - loc.latitude) < 0.02 &&
            Math.abs(h.longitude - loc.longitude) < 0.02
          )
      );
      try {
        window.localStorage.setItem(STORAGE_KEYS.history, JSON.stringify(next));
      } catch {
        // ignore
      }
      return next;
    });
  }, []);

  const handleClearHistory = useCallback(() => {
    setSearchHistory([]);
    try {
      window.localStorage.removeItem(STORAGE_KEYS.history);
    } catch {
      // ignore
    }
  }, []);

  const showToast = useCallback((msg: string) => {
    setToast(msg);
    window.setTimeout(() => {
      setToast((cur) => (cur === msg ? null : cur));
    }, 3000);
  }, []);

  const loadWeatherForLocation = useCallback(
    async (
      loc: LocationPoint,
      options?: { forceRefresh?: boolean; modelId?: ForecastModelId }
    ) => {
      const targetModel = options?.modelId ?? forecastModelRef.current;

      // Cancel any previous in-flight location switch immediately
      activeAbortRef.current?.abort();
      const controller = new AbortController();
      activeAbortRef.current = controller;

      if (!isPlaceholderLocation(loc)) {
        resolvedLocationRef.current = loc;
      } else if (resolvedLocationRef.current && !isSameCoords(resolvedLocationRef.current, loc)) {
        resolvedLocationRef.current = null;
      }

      setError(null);
      setLocation(loc);

      // Instant 0ms SWR Cache Hit!
      if (!options?.forceRefresh) {
        const cached = getCachedWeatherBundle(loc.latitude, loc.longitude, targetModel);
        if (cached) {
          const preferCachedName =
            isPlaceholderLocation(loc) && !isPlaceholderLocation(cached.bundle.location);
          const mergedLoc: LocationPoint = {
            ...cached.bundle.location,
            name: preferCachedName ? cached.bundle.location.name : loc.name || cached.bundle.location.name,
            sublabel: preferCachedName
              ? cached.bundle.location.sublabel
              : loc.sublabel || cached.bundle.location.sublabel,
          };
          if (!isPlaceholderLocation(mergedLoc)) {
            resolvedLocationRef.current = mergedLoc;
          }
          setBundle({ ...cached.bundle, location: mergedLoc });
          setLocation(mergedLoc);
          persistLocationUrl(mergedLoc, targetModel);
          if (cached.isFresh) {
            setStreamProgress(IDLE_PROGRESS);
            return;
          }
        }
      }

      try {
        await streamWeatherBundle(
          loc,
          {
            onProgress: (p) => {
              if (!controller.signal.aborted) {
                setStreamProgress(p);
              }
            },
            onBundleUpdate: (partial) => {
              if (controller.signal.aborted) return;
              // Always prefer a concurrently resolved reverse-geocoded place name over a placeholder
              const resolved = resolvedLocationRef.current;
              const latestLoc: LocationPoint =
                resolved &&
                isSameCoords(resolved, partial.location) &&
                !isPlaceholderLocation(resolved) &&
                isPlaceholderLocation(partial.location)
                  ? {
                      ...resolved,
                      elevation: partial.location.elevation ?? resolved.elevation,
                      timezone: partial.location.timezone ?? resolved.timezone,
                    }
                  : partial.location;

              setBundle({ ...partial, location: latestLoc });
              setLocation(latestLoc);
              persistLocationUrl(latestLoc, targetModel);
            },
          },
          targetModel,
          controller.signal
        );
      } catch (err) {
        if ((err as Error)?.name === 'AbortError') return;
        setStreamProgress(IDLE_PROGRESS);
        setError(err instanceof Error ? err.message : '气象接口请求失败，请检查网络或稍后重试');
      }
    },
    []
  );

  // Fire weather streaming AND reverse geocoding in parallel (zero waterfall!)
  const handleSelectCoordinates = useCallback(
    (lat: number, lon: number) => {
      resolvedLocationRef.current = null;
      const placeholderLoc: LocationPoint = {
        name: `坐标 ${lat.toFixed(3)}°, ${lon.toFixed(3)}°`,
        sublabel: '正在解析地名与高程...',
        latitude: lat,
        longitude: lon,
      };
      loadWeatherForLocation(placeholderLoc);
      const signal = activeAbortRef.current?.signal;

      reverseGeocode(lat, lon, signal).then((resolved) => {
        if (signal?.aborted) return;
        resolvedLocationRef.current = resolved;
        recordHistory(resolved);
        setLocation((cur) => {
          if (!isSameCoords(cur, { latitude: lat, longitude: lon })) {
            return cur;
          }
          const enriched: LocationPoint = {
            ...resolved,
            elevation: cur.elevation ?? resolved.elevation,
            timezone: cur.timezone ?? resolved.timezone,
          };
          resolvedLocationRef.current = enriched;
          persistLocationUrl(enriched, forecastModelRef.current);
          return enriched;
        });
        setBundle((prev) => {
          if (!prev) return prev;
          if (!isSameCoords(prev.location, { latitude: lat, longitude: lon })) {
            return prev;
          }
          const enriched: LocationPoint = {
            ...resolved,
            elevation: prev.location.elevation ?? resolved.elevation,
            timezone: prev.location.timezone ?? resolved.timezone,
          };
          resolvedLocationRef.current = enriched;
          return {
            ...prev,
            location: enriched,
          };
        });
      });
    },
    [loadWeatherForLocation, recordHistory]
  );

  useEffect(() => {
    if (isPlaceholderLocation(location)) {
      handleSelectCoordinates(location.latitude, location.longitude);
    } else {
      loadWeatherForLocation(location);
    }
    return () => {
      activeAbortRef.current?.abort();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const handleSelectLocation = useCallback(
    (loc: LocationPoint) => {
      recordHistory(loc);
      loadWeatherForLocation(loc);
    },
    [loadWeatherForLocation, recordHistory]
  );

  const handleLocateMe = useCallback(() => {
    if (!navigator.geolocation) {
      showToast('当前浏览器不支持 GPS 地理定位');
      return;
    }
    showToast('正在获取当前设备的精确经纬度...');
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        const lat = Number(pos.coords.latitude.toFixed(5));
        const lon = Number(pos.coords.longitude.toFixed(5));
        handleSelectCoordinates(lat, lon);
      },
      () => {
        showToast('未能获取浏览器定位权限，你可在搜索框输入城市或直接点击地图选点');
      },
      { enableHighAccuracy: true, timeout: 8000 }
    );
  }, [handleSelectCoordinates, showToast]);

  const isFavorite = useMemo(
    () =>
      favorites.some(
        (f) =>
          Math.abs(f.latitude - location.latitude) < 0.02 &&
          Math.abs(f.longitude - location.longitude) < 0.02
      ),
    [favorites, location]
  );

  const handleToggleFavorite = useCallback(() => {
    setFavorites((prev) => {
      const exists = prev.some(
        (f) =>
          Math.abs(f.latitude - location.latitude) < 0.02 &&
          Math.abs(f.longitude - location.longitude) < 0.02
      );
      const next = exists
        ? prev.filter(
            (f) =>
              !(
                Math.abs(f.latitude - location.latitude) < 0.02 &&
                Math.abs(f.longitude - location.longitude) < 0.02
              )
          )
        : [location, ...prev].slice(0, 12);
      window.localStorage.setItem(STORAGE_KEYS.favorites, JSON.stringify(next));
      return next;
    });
  }, [location]);

  const handleSaveUnits = useCallback((next: UnitSettings) => {
    setUnits(next);
    window.localStorage.setItem(STORAGE_KEYS.units, JSON.stringify(next));
  }, []);

  const handleChangeModel = useCallback(
    async (nextModel: ForecastModelId) => {
      if (nextModel === forecastModelRef.current) return;
      forecastModelRef.current = nextModel;
      setForecastModel(nextModel);
      try {
        window.localStorage.setItem(STORAGE_KEYS.forecastModel, nextModel);
      } catch {
        // ignore storage errors
      }
      persistLocationUrl(location, nextModel);

      const meta = getForecastModelMeta(nextModel);

      // 0ms instant switch when cached for this location + model
      const cached = getCachedWeatherBundle(location.latitude, location.longitude, nextModel);
      if (cached && cached.isFresh) {
        setError(null);
        setBundle({ ...cached.bundle, location });
        setStreamProgress(IDLE_PROGRESS);
        showToast(`已切换气象模型：${meta.name}`);
        return;
      }

      // Fast path: if secondary modules for this location are already loaded, only refetch core forecast
      if (bundle && isSameCoords(bundle.location, location) && streamProgress.phase === 'idle') {
        activeAbortRef.current?.abort();
        const controller = new AbortController();
        activeAbortRef.current = controller;
        setError(null);
        setStreamProgress({
          phase: 'core',
          completed: 0,
          total: 1,
          pending: ['forecast'],
          targetName: `${location.name} · ${meta.shortName}`,
        });

        try {
          const nextForecast = await fetchCoreForecast(
            location.latitude,
            location.longitude,
            nextModel,
            controller.signal
          );
          if (controller.signal.aborted) return;
          const nextBundle: FullWeatherBundle = {
            ...bundle,
            location: {
              ...location,
              elevation: nextForecast.elevation ?? location.elevation,
              timezone: nextForecast.timezone ?? location.timezone,
            },
            modelId: nextModel,
            forecast: nextForecast,
            fetchedAt: Date.now(),
          };
          setCachedWeatherBundle(nextBundle);
          setBundle(nextBundle);
          setStreamProgress(IDLE_PROGRESS);
          showToast(`已切换气象模型：${meta.name}`);
        } catch (err) {
          if ((err as Error)?.name === 'AbortError') return;
          setStreamProgress(IDLE_PROGRESS);
          setError(err instanceof Error ? err.message : '气象模型切换失败，请稍后重试');
        }
        return;
      }

      // Fallback: full streaming fetch if location data isn't settled yet
      loadWeatherForLocation(location, { modelId: nextModel });
      showToast(`正在切换气象模型：${meta.name}`);
    },
    [bundle, loadWeatherForLocation, location, showToast, streamProgress.phase]
  );

  const handleSaveApiKeys = useCallback((next: ExternalApiKeys) => {
    setApiKeys(next);
    window.localStorage.setItem(STORAGE_KEYS.apiKeys, JSON.stringify(next));
    clearQWeatherCache();
  }, []);

  // QWeather Core Streaming Effect (fires when QWeather Host + Key configured & location changes)
  const qwCoordKey = `${fmtQwCoord(location.latitude)},${fmtQwCoord(location.longitude)}`;

  useEffect(() => {
    if (!isQWeatherConfigured(qweatherConfig)) {
      qweatherAbortRef.current?.abort();
      setQweatherData(null);
      setQweatherLoading({});
      return;
    }

    qweatherAbortRef.current?.abort();
    const controller = new AbortController();
    qweatherAbortRef.current = controller;

    const lat = location.latitude;
    const lon = location.longitude;

    setQweatherLoading({ core: true });
    setQweatherData({
      coordKey: qwCoordKey,
      geoLocation: null,
      now: null,
      hourly: [],
      daily: [],
      minutely: null,
      alerts: null,
      indices: null,
      airQuality: null,
      astronomy: null,
      nearbyPois: [],
      fetchedModules: {
        core: false,
        forecast: false,
        airQuality: false,
        astronomy: false,
        poi: false,
      },
      error: null,
      fetchedAt: Date.now(),
    });

    (async () => {
      const [geoRes, nowRes, alertRes, minRes, idxRes] = await Promise.allSettled([
        qweatherCityLookup(qweatherConfig, fmtQwLonLat(lon, lat), {
          number: 1,
          signal: controller.signal,
        }),
        qweatherFetchNow(qweatherConfig, lat, lon, controller.signal),
        qweatherFetchAlerts(qweatherConfig, lat, lon, controller.signal),
        qweatherFetchMinutely(qweatherConfig, lat, lon, controller.signal),
        qweatherFetchIndices(qweatherConfig, lat, lon, '1d', controller.signal),
      ]);

      if (controller.signal.aborted) return;

      const geoLocation =
        geoRes.status === 'fulfilled' ? geoRes.value[0] ?? null : null;
      const now = nowRes.status === 'fulfilled' ? nowRes.value : null;
      const alerts = alertRes.status === 'fulfilled' ? alertRes.value : null;
      const minutely = minRes.status === 'fulfilled' ? minRes.value : null;
      const indices = idxRes.status === 'fulfilled' ? idxRes.value : null;

      const firstErr =
        !now && !geoLocation && !alerts
          ? [nowRes, geoRes, alertRes]
              .find((r): r is PromiseRejectedResult => r.status === 'rejected')
              ?.reason?.message || '和风接口请求失败'
          : null;

      setQweatherData((prev) => {
        if (prev && prev.coordKey !== qwCoordKey) return prev;
        return {
          coordKey: qwCoordKey,
          geoLocation,
          now,
          hourly: prev?.hourly ?? [],
          daily: prev?.daily ?? [],
          minutely,
          alerts,
          indices,
          airQuality: prev?.airQuality ?? null,
          astronomy: prev?.astronomy ?? null,
          nearbyPois: prev?.nearbyPois ?? [],
          fetchedModules: {
            core: true,
            forecast: prev?.fetchedModules.forecast ?? false,
            airQuality: prev?.fetchedModules.airQuality ?? false,
            astronomy: prev?.fetchedModules.astronomy ?? false,
            poi: prev?.fetchedModules.poi ?? false,
          },
          error: firstErr,
          fetchedAt: Date.now(),
        };
      });
      setQweatherLoading((prev) => ({ ...prev, core: false }));
    })();

    return () => {
      controller.abort();
    };
  }, [qweatherConfig, qwCoordKey, location.latitude, location.longitude, qweatherRefreshTick]);

  // On-demand lazy loader for secondary QWeather tabs (preserves monthly free quota)
  const handleEnsureQWeatherModule = useCallback(
    async (mod: 'forecast' | 'airQuality' | 'astronomy' | 'poi') => {
      if (!isQWeatherConfigured(qweatherConfig)) return;
      const cur = qweatherDataRef.current;
      if (cur && cur.coordKey === qwCoordKey && cur.fetchedModules[mod]) return;

      const signal = qweatherAbortRef.current?.signal;
      const lat = location.latitude;
      const lon = location.longitude;

      setQweatherLoading((prev) => ({ ...prev, [mod]: true }));
      try {
        if (mod === 'forecast') {
          const [hourly, daily] = await Promise.all([
            qweatherFetchHourly(qweatherConfig, lat, lon, 48, signal).catch(() => []),
            qweatherFetchDaily(qweatherConfig, lat, lon, 7, signal).catch(() => []),
          ]);
          if (signal?.aborted) return;
          setQweatherData((prev) =>
            prev && prev.coordKey === qwCoordKey
              ? {
                  ...prev,
                  hourly,
                  daily,
                  fetchedModules: { ...prev.fetchedModules, forecast: true },
                }
              : prev
          );
        } else if (mod === 'airQuality') {
          const aq = await qweatherFetchAirQuality(qweatherConfig, lat, lon, signal).catch(
            () => null
          );
          if (signal?.aborted) return;
          setQweatherData((prev) =>
            prev && prev.coordKey === qwCoordKey
              ? {
                  ...prev,
                  airQuality: aq,
                  fetchedModules: { ...prev.fetchedModules, airQuality: true },
                }
              : prev
          );
        } else if (mod === 'astronomy') {
          const astro = await qweatherFetchAstronomy(qweatherConfig, lat, lon, {
            elevationM: bundle?.location.elevation ?? bundle?.forecast.elevation,
            utcOffsetSeconds: bundle?.forecast.utc_offset_seconds,
            signal,
          }).catch(() => null);
          if (signal?.aborted) return;
          setQweatherData((prev) =>
            prev && prev.coordKey === qwCoordKey
              ? {
                  ...prev,
                  astronomy: astro,
                  fetchedModules: { ...prev.fetchedModules, astronomy: true },
                }
              : prev
          );
        } else if (mod === 'poi') {
          const pois = await qweatherPoiRange(qweatherConfig, lat, lon, 30, 12, signal).catch(
            () => []
          );
          if (signal?.aborted) return;
          setQweatherData((prev) =>
            prev && prev.coordKey === qwCoordKey
              ? {
                  ...prev,
                  nearbyPois: pois,
                  fetchedModules: { ...prev.fetchedModules, poi: true },
                }
              : prev
          );
        }
      } finally {
        if (!signal?.aborted) {
          setQweatherLoading((prev) => ({ ...prev, [mod]: false }));
        }
      }
    },
    [
      qweatherConfig,
      qwCoordKey,
      location.latitude,
      location.longitude,
      bundle?.location.elevation,
      bundle?.forecast.elevation,
      bundle?.forecast.utc_offset_seconds,
    ]
  );

  const handleLoadAllQWeatherModules = useCallback(() => {
    if (!isQWeatherConfigured(qweatherConfig)) return;
    handleEnsureQWeatherModule('forecast');
    handleEnsureQWeatherModule('airQuality');
    handleEnsureQWeatherModule('astronomy');
    handleEnsureQWeatherModule('poi');
    showToast('正在同步和风天气全部 8 大免费模块数据...');
  }, [qweatherConfig, handleEnsureQWeatherModule, showToast]);

  const hasAnyApiKey = Boolean(
    apiKeys.openWeatherMap ||
      apiKeys.mapbox ||
      isQWeatherConfigured(qweatherConfig) ||
      apiKeys.waqi
  );

  const isCoreSwitching = streamProgress.phase === 'core';
  const isAnyLoading = streamProgress.phase !== 'idle';

  const activeScene = useMemo(() => {
    if (!bundle) return sceneOverride === 'auto' ? 'clear-day' : sceneOverride;
    const c = bundle.forecast.current;
    return resolveEffectiveScene(
      sceneOverride,
      c.weather_code,
      c.is_day,
      c.time,
      bundle.forecast.daily.sunrise[0],
      bundle.forecast.daily.sunset[0]
    );
  }, [bundle, sceneOverride]);

  return (
    <div className="relative min-h-[100dvh] text-slate-100">
      {/* Silky Top Liquid Progress Beam + Floating Atmospheric Sync Pill */}
      <TransitionLoader progress={streamProgress} />

      {/* Real-Time Three.js 3D Atmospheric Sky Engine */}
      <WeatherSky3D
        sceneType={activeScene}
        cloudCover={bundle?.forecast.current.cloud_cover ?? 30}
        windSpeedKmh={bundle?.forecast.current.wind_speed_10m ?? 12}
        temperature={bundle?.forecast.current.temperature_2m ?? 15}
      />

      {/* Subtle Fixed Atmospheric Film Grain */}
      <div className="aether-grain" aria-hidden="true" />

      {/* Readability Gradient Vignette over 3D Sky */}
      <div
        className="pointer-events-none fixed inset-0 z-[1] bg-gradient-to-b from-[#040812]/35 via-[#040812]/55 to-[#04070e]/92"
        aria-hidden="true"
      />

      {/* Top Floating Fluid Island Control Bar */}
      <TopControlIsland
        currentLocation={location}
        favorites={favorites}
        searchHistory={searchHistory}
        units={units}
        forecastModel={forecastModel}
        qweatherConfig={qweatherConfig}
        loading={isAnyLoading}
        hasAnyApiKey={hasAnyApiKey}
        onSelectLocation={handleSelectLocation}
        onSelectCoordinates={handleSelectCoordinates}
        onRemoveHistoryItem={handleRemoveHistoryItem}
        onClearHistory={handleClearHistory}
        onLocateMe={handleLocateMe}
        onRefresh={() => {
          clearQWeatherCache();
          setQweatherRefreshTick((t) => t + 1);
          loadWeatherForLocation(location, { forceRefresh: true });
        }}
        onChangeUnits={handleSaveUnits}
        onChangeModel={handleChangeModel}
        onOpenApiKeys={() => setApiDrawerOpen(true)}
        onOpenRawMatrix={() => setRawModalOpen(true)}
      />

      {/* Transient Toast Pill (offset above sync pill if both active) */}
      {toast && (
        <div
          className={`fixed left-1/2 z-50 -translate-x-1/2 rounded-full bg-slate-950/90 px-5 py-2.5 text-xs font-medium text-sky-200 backdrop-blur-xl ring-1 ring-sky-400/40 shadow-[0_16px_45px_rgba(0,0,0,0.8)] transition-all duration-300 ${
            isAnyLoading ? 'bottom-20' : 'bottom-6'
          }`}
        >
          {toast}
        </div>
      )}

      {/* Main Observatory Content Container */}
      <main className="relative z-10 mx-auto max-w-[1440px] px-4 sm:px-6 lg:px-8 pb-24 space-y-16 md:space-y-20">
        {/* Error State */}
        {error && (
          <div className="pt-28">
            <div className="bezel-outer max-w-xl mx-auto">
              <div className="bezel-inner p-6 flex items-start gap-4">
                <WarningCircle size={26} className="text-rose-400 shrink-0" weight="duotone" />
                <div className="space-y-3">
                  <h2 className="text-base font-semibold text-white">气象数据拉取异常</h2>
                  <p className="text-xs text-slate-300 leading-relaxed">{error}</p>
                  <button
                    type="button"
                    onClick={() => loadWeatherForLocation(location, { forceRefresh: true })}
                    className="inline-flex items-center gap-1.5 rounded-full bg-sky-400/20 px-4 py-2 text-xs font-medium text-sky-100 ring-1 ring-sky-400/40 hover:bg-sky-400/30"
                  >
                    <ArrowClockwise size={14} /> 重新请求
                  </button>
                </div>
              </div>
            </div>
          </div>
        )}

        {/* Skeletal Loading State on First Paint */}
        {!bundle && isAnyLoading && !error && (
          <div className="pt-28 space-y-6">
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
              <div className="lg:col-span-7 space-y-4">
                <div className="h-8 w-56 rounded-full skeleton-shimmer" />
                <div className="h-28 w-80 rounded-3xl skeleton-shimmer" />
                <div className="h-16 w-full max-w-xl rounded-2xl skeleton-shimmer" />
              </div>
              <div className="lg:col-span-5 space-y-4">
                <div className="h-52 w-full rounded-[1.65rem] skeleton-shimmer" />
                <div className="h-28 w-full rounded-[1.65rem] skeleton-shimmer" />
              </div>
            </div>
            <div className="grid grid-cols-2 md:grid-cols-6 gap-4">
              {Array.from({ length: 6 }).map((_, i) => (
                <div key={i} className="h-32 rounded-2xl skeleton-shimmer" />
              ))}
            </div>
          </div>
        )}

        {/* Full Live Observatory Decks (subtle GPU opacity transition during Phase-1 switch) */}
        {bundle && (
          <div
            className={`space-y-16 md:space-y-20 transition-opacity duration-300 ease-[cubic-bezier(0.32,0.72,0,1)] ${
              isCoreSwitching ? 'opacity-65' : 'opacity-100'
            }`}
          >
            <HeroObservatory
              bundle={bundle}
              units={units}
              isFavorite={isFavorite}
              sceneOverride={sceneOverride}
              qweatherNow={qweatherData?.now}
              qweatherAlerts={qweatherData?.alerts}
              qweatherMinutely={qweatherData?.minutely}
              onToggleFavorite={handleToggleFavorite}
              onChangeSceneOverride={setSceneOverride}
            />

            <Suspense
              fallback={
                <div className="bezel-outer">
                  <div className="bezel-inner h-[340px] skeleton-shimmer" />
                </div>
              }
            >
              <QWeatherObservatoryDeck
                config={qweatherConfig}
                location={bundle.location}
                units={units}
                data={qweatherData}
                loadingModules={qweatherLoading}
                onEnsureModule={handleEnsureQWeatherModule}
                onLoadAllModules={handleLoadAllQWeatherModules}
                onSelectLocation={handleSelectLocation}
                onOpenApiKeys={() => setApiDrawerOpen(true)}
              />
            </Suspense>

            <Suspense
              fallback={
                <div className="bezel-outer">
                  <div className="bezel-inner h-[560px] skeleton-shimmer" />
                </div>
              }
            >
              <WeatherMapDeck
                latitude={bundle.location.latitude}
                longitude={bundle.location.longitude}
                locationName={bundle.location.name}
                pressureProfile={bundle.pressureLevels?.currentProfile}
                apiKeys={apiKeys}
                onSelectCoordinates={handleSelectCoordinates}
                onOpenApiKeys={() => setApiDrawerOpen(true)}
              />
            </Suspense>

            <ForecastExplorer
              forecast={bundle.forecast}
              modelId={bundle.modelId}
              units={units}
              onChangeModel={handleChangeModel}
            />

            <Suspense
              fallback={
                <div className="grid grid-cols-1 xl:grid-cols-12 gap-6">
                  <div className="xl:col-span-6 h-[420px] rounded-[1.65rem] skeleton-shimmer" />
                  <div className="xl:col-span-6 h-[420px] rounded-[1.65rem] skeleton-shimmer" />
                </div>
              }
            >
              <UpperAirAndModels
                pressureLevels={bundle.pressureLevels}
                multiModel={bundle.multiModel}
                units={units}
                activeModelId={bundle.modelId}
                onSelectModel={handleChangeModel}
                loadingPressure={streamProgress.pending.includes('pressureLevels')}
                loadingModels={streamProgress.pending.includes('multiModel')}
              />
            </Suspense>

            <Suspense
              fallback={
                <div className="bezel-outer">
                  <div className="bezel-inner h-[420px] skeleton-shimmer" />
                </div>
              }
            >
              <EnvironmentHydroDeck
                bundle={bundle}
                units={units}
                pendingModules={streamProgress.pending}
                onSelectLocation={handleSelectLocation}
              />
            </Suspense>

            {/* Observatory Footer & Data Provenance */}
            <footer className="border-t border-white/10 pt-8 flex flex-col md:flex-row items-start md:items-center justify-between gap-4 text-xs text-slate-400">
              <div className="space-y-1">
                <div className="font-semibold text-slate-200">
                  AETHER // 苍穹气象观测站 · 全维度大气数据引擎
                </div>
                <div className="text-[11px] leading-relaxed">
                  数据源：Open-Meteo（Forecast · Minutely-15 · Pressure Levels · Air Quality · Marine · Flood · Multi-Model NWP · Archive · Geocoding · Elevation）、和风天气 QWeather 免费 API（GeoAPI · 实况/逐时/逐日 · 5分钟降水 · 灾害预警 · 16项生活指数 · 多标空气质量 · 天文历算 · 10日时光机）、RainViewer 实时雷达、OpenFreeMap、Esri World Imagery、Photon。
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={() => setRawModalOpen(true)}
                  className="inline-flex items-center gap-1.5 rounded-full bg-white/5 px-3.5 py-2 text-xs font-medium text-slate-200 ring-1 ring-white/10 hover:bg-white/10"
                >
                  <Code size={14} className="text-sky-400" />
                  全量原始指标矩阵
                </button>
                <button
                  type="button"
                  onClick={() => setApiDrawerOpen(true)}
                  className="inline-flex items-center gap-1.5 rounded-full bg-sky-400/15 px-3.5 py-2 text-xs font-medium text-sky-200 ring-1 ring-sky-400/35 hover:bg-sky-400/25"
                >
                  <Key size={14} />
                  三方 API Key 扩展
                </button>
              </div>
            </footer>
          </div>
        )}
      </main>

      {/* Modals / Drawers (loaded on-demand only when opened) */}
      {apiDrawerOpen && (
        <Suspense fallback={null}>
          <ApiKeysDrawer
            open={apiDrawerOpen}
            apiKeys={apiKeys}
            onSave={handleSaveApiKeys}
            onClose={() => setApiDrawerOpen(false)}
          />
        </Suspense>
      )}

      {rawModalOpen && (
        <Suspense fallback={null}>
          <RawTelemetryModal
            open={rawModalOpen}
            bundle={bundle}
            qweatherData={qweatherData}
            onClose={() => setRawModalOpen(false)}
          />
        </Suspense>
      )}
    </div>
  );
}

export default App;
