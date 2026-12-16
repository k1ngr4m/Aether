import React, { useEffect, useRef, useState } from 'react';
import {
  MagnifyingGlass,
  Crosshair,
  SlidersHorizontal,
  Key,
  Star,
  MapPin,
  ArrowClockwise,
  X,
  Compass,
  ClockCounterClockwise,
  Trash,
  Cpu,
  Check,
  CaretDown,
} from '@phosphor-icons/react';
import type { ForecastModelId, LocationPoint, UnitSettings } from '../../types/weather';
import type { QWeatherConfig } from '../../types/qweather';
import {
  OPEN_METEO_MODELS,
  QWEATHER_MODEL,
  getForecastModelMeta,
  searchLocations,
} from '../../services/openMeteo';
import {
  isQWeatherConfigured,
  searchQWeatherLocations,
} from '../../services/qweather';
import {
  FEATURED_LOCATIONS,
  formatCoordinatePair,
  parseCoordinatesInput,
} from '../../utils/weatherMeta';

interface TopControlIslandProps {
  currentLocation: LocationPoint;
  favorites: LocationPoint[];
  searchHistory: LocationPoint[];
  units: UnitSettings;
  forecastModel: ForecastModelId;
  qweatherConfig: QWeatherConfig;
  loading: boolean;
  hasAnyApiKey: boolean;
  onSelectLocation: (loc: LocationPoint) => void;
  onSelectCoordinates: (lat: number, lon: number) => void;
  onRemoveHistoryItem: (loc: LocationPoint) => void;
  onClearHistory: () => void;
  onLocateMe: () => void;
  onRefresh: () => void;
  onChangeUnits: (next: UnitSettings) => void;
  onChangeModel: (modelId: ForecastModelId) => void;
  onOpenApiKeys: () => void;
  onOpenRawMatrix: () => void;
}

const OPEN_METEO_NAV_LINKS = [
  { href: '#hero-deck', label: '实况穹顶' },
  { href: '#map-deck', label: '多维图层' },
  { href: '#forecast-deck', label: '时序预报' },
  { href: '#upper-air-deck', label: '高空模型' },
  { href: '#env-deck', label: '环境水文' },
];

const QWEATHER_NAV_LINKS = [
  { href: '#qw-hero-deck', label: '实况穹顶' },
  { href: '#qw-forecast-deck', label: '时序预报' },
  { href: '#qw-indices-deck', label: '预警指数' },
  { href: '#qw-air-deck', label: '空气质量' },
  { href: '#qw-astro-deck', label: '天文时光' },
  { href: '#qw-geo-deck', label: '地理景区' },
];

