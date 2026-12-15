import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { WarningCircle, Code, Key, ArrowClockwise } from '@phosphor-icons/react';
import type {
  ExternalApiKeys,
  FullWeatherBundle,
  LocationPoint,
  SceneOverride,
  UnitSettings,
} from './types/weather';
import { fetchFullWeatherBundle, reverseGeocode } from './services/openMeteo';
import { FEATURED_LOCATIONS, resolveEffectiveScene } from './utils/weatherMeta';
import { WeatherSky3D } from './components/three/WeatherSky3D';
import { TopControlIsland } from './components/nav/TopControlIsland';
import { HeroObservatory } from './components/sections/HeroObservatory';
import { WeatherMapDeck } from './components/map/WeatherMapDeck';
import { ForecastExplorer } from './components/sections/ForecastExplorer';
import { UpperAirAndModels } from './components/sections/UpperAirAndModels';
import { EnvironmentHydroDeck } from './components/sections/EnvironmentHydroDeck';
import { ApiKeysDrawer } from './components/modals/ApiKeysDrawer';
import { RawTelemetryModal } from './components/modals/RawTelemetryModal';

const STORAGE_KEYS = {
  favorites: 'aether_weather_favorites_v1',
  units: 'aether_weather_units_v1',
  apiKeys: 'aether_weather_apikeys_v1',
  lastLocation: 'aether_weather_last_loc_v1',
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
  waqi: '',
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

export function App() {
  const [location, setLocation] = useState<LocationPoint>(getInitialLocation);
  const [bundle, setBundle] = useState<FullWeatherBundle | null>(null);
  const [loading, setLoading] = useState<boolean>(true);
  const [error, setError] = useState<string | null>(null);
  const [toast, setToast] = useState<string | null>(null);

  const [favorites, setFavorites] = useState<LocationPoint[]>(() =>
    loadArray<LocationPoint>(STORAGE_KEYS.favorites, [])
  );
  const [units, setUnits] = useState<UnitSettings>(() =>
    loadJson<UnitSettings>(STORAGE_KEYS.units, DEFAULT_UNITS)
  );
  const [apiKeys, setApiKeys] = useState<ExternalApiKeys>(() =>
    loadJson<ExternalApiKeys>(STORAGE_KEYS.apiKeys, DEFAULT_API_KEYS)
  );
  const [sceneOverride, setSceneOverride] = useState<SceneOverride>('auto');

  const [apiDrawerOpen, setApiDrawerOpen] = useState(false);
  const [rawModalOpen, setRawModalOpen] = useState(false);

  const showToast = useCallback((msg: string) => {
    setToast(msg);
    window.setTimeout(() => {
      setToast((cur) => (cur === msg ? null : cur));
    }, 3400);
  }, []);

  const loadWeatherForLocation = useCallback(async (loc: LocationPoint) => {
    setLoading(true);
    setError(null);
    try {
      const data = await fetchFullWeatherBundle(loc);
      setBundle(data);
      setLocation(data.location);
      try {
        window.localStorage.setItem(STORAGE_KEYS.lastLocation, JSON.stringify(data.location));
        const url = new URL(window.location.href);
        url.searchParams.set('lat', data.location.latitude.toFixed(4));
        url.searchParams.set('lon', data.location.longitude.toFixed(4));
        url.searchParams.set('name', data.location.name);
        window.history.replaceState({}, '', url.toString());
      } catch {
        // ignore history errors
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : '气象接口请求失败，请检查网络或稍后重试');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadWeatherForLocation(location);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const handleSelectLocation = useCallback(
    (loc: LocationPoint) => {
      setLocation(loc);
      loadWeatherForLocation(loc);
    },
    [loadWeatherForLocation]
  );

  const handleSelectCoordinates = useCallback(
    async (lat: number, lon: number) => {
      showToast(`正在解析坐标 ${lat.toFixed(4)}°, ${lon.toFixed(4)}° 的全维度气象数据...`);
      const resolved = await reverseGeocode(lat, lon);
      setLocation(resolved);
      loadWeatherForLocation(resolved);
    },
    [loadWeatherForLocation, showToast]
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

  const handleSaveApiKeys = useCallback((next: ExternalApiKeys) => {
    setApiKeys(next);
    window.localStorage.setItem(STORAGE_KEYS.apiKeys, JSON.stringify(next));
  }, []);

  const hasAnyApiKey = Boolean(
    apiKeys.openWeatherMap || apiKeys.mapbox || apiKeys.qweather || apiKeys.waqi
  );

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
        units={units}
        loading={loading}
        hasAnyApiKey={hasAnyApiKey}
        onSelectLocation={handleSelectLocation}
        onSelectCoordinates={handleSelectCoordinates}
        onLocateMe={handleLocateMe}
        onRefresh={() => loadWeatherForLocation(location)}
        onChangeUnits={handleSaveUnits}
        onOpenApiKeys={() => setApiDrawerOpen(true)}
        onOpenRawMatrix={() => setRawModalOpen(true)}
      />

      {/* Transient Toast Pill */}
      {toast && (
        <div className="fixed bottom-6 left-1/2 z-50 -translate-x-1/2 rounded-full bg-slate-950/90 px-5 py-2.5 text-xs font-medium text-sky-200 backdrop-blur-xl ring-1 ring-sky-400/40 shadow-[0_16px_45px_rgba(0,0,0,0.8)]">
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
                    onClick={() => loadWeatherForLocation(location)}
                    className="inline-flex items-center gap-1.5 rounded-full bg-sky-400/20 px-4 py-2 text-xs font-medium text-sky-100 ring-1 ring-sky-400/40 hover:bg-sky-400/30"
                  >
                    <ArrowClockwise size={14} /> 重新请求
                  </button>
                </div>
              </div>
            </div>
          </div>
        )}

        {/* Skeletal Loading State (matches Hero geometry) */}
        {!bundle && loading && !error && (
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

        {/* Full Live Observatory Decks */}
        {bundle && (
          <>
            <HeroObservatory
              bundle={bundle}
              units={units}
              isFavorite={isFavorite}
              sceneOverride={sceneOverride}
              onToggleFavorite={handleToggleFavorite}
              onChangeSceneOverride={setSceneOverride}
            />

            <WeatherMapDeck
              latitude={bundle.location.latitude}
              longitude={bundle.location.longitude}
              locationName={bundle.location.name}
              pressureProfile={bundle.pressureLevels?.currentProfile}
              apiKeys={apiKeys}
              onSelectCoordinates={handleSelectCoordinates}
              onOpenApiKeys={() => setApiDrawerOpen(true)}
            />

            <ForecastExplorer forecast={bundle.forecast} units={units} />

            <UpperAirAndModels
              pressureLevels={bundle.pressureLevels}
              multiModel={bundle.multiModel}
              units={units}
            />

            <EnvironmentHydroDeck
              bundle={bundle}
              units={units}
              onSelectLocation={handleSelectLocation}
            />

            {/* Observatory Footer & Data Provenance */}
            <footer className="border-t border-white/10 pt-8 flex flex-col md:flex-row items-start md:items-center justify-between gap-4 text-xs text-slate-400">
              <div className="space-y-1">
                <div className="font-semibold text-slate-200">
                  AETHER // 苍穹气象观测站 · 全维度大气数据引擎
                </div>
                <div className="text-[11px] leading-relaxed">
                  数据源：Open-Meteo（Forecast · Minutely-15 · Pressure Levels · Air Quality · Marine · Flood · Multi-Model NWP · Archive · Geocoding · Elevation）、RainViewer 实时雷达、OpenFreeMap、Esri World Imagery、Photon。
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
          </>
        )}
      </main>

      {/* Modals / Drawers */}
      <ApiKeysDrawer
        open={apiDrawerOpen}
        apiKeys={apiKeys}
        onSave={handleSaveApiKeys}
        onClose={() => setApiDrawerOpen(false)}
      />

      <RawTelemetryModal
        open={rawModalOpen}
        bundle={bundle}
        onClose={() => setRawModalOpen(false)}
      />
    </div>
  );
}

export default App;
