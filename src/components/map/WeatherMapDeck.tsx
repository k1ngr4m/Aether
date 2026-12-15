import React, { Suspense, lazy, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import maplibregl from 'maplibre-gl';
import {
  CloudRain,
  Wind,
  Thermometer,
  Gauge,
  Drop,
  Cloud,
  DropHalfBottom,
  Leaf,
  Sun,
  Play,
  Pause,
  GlobeHemisphereEast,
  MapTrifold,
  Crosshair,
  Stack,
  Sparkle,
} from '@phosphor-icons/react';
import type {
  ExternalApiKeys,
  MapBaseStyleId,
  PressureLevelPoint,
  RainViewerData,
  SpatialGridData,
  WeatherMapLayerId,
} from '../../types/weather';
import { fetchRainViewerFrames, fetchSpatialWeatherGrid } from '../../services/openMeteo';
import {
  CachedFieldRenderer,
  getLayerSampleValue,
  LAYER_LEGENDS,
  sampleGridField,
  WindParticleEngine,
} from './weatherCanvasEngine';
import { degreesToCompass, formatCoordinatePair } from '../../utils/weatherMeta';

const AtmosphericGlobe3D = lazy(() =>
  import('../three/AtmosphericGlobe3D').then((m) => ({ default: m.AtmosphericGlobe3D }))
);

interface WeatherMapDeckProps {
  latitude: number;
  longitude: number;
  locationName: string;
  pressureProfile?: PressureLevelPoint[];
  apiKeys: ExternalApiKeys;
  onSelectCoordinates: (lat: number, lon: number) => void;
  onOpenApiKeys: () => void;
}

const LAYER_OPTIONS: {
  id: WeatherMapLayerId;
  label: string;
  short: string;
  icon: React.ComponentType<{ size?: number; weight?: 'regular' | 'duotone' | 'fill' }>;
  requiresOwm?: boolean;
}[] = [
  { id: 'wind', label: '风场流线', short: '风场', icon: Wind },
  { id: 'radar', label: '雷达降水', short: '雷达', icon: CloudRain },
  { id: 'temperature', label: '2m 气温', short: '气温', icon: Thermometer },
  { id: 'pressure', label: '气压等压线', short: '气压', icon: Gauge },
  { id: 'precipitation', label: '降水强度', short: '降水', icon: Drop },
  { id: 'clouds', label: '总云量', short: '云量', icon: Cloud },
  { id: 'humidity', label: '相对湿度', short: '湿度', icon: DropHalfBottom },
  { id: 'aqi', label: '空气质量 AQI', short: 'AQI', icon: Leaf },
  { id: 'uv', label: '紫外线 UV', short: 'UV', icon: Sun },
  { id: 'owm_precip', label: 'OWM 降水', short: 'OWM降水', icon: Sparkle, requiresOwm: true },
  { id: 'owm_clouds', label: 'OWM 云图', short: 'OWM云图', icon: Sparkle, requiresOwm: true },
  { id: 'owm_temp', label: 'OWM 温度', short: 'OWM温度', icon: Sparkle, requiresOwm: true },
];

function buildMapStyle(base: MapBaseStyleId): string | maplibregl.StyleSpecification {
  if (base === 'dark') {
    return 'https://tiles.openfreemap.org/styles/dark';
  }
  if (base === 'satellite') {
    return {
      version: 8,
      sources: {
        esri: {
          type: 'raster',
          tiles: [
            'https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}',
          ],
          tileSize: 256,
          attribution: '© Esri World Imagery',
        },
      },
      layers: [{ id: 'esri-sat', type: 'raster', source: 'esri' }],
    };
  }
  return {
    version: 8,
    sources: {
      amap: {
        type: 'raster',
        tiles: [
          'https://webrd01.is.autonavi.com/appmaptile?lang=zh_cn&size=1&scale=1&style=8&x={x}&y={y}&z={z}',
          'https://webrd02.is.autonavi.com/appmaptile?lang=zh_cn&size=1&scale=1&style=8&x={x}&y={y}&z={z}',
        ],
        tileSize: 256,
        attribution: '© 高德地图底图',
      },
    },
    layers: [
      {
        id: 'amap-base',
        type: 'raster',
        source: 'amap',
        paint: {
          'raster-brightness-max': 0.85,
          'raster-saturation': -0.25,
          'raster-contrast': 0.1,
        },
      },
    ],
  };
}

export const WeatherMapDeck: React.FC<WeatherMapDeckProps> = ({
  latitude,
  longitude,
  locationName,
  pressureProfile,
  apiKeys,
  onSelectCoordinates,
  onOpenApiKeys,
}) => {
  const [viewMode, setViewMode] = useState<'map' | 'globe3d'>('map');
  const [projectionMode, setProjectionMode] = useState<'mercator' | 'globe'>('mercator');
  const [baseStyle, setBaseStyle] = useState<MapBaseStyleId>('dark');
  const [activeLayer, setActiveLayer] = useState<WeatherMapLayerId>('wind');
  const [layerOpacity, setLayerOpacity] = useState<number>(0.72);
  const [gridLoading, setGridLoading] = useState(false);

  const [rainViewer, setRainViewer] = useState<RainViewerData | null>(null);
  const [radarIdx, setRadarIdx] = useState<number>(0);
  const [radarPlaying, setRadarPlaying] = useState<boolean>(false);

  const sectionRef = useRef<HTMLElement | null>(null);
  const mapContainerRef = useRef<HTMLDivElement | null>(null);
  const fieldCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const windCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const hoverTextRef = useRef<HTMLSpanElement | null>(null);
  const hoverValueRef = useRef<HTMLSpanElement | null>(null);
  const hoverExtraRef = useRef<HTMLSpanElement | null>(null);
  const defaultHudRef = useRef<HTMLSpanElement | null>(null);
  const activeHoverHudRef = useRef<HTMLSpanElement | null>(null);

  const mapRef = useRef<maplibregl.Map | null>(null);
  const markerRef = useRef<maplibregl.Marker | null>(null);
  const gridRef = useRef<SpatialGridData | null>(null);
  const fieldRendererRef = useRef<CachedFieldRenderer | null>(null);
  const windEngineRef = useRef<WindParticleEngine | null>(null);
  const isMapVisibleRef = useRef<boolean>(true);
  const isMapMovingRef = useRef<boolean>(false);

  const activeLayerRef = useRef(activeLayer);
  const opacityRef = useRef(layerOpacity);
  const projectionRef = useRef(projectionMode);
  const onSelectRef = useRef(onSelectCoordinates);
  const fetchDebounceRef = useRef<number | null>(null);
  const gridAbortRef = useRef<AbortController | null>(null);
  const prevBaseStyleRef = useRef<MapBaseStyleId>(baseStyle);
  const rainViewerFetchedRef = useRef<boolean>(false);

  useEffect(() => {
    activeLayerRef.current = activeLayer;
  }, [activeLayer]);

  useEffect(() => {
    opacityRef.current = layerOpacity;
  }, [layerOpacity]);

  useEffect(() => {
    projectionRef.current = projectionMode;
  }, [projectionMode]);

  useEffect(() => {
    onSelectRef.current = onSelectCoordinates;
  }, [onSelectCoordinates]);

  // Pause particle animation automatically when #map-deck is scrolled offscreen!
  useEffect(() => {
    const el = sectionRef.current;
    if (!el) return;
    const io = new IntersectionObserver(
      (entries) => {
        isMapVisibleRef.current = Boolean(entries[0]?.isIntersecting);
      },
      { rootMargin: '120px 0px' }
    );
    io.observe(el);
    return () => io.disconnect();
  }, []);

  // Lazy-fetch RainViewer frames ONLY when user selects the Radar layer
  useEffect(() => {
    if (activeLayer !== 'radar' || rainViewerFetchedRef.current) return;
    rainViewerFetchedRef.current = true;
    let active = true;
    fetchRainViewerFrames().then((data) => {
      if (!active || !data) return;
      setRainViewer(data);
      const lastPast = data.radarFrames.filter((f) => !f.isNowcast).length - 1;
      setRadarIdx(Math.max(0, lastPast));
    });
    return () => {
      active = false;
    };
  }, [activeLayer]);

  // Radar playback timer
  useEffect(() => {
    if (!radarPlaying || !rainViewer?.radarFrames.length || activeLayer !== 'radar') return;
    const id = window.setInterval(() => {
      setRadarIdx((prev) => (prev + 1) % rainViewer.radarFrames.length);
    }, 650);
    return () => window.clearInterval(id);
  }, [radarPlaying, rainViewer, activeLayer]);

  const redrawFieldCanvas = useCallback(() => {
    const map = mapRef.current;
    const canvas = fieldCanvasRef.current;
    const grid = gridRef.current;
    if (!map || !canvas) return;
    if (!grid) {
      const ctx = canvas.getContext('2d');
      ctx?.clearRect(0, 0, canvas.width, canvas.height);
      return;
    }
    if (!fieldRendererRef.current) {
      fieldRendererRef.current = new CachedFieldRenderer();
    }
    fieldRendererRef.current.draw(
      canvas,
      map,
      grid,
      activeLayerRef.current,
      opacityRef.current,
      projectionRef.current === 'globe'
    );
  }, []);

  const bakeWindFieldIfNeeded = useCallback(() => {
    const map = mapRef.current;
    const grid = gridRef.current;
    const wCanvas = windCanvasRef.current;
    if (!map || !grid || !wCanvas || activeLayerRef.current !== 'wind') return;
    if (!windEngineRef.current) {
      windEngineRef.current = new WindParticleEngine(wCanvas.width, wCanvas.height);
    }
    windEngineRef.current.bakeViewportField(map, grid, wCanvas.width, wCanvas.height);
  }, []);

  const refreshGridForViewport = useCallback(
    async (forceAqi = false) => {
      const map = mapRef.current;
      if (!map) return;

      // Cancel stale viewport fetch immediately
      gridAbortRef.current?.abort();
      const controller = new AbortController();
      gridAbortRef.current = controller;

      const b = map.getBounds();
      const minLat = Math.max(-78, b.getSouth() - 0.5);
      const maxLat = Math.min(78, b.getNorth() + 0.5);
      const minLon = Math.max(-178, b.getWest() - 0.5);
      const maxLon = Math.min(178, b.getEast() + 0.5);

      setGridLoading(true);
      const needAqi = forceAqi || activeLayerRef.current === 'aqi';
      const data = await fetchSpatialWeatherGrid(
        { minLat, maxLat, minLon, maxLon },
        needAqi,
        7,
        controller.signal
      );
      if (controller.signal.aborted) return;
      setGridLoading(false);
      if (data) {
        gridRef.current = data;
        redrawFieldCanvas();
        bakeWindFieldIfNeeded();
      }
    },
    [redrawFieldCanvas, bakeWindFieldIfNeeded]
  );

  // Sync raster tile overlays (RainViewer Radar or OWM optional tiles) on MapLibre
  const syncMapRasterOverlay = useCallback(() => {
    const map = mapRef.current;
    if (!map || !map.isStyleLoaded()) return;

    const layerId = 'aether-raster-weather-layer';
    const sourceId = 'aether-raster-weather-src';

    if (map.getLayer(layerId)) map.removeLayer(layerId);
    if (map.getSource(sourceId)) map.removeSource(sourceId);

    let tileUrl: string | null = null;
    if (activeLayer === 'radar' && rainViewer?.radarFrames[radarIdx]) {
      const frame = rainViewer.radarFrames[radarIdx];
      tileUrl = `${rainViewer.host}${frame.path}/256/{z}/{x}/{y}/2/1_1.png`;
    } else if (activeLayer === 'owm_precip' && apiKeys.openWeatherMap) {
      tileUrl = `https://tile.openweathermap.org/map/precipitation_new/{z}/{x}/{y}.png?appid=${apiKeys.openWeatherMap}`;
    } else if (activeLayer === 'owm_clouds' && apiKeys.openWeatherMap) {
      tileUrl = `https://tile.openweathermap.org/map/clouds_new/{z}/{x}/{y}.png?appid=${apiKeys.openWeatherMap}`;
    } else if (activeLayer === 'owm_temp' && apiKeys.openWeatherMap) {
      tileUrl = `https://tile.openweathermap.org/map/temp_new/{z}/{x}/{y}.png?appid=${apiKeys.openWeatherMap}`;
    }

    if (tileUrl) {
      map.addSource(sourceId, {
        type: 'raster',
        tiles: [tileUrl],
        tileSize: 256,
        maxzoom: 12,
      });
      map.addLayer({
        id: layerId,
        type: 'raster',
        source: sourceId,
        paint: {
          'raster-opacity': layerOpacity,
          'raster-fade-duration': 180,
        },
      });
    }
  }, [activeLayer, rainViewer, radarIdx, apiKeys.openWeatherMap, layerOpacity]);

  // Initialize MapLibre GL
  useEffect(() => {
    if (viewMode !== 'map') return;
    const container = mapContainerRef.current;
    if (!container) return;

    const map = new maplibregl.Map({
      container,
      style: buildMapStyle(baseStyle),
      center: [longitude, latitude],
      zoom: 6.2,
      pitch: 0,
      attributionControl: { compact: true },
    });
    mapRef.current = map;

    map.addControl(new maplibregl.NavigationControl({ showCompass: true }), 'top-right');

    const markerEl = document.createElement('div');
    markerEl.className = 'relative flex items-center justify-center';
    markerEl.innerHTML = `
      <span class="absolute h-8 w-8 rounded-full bg-sky-400/25 animate-ping"></span>
      <span class="relative h-3.5 w-3.5 rounded-full bg-sky-300 ring-4 ring-sky-400/40 shadow-[0_0_18px_#38bdf8]"></span>
    `;
    const marker = new maplibregl.Marker({ element: markerEl })
      .setLngLat([longitude, latitude])
      .addTo(map);
    markerRef.current = marker;

    const syncCanvasSizes = () => {
      const rect = container.getBoundingClientRect();
      const w = Math.max(1, Math.floor(rect.width));
      const h = Math.max(1, Math.floor(rect.height));
      if (fieldCanvasRef.current) {
        fieldCanvasRef.current.width = w;
        fieldCanvasRef.current.height = h;
      }
      if (windCanvasRef.current) {
        windCanvasRef.current.width = w;
        windCanvasRef.current.height = h;
      }
      windEngineRef.current = new WindParticleEngine(w, h);
      redrawFieldCanvas();
      bakeWindFieldIfNeeded();
    };

    map.on('load', () => {
      try {
        map.setProjection({ type: projectionRef.current });
      } catch {
        // Fallback if projection unsupported
      }
      syncCanvasSizes();
      refreshGridForViewport();
      syncMapRasterOverlay();
    });

    map.on('style.load', () => {
      try {
        map.setProjection({ type: projectionRef.current });
      } catch {
        // ignore
      }
      syncMapRasterOverlay();
      redrawFieldCanvas();
    });

    map.on('movestart', () => {
      isMapMovingRef.current = true;
      windEngineRef.current?.invalidate();
      const wCtx = windCanvasRef.current?.getContext('2d');
      if (wCtx && windCanvasRef.current) {
        wCtx.clearRect(0, 0, windCanvasRef.current.width, windCanvasRef.current.height);
      }
    });

    map.on('move', () => {
      // Cached O(1) drawImage blit (< 0.2ms!)
      redrawFieldCanvas();
    });

    map.on('moveend', () => {
      isMapMovingRef.current = false;
      bakeWindFieldIfNeeded();
      if (fetchDebounceRef.current) window.clearTimeout(fetchDebounceRef.current);
      fetchDebounceRef.current = window.setTimeout(() => {
        refreshGridForViewport();
      }, 420);
    });

    map.on('resize', syncCanvasSizes);

    map.on('click', (e) => {
      const lat = Number(e.lngLat.lat.toFixed(4));
      const lon = Number(e.lngLat.lng.toFixed(4));
      onSelectRef.current(lat, lon);
    });

    // Zero-React-re-render rAF-throttled Hover Telemetry HUD
    let hoverRafId = 0;
    let pendingHover: { lat: number; lon: number } | null = null;

    const flushHoverHud = () => {
      hoverRafId = 0;
      const pt = pendingHover;
      if (!pt || !activeHoverHudRef.current || !defaultHudRef.current) return;
      defaultHudRef.current.style.display = 'none';
      activeHoverHudRef.current.style.display = 'inline-flex';

      if (hoverTextRef.current) {
        hoverTextRef.current.textContent = formatCoordinatePair(pt.lat, pt.lon);
      }
      const grid = gridRef.current;
      if (!grid) {
        if (hoverValueRef.current) hoverValueRef.current.textContent = '采样中...';
        if (hoverExtraRef.current) hoverExtraRef.current.textContent = '';
        return;
      }
      const sample = sampleGridField(grid, pt.lat, pt.lon);
      if (!sample) {
        if (hoverValueRef.current) hoverValueRef.current.textContent = '超出采样区';
        if (hoverExtraRef.current) hoverExtraRef.current.textContent = '';
        return;
      }
      const l = activeLayerRef.current;
      const val = getLayerSampleValue(sample, l);
      const legend = LAYER_LEGENDS[l];
      let valueText = `${val.toFixed(1)} ${legend.unit}`;
      let extraText = '';
      if (l === 'wind') {
        const dir = (Math.atan2(sample.u, sample.v) * 180) / Math.PI + 180;
        const c = degreesToCompass(dir);
        valueText = `${sample.windSpeed.toFixed(1)} km/h`;
        extraText = `${c.zh}风 · ${sample.temperature.toFixed(1)}°C`;
      } else if (l === 'radar') {
        valueText = `${sample.precipitation.toFixed(1)} mm/h`;
        extraText = `气温 ${sample.temperature.toFixed(1)}°C · 湿度 ${Math.round(sample.humidity)}%`;
      }
      if (hoverValueRef.current) hoverValueRef.current.textContent = valueText;
      if (hoverExtraRef.current) hoverExtraRef.current.textContent = extraText;
    };

    map.on('mousemove', (e) => {
      pendingHover = { lat: e.lngLat.lat, lon: e.lngLat.lng };
      if (!hoverRafId) {
        hoverRafId = requestAnimationFrame(flushHoverHud);
      }
    });

    map.on('mouseout', () => {
      pendingHover = null;
      if (hoverRafId) {
        cancelAnimationFrame(hoverRafId);
        hoverRafId = 0;
      }
      if (defaultHudRef.current) defaultHudRef.current.style.display = 'inline';
      if (activeHoverHudRef.current) activeHoverHudRef.current.style.display = 'none';
    });

    // Wind particle animation loop (pauses completely when offscreen, hidden, moving, or non-wind layer!)
    let rafId = 0;
    const tickWind = () => {
      rafId = requestAnimationFrame(tickWind);
      if (document.hidden || !isMapVisibleRef.current || isMapMovingRef.current) return;
      const wCanvas = windCanvasRef.current;
      if (!wCanvas) return;
      const ctx = wCanvas.getContext('2d');
      if (!ctx) return;
      if (activeLayerRef.current !== 'wind' || !gridRef.current) {
        return;
      }
      windEngineRef.current?.step(ctx, wCanvas.width, wCanvas.height);
    };
    rafId = requestAnimationFrame(tickWind);

    return () => {
      cancelAnimationFrame(rafId);
      if (hoverRafId) cancelAnimationFrame(hoverRafId);
      if (fetchDebounceRef.current) window.clearTimeout(fetchDebounceRef.current);
      gridAbortRef.current?.abort();
      marker.remove();
      map.remove();
      mapRef.current = null;
      markerRef.current = null;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [viewMode]);

  // Fly map when selected location changes
  useEffect(() => {
    if (viewMode !== 'map') return;
    const map = mapRef.current;
    if (!map) return;
    markerRef.current?.setLngLat([longitude, latitude]);
    map.flyTo({
      center: [longitude, latitude],
      zoom: Math.max(map.getZoom(), 6.2),
      duration: 1050,
      essential: true,
    });
  }, [latitude, longitude, viewMode]);

  // Base style change (skip redundant initial mount call)
  useEffect(() => {
    const map = mapRef.current;
    if (!map || viewMode !== 'map') return;
    if (prevBaseStyleRef.current === baseStyle) return;
    prevBaseStyleRef.current = baseStyle;
    map.setStyle(buildMapStyle(baseStyle));
  }, [baseStyle, viewMode]);

  // Projection change
  useEffect(() => {
    const map = mapRef.current;
    if (!map || viewMode !== 'map') return;
    try {
      map.setProjection({ type: projectionMode });
      if (projectionMode === 'globe' && map.getZoom() > 4.2) {
        map.easeTo({ zoom: 3.1, duration: 750 });
      }
    } catch {
      // ignore
    }
  }, [projectionMode, viewMode]);

  // Active layer or opacity change
  useEffect(() => {
    if (viewMode !== 'map') return;
    syncMapRasterOverlay();
    redrawFieldCanvas();
    const wCanvas = windCanvasRef.current;
    if (activeLayer === 'wind') {
      bakeWindFieldIfNeeded();
    } else if (wCanvas) {
      wCanvas.getContext('2d')?.clearRect(0, 0, wCanvas.width, wCanvas.height);
    }
    if (activeLayer === 'aqi' && gridRef.current && gridRef.current.points[0]?.aqi === null) {
      refreshGridForViewport(true);
    }
  }, [
    activeLayer,
    layerOpacity,
    radarIdx,
    syncMapRasterOverlay,
    redrawFieldCanvas,
    bakeWindFieldIfNeeded,
    refreshGridForViewport,
    viewMode,
  ]);

  const currentLegend = useMemo(() => LAYER_LEGENDS[activeLayer], [activeLayer]);

  const activeRadarTimeStr = useMemo(() => {
    const frame = rainViewer?.radarFrames[radarIdx];
    if (!frame) return '--:--';
    const d = new Date(frame.time * 1000);
    return `${d.toLocaleTimeString('zh-CN', { hour: '2-digit', minute: '2-digit' })}${frame.isNowcast ? ' (临近预报)' : ' (实况)'}`;
  }, [rainViewer, radarIdx]);

  const handleLayerSelect = (opt: (typeof LAYER_OPTIONS)[number]) => {
    if (opt.requiresOwm && !apiKeys.openWeatherMap) {
      onOpenApiKeys();
      return;
    }
    setActiveLayer(opt.id);
    if (opt.id !== 'radar') setRadarPlaying(false);
  };

  return (
    <section id="map-deck" ref={sectionRef} className="scroll-mt-24">
      <div className="mb-6 flex flex-wrap items-end justify-between gap-4">
        <div>
          <h2 className="text-2xl md:text-3xl font-semibold tracking-tight text-white">
            多维气象图层与空间观测台
          </h2>
          <p className="mt-1.5 text-sm text-slate-400">
            点击地图或 3D 球面任意坐标即可切换全站气象实况，精确至小数点后四位经纬度。
          </p>
        </div>

        {/* View Mode & Base Map Controls */}
        <div className="flex flex-wrap items-center gap-2">
          <div className="inline-flex rounded-full bg-slate-900/90 p-1 ring-1 ring-white/10">
            <button
              type="button"
              onClick={() => setViewMode('map')}
              className={`flex items-center gap-1.5 rounded-full px-3.5 py-1.5 text-xs font-medium transition-all duration-300 ease-[cubic-bezier(0.32,0.72,0,1)] ${
                viewMode === 'map'
                  ? 'bg-sky-400/20 text-sky-200 ring-1 ring-sky-400/40'
                  : 'text-slate-400 hover:text-slate-200'
              }`}
            >
              <MapTrifold size={15} />
              多图层地图
            </button>
            <button
              type="button"
              onClick={() => setViewMode('globe3d')}
              className={`flex items-center gap-1.5 rounded-full px-3.5 py-1.5 text-xs font-medium transition-all duration-300 ease-[cubic-bezier(0.32,0.72,0,1)] ${
                viewMode === 'globe3d'
                  ? 'bg-sky-400/20 text-sky-200 ring-1 ring-sky-400/40'
                  : 'text-slate-400 hover:text-slate-200'
              }`}
            >
              <GlobeHemisphereEast size={15} />
              3D 晨昏地球仪
            </button>
          </div>

          {viewMode === 'map' && (
            <>
              <div className="inline-flex rounded-full bg-slate-900/90 p-1 ring-1 ring-white/10 text-xs">
                {([
                  ['dark', '暗夜矢量'],
                  ['satellite', '高清卫星'],
                  ['amap', '中文街道'],
                ] as const).map(([id, label]) => (
                  <button
                    key={id}
                    type="button"
                    onClick={() => setBaseStyle(id)}
                    className={`rounded-full px-3 py-1.5 font-medium transition-all duration-300 ${
                      baseStyle === id
                        ? 'bg-white/12 text-white'
                        : 'text-slate-400 hover:text-slate-200'
                    }`}
                  >
                    {label}
                  </button>
                ))}
              </div>

              <button
                type="button"
                onClick={() => setProjectionMode((p) => (p === 'mercator' ? 'globe' : 'mercator'))}
                className="flex items-center gap-1.5 rounded-full bg-slate-900/90 px-3.5 py-2 text-xs font-medium text-slate-200 ring-1 ring-white/10 transition hover:ring-sky-400/40 active:scale-[0.98]"
              >
                <Stack size={14} className="text-sky-400" />
                {projectionMode === 'globe' ? '3D 球体投影' : '2D 墨卡托'}
              </button>
            </>
          )}
        </div>
      </div>

      <div className="bezel-outer">
        <div className="bezel-inner overflow-hidden">
          {viewMode === 'globe3d' ? (
            <div className="h-[540px] md:h-[600px]">
              <Suspense
                fallback={
                  <div className="flex h-full w-full items-center justify-center rounded-[calc(1.65rem-5px)] bg-[#060d1c]">
                    <div className="h-56 w-56 rounded-full skeleton-shimmer" />
                  </div>
                }
              >
                <AtmosphericGlobe3D
                  latitude={latitude}
                  longitude={longitude}
                  locationName={locationName}
                  pressureProfile={pressureProfile}
                  onPickCoordinate={onSelectCoordinates}
                />
              </Suspense>
            </div>
          ) : (
            <div className="relative h-[540px] md:h-[620px] w-full">
              {/* MapLibre Canvas */}
              <div ref={mapContainerRef} className="absolute inset-0 h-full w-full" />

              {/* Spatial Field Heatmap + Isobars Overlay Canvas */}
              <canvas
                ref={fieldCanvasRef}
                className="pointer-events-none absolute inset-0 h-full w-full z-10"
              />

              {/* Animated Wind Streamline Particle Canvas */}
              <canvas
                ref={windCanvasRef}
                className="pointer-events-none absolute inset-0 h-full w-full z-20"
              />

              {/* Left Floating Layer Selector Dock */}
              <div className="absolute top-4 left-4 z-30 flex max-h-[calc(100%-8rem)] flex-col gap-1.5 overflow-y-auto rounded-2xl bg-slate-950/78 p-2 backdrop-blur-xl ring-1 ring-white/12">
                {LAYER_OPTIONS.map((opt) => {
                  const Icon = opt.icon;
                  const active = activeLayer === opt.id;
                  const locked = Boolean(opt.requiresOwm && !apiKeys.openWeatherMap);
                  return (
                    <button
                      key={opt.id}
                      type="button"
                      onClick={() => handleLayerSelect(opt)}
                      className={`group flex items-center gap-2 rounded-xl px-3 py-2 text-left text-xs font-medium transition-all duration-300 ease-[cubic-bezier(0.32,0.72,0,1)] ${
                        active
                          ? 'bg-sky-400/20 text-sky-200 ring-1 ring-sky-400/45 shadow-[0_0_20px_-6px_rgba(56,189,248,0.5)]'
                          : 'text-slate-300 hover:bg-white/8 hover:text-white'
                      }`}
                    >
                      <Icon size={16} weight={active ? 'fill' : 'duotone'} />
                      <span className="whitespace-nowrap">{opt.label}</span>
                      {locked && (
                        <span className="ml-auto rounded bg-white/8 px-1.5 py-0.5 text-[9px] font-mono text-slate-400">
                          KEY
                        </span>
                      )}
                    </button>
                  );
                })}
              </div>

              {/* Top-Center Zero-Re-Render Live Hover Probe HUD */}
              <div className="pointer-events-none absolute top-4 left-1/2 z-30 -translate-x-1/2 hidden sm:flex items-center gap-3 rounded-full bg-slate-950/80 px-4 py-2 text-xs backdrop-blur-xl ring-1 ring-white/12">
                <Crosshair size={14} className="text-sky-400 shrink-0" />
                <span ref={activeHoverHudRef} style={{ display: 'none' }} className="items-center gap-3">
                  <span ref={hoverTextRef} className="font-mono text-slate-300 tabular-nums" />
                  <span className="h-3 w-px bg-white/15" />
                  <span ref={hoverValueRef} className="font-mono font-semibold text-sky-300 tabular-nums" />
                  <span ref={hoverExtraRef} className="text-slate-400" />
                </span>
                <span ref={defaultHudRef} className="text-slate-300">
                  当前锚点：<strong className="text-white">{locationName}</strong>{' '}
                  <span className="font-mono text-slate-400 tabular-nums">
                    ({formatCoordinatePair(latitude, longitude)})
                  </span>
                  {gridLoading && <span className="ml-2 text-sky-400">· 格点更新中</span>}
                </span>
              </div>

              {/* Radar Playback Scrubber (when Radar layer active) */}
              {activeLayer === 'radar' && rainViewer && rainViewer.radarFrames.length > 0 && (
                <div className="absolute bottom-20 left-1/2 z-30 flex -translate-x-1/2 items-center gap-3 rounded-full bg-slate-950/85 px-4 py-2 backdrop-blur-xl ring-1 ring-white/12 w-[min(92%,460px)]">
                  <button
                    type="button"
                    onClick={() => setRadarPlaying((p) => !p)}
                    className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-sky-400/20 text-sky-300 ring-1 ring-sky-400/40 transition hover:bg-sky-400/30 active:scale-95"
                    aria-label={radarPlaying ? '暂停雷达动画' : '播放雷达动画'}
                  >
                    {radarPlaying ? <Pause size={13} weight="fill" /> : <Play size={13} weight="fill" />}
                  </button>
                  <input
                    type="range"
                    min={0}
                    max={rainViewer.radarFrames.length - 1}
                    value={radarIdx}
                    onChange={(e) => {
                      setRadarPlaying(false);
                      setRadarIdx(Number(e.target.value));
                    }}
                    className="h-1 flex-1 accent-sky-400 cursor-pointer"
                  />
                  <span className="shrink-0 font-mono text-[11px] text-sky-200 tabular-nums">
                    {activeRadarTimeStr}
                  </span>
                </div>
              )}

              {/* Bottom Bar: Color Legend + Opacity Control */}
              <div className="absolute bottom-4 left-4 right-4 z-30 flex flex-wrap items-center justify-between gap-3 rounded-2xl bg-slate-950/82 px-4 py-2.5 backdrop-blur-xl ring-1 ring-white/12">
                <div className="flex flex-wrap items-center gap-3">
                  <div>
                    <div className="text-xs font-medium text-white">{currentLegend.title}</div>
                    <div className="text-[10px] text-slate-400">{currentLegend.sourceNote}</div>
                  </div>
                  <div className="flex items-center gap-1">
                    {currentLegend.stops.map((st) => (
                      <div key={st.label} className="flex flex-col items-center gap-0.5">
                        <span
                          className="h-2 w-8 rounded-full"
                          style={{ backgroundColor: st.color }}
                        />
                        <span className="font-mono text-[9px] text-slate-400 tabular-nums">
                          {st.label}
                        </span>
                      </div>
                    ))}
                  </div>
                </div>

                <div className="flex items-center gap-3 text-xs text-slate-400">
                  <label className="flex items-center gap-2">
                    <span>图层透明度</span>
                    <input
                      type="range"
                      min={0.2}
                      max={0.95}
                      step={0.05}
                      value={layerOpacity}
                      onChange={(e) => setLayerOpacity(Number(e.target.value))}
                      className="w-20 accent-sky-400 cursor-pointer"
                    />
                    <span className="w-8 font-mono text-slate-200 tabular-nums">
                      {Math.round(layerOpacity * 100)}%
                    </span>
                  </label>
                </div>
              </div>
            </div>
          )}
        </div>
      </div>
    </section>
  );
};