export const TopControlIsland: React.FC<TopControlIslandProps> = ({
  currentLocation,
  favorites,
  searchHistory,
  units,
  forecastModel,
  qweatherConfig,
  loading,
  hasAnyApiKey,
  onSelectLocation,
  onSelectCoordinates,
  onRemoveHistoryItem,
  onClearHistory,
  onLocateMe,
  onRefresh,
  onChangeUnits,
  onChangeModel,
  onOpenApiKeys,
  onOpenRawMatrix,
}) => {
  const [searchOpen, setSearchOpen] = useState(false);
  const [unitsOpen, setUnitsOpen] = useState(false);
  const [modelOpen, setModelOpen] = useState(false);
  const [query, setQuery] = useState('');
  const [results, setResults] = useState<LocationPoint[]>([]);
  const [searching, setSearching] = useState(false);

  const searchBoxRef = useRef<HTMLDivElement | null>(null);
  const unitsBoxRef = useRef<HTMLDivElement | null>(null);
  const modelBoxRef = useRef<HTMLDivElement | null>(null);
  const lastOpenMeteoModelRef = useRef<ForecastModelId>(
    forecastModel !== 'qweather' ? forecastModel : 'best_match'
  );

  if (forecastModel !== 'qweather') {
    lastOpenMeteoModelRef.current = forecastModel;
  }

  const activeModel = getForecastModelMeta(forecastModel);
  const isQWeatherMode = forecastModel === 'qweather';
  const qwConfigured = isQWeatherConfigured(qweatherConfig);
  const navLinks = isQWeatherMode ? QWEATHER_NAV_LINKS : OPEN_METEO_NAV_LINKS;
  const parsedCoord = parseCoordinatesInput(query);

  useEffect(() => {
    const onDocClick = (e: MouseEvent) => {
      if (searchBoxRef.current && !searchBoxRef.current.contains(e.target as Node)) {
        setSearchOpen(false);
      }
      if (unitsBoxRef.current && !unitsBoxRef.current.contains(e.target as Node)) {
        setUnitsOpen(false);
      }
      if (modelBoxRef.current && !modelBoxRef.current.contains(e.target as Node)) {
        setModelOpen(false);
      }
    };
    document.addEventListener('mousedown', onDocClick);
    return () => document.removeEventListener('mousedown', onDocClick);
  }, []);

  useEffect(() => {
    const q = query.trim();
    if (!q || parseCoordinatesInput(q)) {
      setResults([]);
      setSearching(false);
      return;
    }

    // 0ms instant local match across history, favorites & featured benchmark cities
    const lower = q.toLowerCase();
    const localPool = [...searchHistory, ...favorites, ...FEATURED_LOCATIONS];
    const seen = new Set<string>();
    const instantLocal = localPool.filter((item) => {
      const k = `${item.latitude.toFixed(2)},${item.longitude.toFixed(2)}`;
      if (seen.has(k)) return false;
      seen.add(k);
      return (
        item.name.toLowerCase().includes(lower) ||
        item.sublabel.toLowerCase().includes(lower)
      );
    });
    if (instantLocal.length > 0) {
      setResults(instantLocal);
    }

    const controller = new AbortController();
    setSearching(true);
    const timer = window.setTimeout(async () => {
      // Strictly isolate search source: QWeather mode uses QWeather GeoAPI only; Open-Meteo mode uses Open-Meteo only
      const remoteList =
        isQWeatherMode && qwConfigured
          ? await searchQWeatherLocations(qweatherConfig, q, controller.signal)
          : await searchLocations(q, controller.signal);
      if (controller.signal.aborted) return;
      const merged = [...instantLocal];
      for (const remote of remoteList) {
        const dup = merged.some(
          (m) =>
            Math.abs(m.latitude - remote.latitude) < 0.05 &&
            Math.abs(m.longitude - remote.longitude) < 0.05 &&
            m.name === remote.name
        );
        if (!dup) merged.push(remote);
      }
      setResults(merged);
      setSearching(false);
    }, 180);

    return () => {
      window.clearTimeout(timer);
      controller.abort();
    };
  }, [query, favorites, searchHistory, qweatherConfig, isQWeatherMode, qwConfigured]);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (parsedCoord) {
      onSelectCoordinates(parsedCoord.lat, parsedCoord.lon);
      setQuery('');
      setSearchOpen(false);
      return;
    }
    if (results.length > 0) {
      onSelectLocation(results[0]);
      setQuery('');
      setSearchOpen(false);
    }
  };

  return (
    <header className="fixed top-4 left-0 right-0 z-50 px-3 sm:px-6 pointer-events-none">
      <div className="mx-auto max-w-[1440px] pointer-events-auto">
        <div className="fluid-island flex h-14 sm:h-[60px] items-center justify-between gap-2 sm:gap-4 rounded-full px-3 sm:px-4">
          {/* Brand Monogram */}
          <a
            href={isQWeatherMode ? '#qw-hero-deck' : '#hero-deck'}
            className="flex shrink-0 items-center gap-2.5 pr-1 group"
            aria-label="AETHER 苍穹气象观测站"
          >
            <div className="relative flex h-9 w-9 items-center justify-center overflow-hidden rounded-xl ring-1 ring-sky-400/35 shadow-[0_0_20px_-6px_rgba(56,189,248,0.65)] transition-transform duration-500 ease-[cubic-bezier(0.32,0.72,0,1)] group-hover:scale-105">
              <img
                src="/icon-squircle-128.png"
                alt="Aether"
                className="h-full w-full object-cover"
              />
            </div>
            <div className="hidden xl:flex flex-col leading-none">
              <span className="text-sm font-semibold tracking-wider text-white">AETHER</span>
              <span className="text-[10px] font-mono tracking-widest text-sky-300/80">
                苍穹气象观测站
              </span>
            </div>
          </a>

          {/* Omnibox Search + Exact Coordinate Input */}
          <div ref={searchBoxRef} className="relative flex-1 max-w-md">
            <form onSubmit={handleSubmit} className="relative flex items-center">
              <MagnifyingGlass
                size={16}
                className="pointer-events-none absolute left-3.5 text-slate-400"
              />
              <input
                type="text"
                value={query}
                onFocus={() => setSearchOpen(true)}
                onChange={(e) => {
                  setQuery(e.target.value);
                  setSearchOpen(true);
                }}
                placeholder={`搜索城市或输入经纬度 (当前: ${currentLocation.name})`}
                aria-label="搜索城市或输入精确经纬度"
                className="h-9 w-full rounded-full bg-white/6 pl-9 pr-16 text-xs sm:text-sm text-slate-100 placeholder:text-slate-400 ring-1 ring-white/10 transition focus:bg-slate-900/90 focus:outline-none focus:ring-sky-400/55"
              />
              {query && (
                <button
                  type="button"
                  onClick={() => setQuery('')}
                  className="absolute right-9 rounded-full p-1 text-slate-400 hover:text-white"
                  aria-label="清除输入"
                >
                  <X size={13} />
                </button>
              )}
              <button
                type="button"
                onClick={onLocateMe}
                title="使用浏览器 GPS 精确定位"
                aria-label="GPS 定位"
                className="absolute right-1.5 flex h-7 w-7 items-center justify-center rounded-full bg-sky-400/15 text-sky-300 transition hover:bg-sky-400/25 active:scale-95"
              >
                <Crosshair size={14} weight="bold" />
              </button>
            </form>

            {/* Dropdown Panel */}
            {searchOpen && (
              <div className="absolute left-0 right-0 top-12 z-50 overflow-hidden rounded-2xl bg-[#070d1b]/95 p-2 backdrop-blur-2xl ring-1 ring-white/14 shadow-[0_28px_70px_rgba(0,0,0,0.85)]">
                {/* Direct Coordinate Match */}
                {parsedCoord && (
                  <button
                    type="button"
                    onClick={() => {
                      onSelectCoordinates(parsedCoord.lat, parsedCoord.lon);
                      setQuery('');
                      setSearchOpen(false);
                    }}
                    className="mb-1 flex w-full items-center justify-between rounded-xl bg-sky-400/18 px-3 py-2.5 text-left transition hover:bg-sky-400/26"
                  >
                    <div className="flex items-center gap-2.5">
                      <Compass size={18} className="text-sky-300" weight="duotone" />
                      <div>
                        <div className="text-xs font-semibold text-white">
                          直接跳转至精确经纬度坐标
                        </div>
                        <div className="font-mono text-[11px] text-sky-200 tabular-nums">
                          {formatCoordinatePair(parsedCoord.lat, parsedCoord.lon)}
                        </div>
                      </div>
                    </div>
                    <span className="rounded-full bg-sky-400/25 px-2.5 py-0.5 text-[10px] font-medium text-sky-100">
                      Enter 定位
                    </span>
                  </button>
                )}

                {/* Search Results */}
                {query.trim() && !parsedCoord && (
                  <div className="max-h-64 overflow-y-auto">
                    {searching && results.length === 0 ? (
                      <div className="space-y-1.5 p-2">
                        {[0, 1, 2].map((i) => (
                          <div key={i} className="h-11 w-full rounded-xl skeleton-shimmer" />
                        ))}
                      </div>
                    ) : results.length > 0 ? (
                      <>
                        {results.map((item) => (
                          <button
                            key={item.id ?? `${item.latitude}-${item.longitude}`}
                            type="button"
                            onClick={() => {
                              onSelectLocation(item);
                              setQuery('');
                              setSearchOpen(false);
                            }}
                            className="flex w-full items-center justify-between rounded-xl px-3 py-2 text-left transition hover:bg-white/8"
                          >
                            <div className="min-w-0">
                              <div className="flex items-center gap-1.5">
                                <span className="truncate text-xs font-medium text-white">
                                  {item.name}
                                </span>
                                {item.source === 'qweather-city' && (
                                  <span className="shrink-0 rounded-full bg-sky-400/15 px-1.5 py-0.2 font-mono text-[9px] text-sky-300">
                                    和风Geo
                                  </span>
                                )}
                                {item.source === 'qweather-poi' && (
                                  <span className="shrink-0 rounded-full bg-emerald-400/15 px-1.5 py-0.2 font-mono text-[9px] text-emerald-300">
                                    和风景区
                                  </span>
                                )}
                              </div>
                              <div className="truncate text-[11px] text-slate-400">
                                {item.sublabel}
                              </div>
                            </div>
                            <div className="ml-3 shrink-0 text-right font-mono text-[10px] text-slate-400 tabular-nums">
                              <div>{item.latitude.toFixed(3)}°, {item.longitude.toFixed(3)}°</div>
                              {item.elevation !== undefined && <div>海拔 {Math.round(item.elevation)}m</div>}
                            </div>
                          </button>
                        ))}
                        {searching && (
                          <div className="px-3 py-1.5 text-center text-[10px] font-mono text-sky-300/80">
                            正在补充全球地名匹配...
                          </div>
                        )}
                      </>
                    ) : (
                      <div className="px-3 py-4 text-center text-xs text-slate-400">
                        未找到匹配城市。你也可以直接输入经纬度，例如 <code className="font-mono text-sky-300">39.9042, 116.4074</code>
                      </div>
                    )}
                  </div>
                )}

                {/* History, Favorites & Featured Global Stations */}
                {!query.trim() && (
                  <div className="space-y-3 max-h-80 overflow-y-auto p-1">
                    {searchHistory.length > 0 && (
                      <div>
                        <div className="flex items-center justify-between px-2 pb-1.5">
                          <span className="inline-flex items-center gap-1 text-[10px] font-mono uppercase tracking-widest text-slate-400">
                            <ClockCounterClockwise size={12} className="text-sky-400" />
                            最近搜索记录
                          </span>
                          <button
                            type="button"
                            onClick={onClearHistory}
                            className="inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[10px] text-slate-400 transition hover:bg-white/8 hover:text-rose-300"
                          >
                            <Trash size={11} />
                            清空
                          </button>
                        </div>
                        <div className="flex flex-wrap gap-1.5 px-1">
                          {searchHistory.map((item) => (
                            <div
                              key={`${item.latitude.toFixed(3)}-${item.longitude.toFixed(3)}`}
                              className="group flex items-center rounded-full bg-white/[0.05] ring-1 ring-white/10 transition hover:bg-sky-400/15 hover:ring-sky-400/35"
                            >
                              <button
                                type="button"
                                onClick={() => {
                                  onSelectLocation(item);
                                  setSearchOpen(false);
                                }}
                                className="flex items-center gap-1.5 py-1 pl-2.5 pr-1.5 text-left"
                              >
                                <span className="max-w-[115px] truncate text-xs font-medium text-slate-100">
                                  {item.name}
                                </span>
                                <span className="font-mono text-[9px] text-slate-400 tabular-nums">
                                  {item.latitude.toFixed(1)}°,{item.longitude.toFixed(1)}°
                                </span>
                              </button>
                              <button
                                type="button"
                                onClick={(e) => {
                                  e.stopPropagation();
                                  onRemoveHistoryItem(item);
                                }}
                                aria-label={`移除 ${item.name}`}
                                className="mr-1 flex h-4 w-4 items-center justify-center rounded-full text-slate-500 transition hover:bg-white/12 hover:text-white"
                              >
                                <X size={10} />
                              </button>
                            </div>
                          ))}
                        </div>
                      </div>
                    )}

                    {favorites.length > 0 && (
                      <div>
                        <div className="px-2 pb-1 text-[10px] font-mono uppercase tracking-widest text-slate-400">
                          已收藏观测点
                        </div>
                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-1">
                          {favorites.map((fav) => (
                            <button
                              key={`${fav.latitude}-${fav.longitude}`}
                              type="button"
                              onClick={() => {
                                onSelectLocation(fav);
                                setSearchOpen(false);
                              }}
                              className="flex items-center gap-2 rounded-xl bg-white/4 px-2.5 py-2 text-left transition hover:bg-white/10"
                            >
                              <Star size={13} weight="fill" className="text-amber-400 shrink-0" />
                              <div className="min-w-0">
                                <div className="truncate text-xs font-medium text-white">{fav.name}</div>
                                <div className="truncate font-mono text-[10px] text-slate-400 tabular-nums">
                                  {fav.latitude.toFixed(2)}°, {fav.longitude.toFixed(2)}°
                                </div>
                              </div>
                            </button>
                          ))}
                        </div>
                      </div>
                    )}

                    <div>
                      <div className="px-2 pb-1 text-[10px] font-mono uppercase tracking-widest text-slate-400">
                        全球精选气象基准站（含沿海海洋站点）
                      </div>
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-1">
                        {FEATURED_LOCATIONS.map((loc) => (
                          <button
                            key={loc.name}
                            type="button"
                            onClick={() => {
                              onSelectLocation(loc);
                              setSearchOpen(false);
                            }}
                            className="flex items-center gap-2 rounded-xl px-2.5 py-2 text-left transition hover:bg-white/8"
                          >
                            <MapPin size={14} className="text-sky-400 shrink-0" weight="duotone" />
                            <div className="min-w-0">
                              <div className="truncate text-xs font-medium text-slate-100">{loc.name}</div>
                              <div className="truncate text-[10px] text-slate-400">{loc.sublabel}</div>
                            </div>
                          </button>
                        ))}
                      </div>
                    </div>
                  </div>
                )}
              </div>
            )}
          </div>

          {/* Center Navigation Links (Single Line Desktop) */}
          <nav className="hidden lg:flex items-center gap-1" aria-label="主导航">
            {navLinks.map((link) => (
              <a
                key={link.href}
                href={link.href}
                className="whitespace-nowrap rounded-full px-3 py-1.5 text-xs font-medium text-slate-300 transition hover:bg-white/8 hover:text-white"
              >
                {link.label}
              </a>
            ))}
          </nav>

          {/* Utility Actions */}
          <div className="flex shrink-0 items-center gap-1.5">
            {/* Weather Model Selector */}
            <div ref={modelBoxRef} className="relative">
              <button
                type="button"
                onClick={() => {
                  setModelOpen((o) => !o);
                  setUnitsOpen(false);
                }}
                title={
                  isQWeatherMode
                    ? `当前数据源：${activeModel.name}（点击切换）`
                    : `当前数据源：Open-Meteo · ${activeModel.name}（点击切换）`
                }
                aria-label="切换气象预报数据源与模型"
                className={`flex h-9 items-center gap-1.5 rounded-full px-2.5 sm:px-3 text-xs font-medium ring-1 transition active:scale-95 ${
                  isQWeatherMode
                    ? 'bg-emerald-400/18 text-emerald-100 ring-emerald-400/45 hover:bg-emerald-400/26'
                    : forecastModel !== 'best_match'
                      ? 'bg-sky-400/16 text-sky-100 ring-sky-400/40 hover:bg-sky-400/24'
                      : 'bg-white/5 text-slate-200 ring-white/10 hover:bg-white/10'
                }`}
              >
                <span
                  className="h-2 w-2 rounded-full shrink-0"
                  style={{ backgroundColor: activeModel.color }}
                />
                <Cpu size={14} className="text-sky-400 sm:hidden" />
                <span className="hidden sm:inline max-w-[92px] truncate whitespace-nowrap">
                  {activeModel.shortName}
                </span>
                <CaretDown
                  size={11}
                  className={`hidden sm:inline text-slate-400 transition-transform duration-200 ${
                    modelOpen ? 'rotate-180 text-sky-300' : ''
                  }`}
                />
              </button>

              {modelOpen && (
                <div className="absolute right-0 top-12 z-50 w-[348px] max-w-[calc(100vw-24px)] overflow-hidden rounded-2xl bg-[#070d1b]/95 p-2.5 backdrop-blur-2xl ring-1 ring-white/14 shadow-[0_28px_70px_rgba(0,0,0,0.88)]">
                  <div className="flex items-center justify-between px-2 pb-2 border-b border-white/8">
                    <div>
                      <div className="text-xs font-semibold text-white">气象预报数据源</div>
                      <div className="font-mono text-[10px] text-slate-400">
                        切换和风气象 / Open-Meteo 预报引擎
                      </div>
                    </div>
                    <span className="rounded-full bg-white/6 px-2 py-0.5 font-mono text-[10px] text-sky-300">
                      2 大类
                    </span>
                  </div>

                  {/* Two Primary Provider Categories */}
                  <div className="mt-2 grid grid-cols-2 gap-1.5">
                    <button
                      type="button"
                      onClick={() => {
                        onChangeModel('qweather');
                        setModelOpen(false);
                      }}
                      className={`flex flex-col items-start rounded-xl px-2.5 py-2.5 text-left transition ${
                        isQWeatherMode
                          ? 'bg-emerald-400/16 ring-1 ring-emerald-400/45'
                          : 'bg-white/[0.03] ring-1 ring-white/8 hover:bg-white/[0.07]'
                      }`}
                    >
                      <div className="flex w-full items-center justify-between gap-1">
                        <div className="flex items-center gap-1.5 min-w-0">
                          <span
                            className="h-2 w-2 rounded-full shrink-0"
                            style={{ backgroundColor: QWEATHER_MODEL.color }}
                          />
                          <span className="text-xs font-semibold text-white truncate">
                            和风气象
                          </span>
                        </div>
                        {isQWeatherMode && (
                          <Check size={13} weight="bold" className="shrink-0 text-emerald-300" />
                        )}
                      </div>
                      <div className="mt-1 flex items-center gap-1.5">
                        <span
                          className={`rounded-full px-1.5 py-0.2 font-mono text-[9px] ${
                            qwConfigured
                              ? 'bg-emerald-400/20 text-emerald-200'
                              : 'bg-amber-400/20 text-amber-200'
                          }`}
                        >
                          {qwConfigured ? '已配置' : '需配置Key'}
                        </span>
                        <span className="font-mono text-[10px] text-slate-400 tabular-nums">
                          {QWEATHER_MODEL.horizonDays}天
                        </span>
                      </div>
                    </button>

                    <button
                      type="button"
                      onClick={() => {
                        if (isQWeatherMode) {
                          onChangeModel(lastOpenMeteoModelRef.current);
                        }
                      }}
                      className={`flex flex-col items-start rounded-xl px-2.5 py-2.5 text-left transition ${
                        !isQWeatherMode
                          ? 'bg-sky-400/16 ring-1 ring-sky-400/45'
                          : 'bg-white/[0.03] ring-1 ring-white/8 hover:bg-white/[0.07]'
                      }`}
                    >
                      <div className="flex w-full items-center justify-between gap-1">
                        <div className="flex items-center gap-1.5 min-w-0">
                          <span className="h-2 w-2 rounded-full shrink-0 bg-sky-400" />
                          <span className="text-xs font-semibold text-white truncate">
                            Open-Meteo
                          </span>
                        </div>
                        {!isQWeatherMode && (
                          <Check size={13} weight="bold" className="shrink-0 text-sky-300" />
                        )}
                      </div>
                      <div className="mt-1 flex items-center gap-1.5">
                        <span className="rounded-full bg-white/8 px-1.5 py-0.2 font-mono text-[9px] text-sky-200">
                          零Key
                        </span>
                        <span className="font-mono text-[10px] text-slate-400 tabular-nums">
                          {OPEN_METEO_MODELS.length} 个模型
                        </span>
                      </div>
                    </button>
                  </div>

                  {/* QWeather Active Summary (no Open-Meteo sub-models shown) */}
                  {isQWeatherMode ? (
                    <div className="mt-2 rounded-xl bg-emerald-400/[0.08] px-3 py-2.5 ring-1 ring-emerald-400/20">
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-[11px] font-medium text-emerald-200">
                          {QWEATHER_MODEL.agency} · {QWEATHER_MODEL.resolution}
                        </span>
                        <span className="rounded-md bg-emerald-400/15 px-1.5 py-0.5 font-mono text-[10px] text-emerald-200 tabular-nums">
                          {QWEATHER_MODEL.horizonDays}天
                        </span>
                      </div>
                      <p className="mt-1 text-[10px] leading-relaxed text-slate-400">
                        {QWEATHER_MODEL.description}
                      </p>
                    </div>
                  ) : (
                    /* Open-Meteo Sub-Models (only shown when Open-Meteo is selected) */
                    <div className="mt-2.5 border-t border-white/8 pt-2">
                      <div className="mb-1.5 flex items-center justify-between px-1.5">
                        <span className="font-mono text-[10px] uppercase tracking-wider text-slate-400">
                          Open-Meteo 预报模型
                        </span>
                        <span className="font-mono text-[10px] text-sky-300/90">
                          {OPEN_METEO_MODELS.length} 个模型
                        </span>
                      </div>
                      <div className="max-h-[340px] overflow-y-auto space-y-1 pr-0.5">
                        {OPEN_METEO_MODELS.map((m) => {
                          const active = m.id === forecastModel;
                          return (
                            <button
                              key={m.id}
                              type="button"
                              onClick={() => {
                                onChangeModel(m.id);
                                setModelOpen(false);
                              }}
                              className={`flex w-full items-start justify-between gap-2.5 rounded-xl px-2.5 py-2 text-left transition ${
                                active
                                  ? 'bg-sky-400/16 ring-1 ring-sky-400/40'
                                  : 'hover:bg-white/[0.06]'
                              }`}
                            >
                              <div className="min-w-0 flex-1">
                                <div className="flex items-center gap-1.5">
                                  <span
                                    className="h-2 w-2 rounded-full shrink-0"
                                    style={{ backgroundColor: m.color }}
                                  />
                                  <span className="text-xs font-semibold text-white truncate">
                                    {m.name}
                                  </span>
                                  {m.badge && (
                                    <span className="rounded-full bg-white/8 px-1.5 py-0.2 font-mono text-[9px] text-sky-200">
                                      {m.badge}
                                    </span>
                                  )}
                                </div>
                                <div className="mt-0.5 text-[10px] text-slate-400 truncate">
                                  {m.agency} · {m.resolution}
                                </div>
                                <div className="mt-0.5 text-[10px] text-slate-500 line-clamp-1">
                                  {m.description}
                                </div>
                              </div>

                              <div className="flex shrink-0 flex-col items-end gap-1 pt-0.5">
                                <span className="rounded-md bg-white/6 px-1.5 py-0.5 font-mono text-[10px] text-slate-300 tabular-nums">
                                  {m.horizonDays}天
                                </span>
                                {active && (
                                  <Check size={13} weight="bold" className="text-sky-300" />
                                )}
                              </div>
                            </button>
                          );
                        })}
                      </div>
                    </div>
                  )}
                </div>
              )}
            </div>

            {/* Refresh */}
            <button
              type="button"
              onClick={onRefresh}
              title="刷新实时气象数据"
              aria-label="刷新实时气象数据"
              className="flex h-9 w-9 items-center justify-center rounded-full bg-white/5 text-slate-300 ring-1 ring-white/10 transition hover:bg-white/10 hover:text-white active:scale-95"
            >
              <ArrowClockwise size={15} className={loading ? 'animate-spin text-sky-400' : ''} />
            </button>

            {/* Units Dropdown */}
            <div ref={unitsBoxRef} className="relative">
              <button
                type="button"
                onClick={() => setUnitsOpen((o) => !o)}
                className="flex h-9 items-center gap-1.5 rounded-full bg-white/5 px-3 text-xs font-mono text-slate-200 ring-1 ring-white/10 transition hover:bg-white/10 active:scale-95"
                title="气象单位与全量指标"
              >
                <SlidersHorizontal size={14} className="text-sky-400" />
                <span className="hidden sm:inline">°{units.temp}</span>
              </button>

              {unitsOpen && (
                <div className="absolute right-0 top-12 z-50 w-64 rounded-2xl bg-[#070d1b]/95 p-3.5 backdrop-blur-2xl ring-1 ring-white/14 shadow-[0_24px_60px_rgba(0,0,0,0.85)] space-y-3 text-xs">
                  <div className="flex items-center justify-between">
                    <span className="text-slate-400">温度单位</span>
                    <div className="inline-flex rounded-full bg-white/6 p-0.5">
                      {(['C', 'F'] as const).map((t) => (
                        <button
                          key={t}
                          type="button"
                          onClick={() => onChangeUnits({ ...units, temp: t })}
                          className={`rounded-full px-2.5 py-1 font-mono ${
                            units.temp === t ? 'bg-sky-400/25 text-sky-200' : 'text-slate-400'
                          }`}
                        >
                          °{t}
                        </button>
                      ))}
                    </div>
                  </div>
                  <div className="flex items-center justify-between">
                    <span className="text-slate-400">风速单位</span>
                    <div className="inline-flex rounded-full bg-white/6 p-0.5">
                      {([
                        ['kmh', 'km/h'],
                        ['ms', 'm/s'],
                        ['kt', 'kt'],
                      ] as const).map(([id, lbl]) => (
                        <button
                          key={id}
                          type="button"
                          onClick={() => onChangeUnits({ ...units, wind: id })}
                          className={`rounded-full px-2 py-1 font-mono ${
                            units.wind === id ? 'bg-sky-400/25 text-sky-200' : 'text-slate-400'
                          }`}
                        >
                          {lbl}
                        </button>
                      ))}
                    </div>
                  </div>
                  <div className="flex items-center justify-between">
                    <span className="text-slate-400">气压单位</span>
                    <div className="inline-flex rounded-full bg-white/6 p-0.5">
                      {(['hPa', 'mmHg'] as const).map((p) => (
                        <button
                          key={p}
                          type="button"
                          onClick={() => onChangeUnits({ ...units, pressure: p })}
                          className={`rounded-full px-2.5 py-1 font-mono ${
                            units.pressure === p ? 'bg-sky-400/25 text-sky-200' : 'text-slate-400'
                          }`}
                        >
                          {p}
                        </button>
                      ))}
                    </div>
                  </div>
                  <div className="border-t border-white/10 pt-2.5">
                    <button
                      type="button"
                      onClick={() => {
                        setUnitsOpen(false);
                        onOpenRawMatrix();
                      }}
                      className="w-full rounded-xl bg-white/6 py-2 text-center font-medium text-sky-300 transition hover:bg-sky-400/18"
                    >
                      查看全量原始 API 指标矩阵
                    </button>
                  </div>
                </div>
              )}
            </div>

            {/* External API Keys Drawer CTA */}
            <button
              type="button"
              onClick={onOpenApiKeys}
              className="group flex h-9 items-center gap-1.5 rounded-full bg-sky-400/18 px-3.5 text-xs font-medium text-sky-100 ring-1 ring-sky-400/40 transition hover:bg-sky-400/28 active:scale-[0.98]"
            >
              <Key size={14} weight="duotone" className="text-sky-300" />
              <span className="hidden md:inline whitespace-nowrap">扩展 API</span>
              {hasAnyApiKey && (
                <span className="h-1.5 w-1.5 rounded-full bg-emerald-400" />
              )}
            </button>
          </div>
        </div>
      </div>
    </header>
  );
};
