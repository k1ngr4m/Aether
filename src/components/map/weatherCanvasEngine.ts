import type maplibregl from 'maplibre-gl';
import type { SpatialGridData, WeatherMapLayerId } from '../../types/weather';

type RGBA = [number, number, number, number];

interface ColorStop {
  v: number;
  c: RGBA;
}

export interface LayerLegendSpec {
  id: WeatherMapLayerId;
  title: string;
  unit: string;
  stops: { label: string; color: string }[];
  sourceNote: string;
}

const COLOR_RAMPS: Record<string, ColorStop[]> = {
  temperature: [
    { v: -28, c: [99, 102, 241, 185] },
    { v: -14, c: [59, 130, 246, 175] },
    { v: -2, c: [56, 189, 248, 165] },
    { v: 10, c: [45, 212, 191, 160] },
    { v: 20, c: [163, 230, 53, 165] },
    { v: 28, c: [250, 204, 21, 175] },
    { v: 35, c: [249, 115, 22, 185] },
    { v: 43, c: [239, 68, 68, 195] },
  ],
  wind: [
    { v: 0, c: [15, 23, 42, 45] },
    { v: 10, c: [56, 189, 248, 95] },
    { v: 25, c: [52, 211, 153, 125] },
    { v: 42, c: [250, 204, 21, 150] },
    { v: 65, c: [249, 115, 22, 170] },
    { v: 95, c: [239, 68, 68, 190] },
  ],
  pressure: [
    { v: 985, c: [129, 140, 248, 165] },
    { v: 1002, c: [56, 189, 248, 140] },
    { v: 1013, c: [45, 212, 191, 120] },
    { v: 1024, c: [250, 204, 21, 145] },
    { v: 1038, c: [249, 115, 22, 170] },
  ],
  precipitation: [
    { v: 0, c: [0, 0, 0, 0] },
    { v: 0.1, c: [56, 189, 248, 110] },
    { v: 1.5, c: [37, 99, 235, 160] },
    { v: 5, c: [168, 85, 247, 185] },
    { v: 15, c: [244, 63, 94, 205] },
  ],
  clouds: [
    { v: 0, c: [15, 23, 42, 0] },
    { v: 25, c: [148, 163, 184, 60] },
    { v: 60, c: [203, 213, 225, 120] },
    { v: 100, c: [241, 245, 249, 180] },
  ],
  humidity: [
    { v: 10, c: [217, 119, 6, 130] },
    { v: 40, c: [250, 204, 21, 110] },
    { v: 65, c: [56, 189, 248, 135] },
    { v: 95, c: [37, 99, 235, 175] },
  ],
  aqi: [
    { v: 0, c: [16, 185, 129, 115] },
    { v: 50, c: [52, 211, 153, 130] },
    { v: 100, c: [250, 204, 21, 150] },
    { v: 150, c: [249, 115, 22, 170] },
    { v: 200, c: [239, 68, 68, 185] },
    { v: 300, c: [168, 85, 247, 200] },
  ],
  uv: [
    { v: 0, c: [15, 23, 42, 20] },
    { v: 2, c: [52, 211, 153, 115] },
    { v: 5, c: [250, 204, 21, 145] },
    { v: 8, c: [249, 115, 22, 170] },
    { v: 11, c: [217, 70, 239, 195] },
  ],
};

export const LAYER_LEGENDS: Record<WeatherMapLayerId, LayerLegendSpec> = {
  radar: {
    id: 'radar',
    title: '全球实时降水雷达 (dBZ)',
    unit: 'dBZ',
    stops: [
      { label: '微雨', color: '#38bdf8' },
      { label: '小雨', color: '#2563eb' },
      { label: '中雨', color: '#22c55e' },
      { label: '大雨', color: '#facc15' },
      { label: '暴雨', color: '#f97316' },
      { label: '强对流', color: '#ef4444' },
    ],
    sourceNote: 'RainViewer 实时多普勒雷达拼接',
  },
  wind: {
    id: 'wind',
    title: '10m 风场流线与风速',
    unit: 'km/h',
    stops: [
      { label: '0', color: '#1e293b' },
      { label: '15', color: '#38bdf8' },
      { label: '30', color: '#34d399' },
      { label: '50', color: '#facc15' },
      { label: '75', color: '#f97316' },
      { label: '100+', color: '#ef4444' },
    ],
    sourceNote: 'Open-Meteo 实时矢量风场插值',
  },
  temperature: {
    id: 'temperature',
    title: '近地面 2m 气温分布',
    unit: '°C',
    stops: [
      { label: '-25°', color: '#6366f1' },
      { label: '-10°', color: '#3b82f6' },
      { label: '0°', color: '#38bdf8' },
      { label: '12°', color: '#2dd4bf' },
      { label: '24°', color: '#facc15' },
      { label: '35°+', color: '#ef4444' },
    ],
    sourceNote: 'Open-Meteo 实时格点双线性热力场',
  },
  pressure: {
    id: 'pressure',
    title: '海平面气压与等压线',
    unit: 'hPa',
    stops: [
      { label: '985', color: '#818cf8' },
      { label: '1000', color: '#38bdf8' },
      { label: '1013', color: '#2dd4bf' },
      { label: '1024', color: '#facc15' },
      { label: '1038', color: '#f97316' },
    ],
    sourceNote: 'Open-Meteo 气压场 + 2 hPa 等压线',
  },
  precipitation: {
    id: 'precipitation',
    title: '当前小时降水强度',
    unit: 'mm/h',
    stops: [
      { label: '0.1', color: '#38bdf8' },
      { label: '1.5', color: '#2563eb' },
      { label: '5', color: '#a855f7' },
      { label: '15+', color: '#f43f5e' },
    ],
    sourceNote: 'Open-Meteo 格点实况降水',
  },
  clouds: {
    id: 'clouds',
    title: '总云量覆盖率',
    unit: '%',
    stops: [
      { label: '0%', color: '#0f172a' },
      { label: '30%', color: '#64748b' },
      { label: '65%', color: '#cbd5e1' },
      { label: '100%', color: '#f8fafc' },
    ],
    sourceNote: 'Open-Meteo 总云量空间分布',
  },
  humidity: {
    id: 'humidity',
    title: '相对湿度场',
    unit: '%',
    stops: [
      { label: '15%', color: '#d97706' },
      { label: '45%', color: '#facc15' },
      { label: '70%', color: '#38bdf8' },
      { label: '95%', color: '#2563eb' },
    ],
    sourceNote: 'Open-Meteo 2m 相对湿度',
  },
  aqi: {
    id: 'aqi',
    title: '空气质量指数 (US AQI)',
    unit: 'AQI',
    stops: [
      { label: '优 25', color: '#10b981' },
      { label: '良 75', color: '#facc15' },
      { label: '轻 125', color: '#f97316' },
      { label: '中 175', color: '#ef4444' },
      { label: '重 250+', color: '#a855f7' },
    ],
    sourceNote: 'Open-Meteo 空气质量空间场',
  },
  uv: {
    id: 'uv',
    title: '紫外线指数 (UV Index)',
    unit: 'UV',
    stops: [
      { label: '0', color: '#1e293b' },
      { label: '3', color: '#34d399' },
      { label: '6', color: '#facc15' },
      { label: '8', color: '#f97316' },
      { label: '11+', color: '#d946ef' },
    ],
    sourceNote: 'Open-Meteo 实时紫外辐射场',
  },
  owm_precip: {
    id: 'owm_precip',
    title: 'OWM 全球降水瓦片',
    unit: 'mm',
    stops: [
      { label: '微', color: '#38bdf8' },
      { label: '中', color: '#2563eb' },
      { label: '强', color: '#a855f7' },
    ],
    sourceNote: 'OpenWeatherMap 扩展图层',
  },
  owm_clouds: {
    id: 'owm_clouds',
    title: 'OWM 全球云图瓦片',
    unit: '%',
    stops: [
      { label: '少云', color: '#64748b' },
      { label: '厚云', color: '#f8fafc' },
    ],
    sourceNote: 'OpenWeatherMap 扩展图层',
  },
  owm_temp: {
    id: 'owm_temp',
    title: 'OWM 全球温度瓦片',
    unit: '°C',
    stops: [
      { label: '冷', color: '#3b82f6' },
      { label: '暖', color: '#facc15' },
      { label: '热', color: '#ef4444' },
    ],
    sourceNote: 'OpenWeatherMap 扩展图层',
  },
};

function sampleColorInto(
  rampKey: string,
  val: number,
  out: Uint8ClampedArray,
  offset: number,
  opacity: number
) {
  const stops = COLOR_RAMPS[rampKey] ?? COLOR_RAMPS.temperature;
  if (val <= stops[0].v) {
    const c = stops[0].c;
    out[offset] = c[0];
    out[offset + 1] = c[1];
    out[offset + 2] = c[2];
    out[offset + 3] = Math.round(c[3] * opacity);
    return;
  }
  const last = stops[stops.length - 1];
  if (val >= last.v) {
    const c = last.c;
    out[offset] = c[0];
    out[offset + 1] = c[1];
    out[offset + 2] = c[2];
    out[offset + 3] = Math.round(c[3] * opacity);
    return;
  }
  for (let i = 0; i < stops.length - 1; i++) {
    const a = stops[i];
    const b = stops[i + 1];
    if (val >= a.v && val <= b.v) {
      const t = (val - a.v) / Math.max(1e-6, b.v - a.v);
      out[offset] = Math.round(a.c[0] + (b.c[0] - a.c[0]) * t);
      out[offset + 1] = Math.round(a.c[1] + (b.c[1] - a.c[1]) * t);
      out[offset + 2] = Math.round(a.c[2] + (b.c[2] - a.c[2]) * t);
      out[offset + 3] = Math.round((a.c[3] + (b.c[3] - a.c[3]) * t) * opacity);
      return;
    }
  }
}

export interface InterpolatedSample {
  temperature: number;
  windSpeed: number;
  u: number;
  v: number;
  pressure: number;
  precipitation: number;
  clouds: number;
  humidity: number;
  uv: number;
  aqi: number;
}

export function sampleGridField(
  grid: SpatialGridData,
  lat: number,
  lon: number
): InterpolatedSample | null {
  const { rows, cols, minLat, maxLat, minLon, maxLon, points } = grid;
  if (lat < minLat || lat > maxLat || lon < minLon || lon > maxLon) return null;

  const fy = ((lat - minLat) / Math.max(1e-6, maxLat - minLat)) * (rows - 1);
  const fx = ((lon - minLon) / Math.max(1e-6, maxLon - minLon)) * (cols - 1);
  const r0 = Math.max(0, Math.min(rows - 2, Math.floor(fy)));
  const c0 = Math.max(0, Math.min(cols - 2, Math.floor(fx)));
  const ty = Math.max(0, Math.min(1, fy - r0));
  const tx = Math.max(0, Math.min(1, fx - c0));

  const p00 = points[r0 * cols + c0];
  const p10 = points[r0 * cols + (c0 + 1)];
  const p01 = points[(r0 + 1) * cols + c0];
  const p11 = points[(r0 + 1) * cols + (c0 + 1)];
  if (!p00 || !p10 || !p01 || !p11) return null;

  const w00 = (1 - tx) * (1 - ty);
  const w10 = tx * (1 - ty);
  const w01 = (1 - tx) * ty;
  const w11 = tx * ty;

  const u = p00.u * w00 + p10.u * w10 + p01.u * w01 + p11.u * w11;
  const v = p00.v * w00 + p10.v * w10 + p01.v * w01 + p11.v * w11;

  return {
    temperature: p00.temperature * w00 + p10.temperature * w10 + p01.temperature * w01 + p11.temperature * w11,
    windSpeed: Math.hypot(u, v),
    u,
    v,
    pressure: p00.pressure * w00 + p10.pressure * w10 + p01.pressure * w01 + p11.pressure * w11,
    precipitation: p00.precipitation * w00 + p10.precipitation * w10 + p01.precipitation * w01 + p11.precipitation * w11,
    clouds: p00.clouds * w00 + p10.clouds * w10 + p01.clouds * w01 + p11.clouds * w11,
    humidity: p00.humidity * w00 + p10.humidity * w10 + p01.humidity * w01 + p11.humidity * w11,
    uv: p00.uv * w00 + p10.uv * w10 + p01.uv * w01 + p11.uv * w11,
    aqi:
      (p00.aqi ?? 35) * w00 +
      (p10.aqi ?? 35) * w10 +
      (p01.aqi ?? 35) * w01 +
      (p11.aqi ?? 35) * w11,
  };
}

/** Zero-allocation scalar sampler for fast rasterization */
function sampleLayerScalar(
  grid: SpatialGridData,
  lat: number,
  lon: number,
  layer: WeatherMapLayerId
): number {
  const { rows, cols, minLat, maxLat, minLon, maxLon, points } = grid;
  const fy = ((lat - minLat) / Math.max(1e-6, maxLat - minLat)) * (rows - 1);
  const fx = ((lon - minLon) / Math.max(1e-6, maxLon - minLon)) * (cols - 1);
  const r0 = Math.max(0, Math.min(rows - 2, Math.floor(fy)));
  const c0 = Math.max(0, Math.min(cols - 2, Math.floor(fx)));
  const ty = Math.max(0, Math.min(1, fy - r0));
  const tx = Math.max(0, Math.min(1, fx - c0));

  const p00 = points[r0 * cols + c0];
  const p10 = points[r0 * cols + (c0 + 1)];
  const p01 = points[(r0 + 1) * cols + c0];
  const p11 = points[(r0 + 1) * cols + (c0 + 1)];

  const w00 = (1 - tx) * (1 - ty);
  const w10 = tx * (1 - ty);
  const w01 = (1 - tx) * ty;
  const w11 = tx * ty;

  switch (layer) {
    case 'temperature':
      return p00.temperature * w00 + p10.temperature * w10 + p01.temperature * w01 + p11.temperature * w11;
    case 'wind': {
      const u = p00.u * w00 + p10.u * w10 + p01.u * w01 + p11.u * w11;
      const v = p00.v * w00 + p10.v * w10 + p01.v * w01 + p11.v * w11;
      return Math.hypot(u, v);
    }
    case 'pressure':
      return p00.pressure * w00 + p10.pressure * w10 + p01.pressure * w01 + p11.pressure * w11;
    case 'precipitation':
      return p00.precipitation * w00 + p10.precipitation * w10 + p01.precipitation * w01 + p11.precipitation * w11;
    case 'clouds':
      return p00.clouds * w00 + p10.clouds * w10 + p01.clouds * w01 + p11.clouds * w11;
    case 'humidity':
      return p00.humidity * w00 + p10.humidity * w10 + p01.humidity * w01 + p11.humidity * w11;
    case 'aqi':
      return (
        (p00.aqi ?? 35) * w00 +
        (p10.aqi ?? 35) * w10 +
        (p01.aqi ?? 35) * w01 +
        (p11.aqi ?? 35) * w11
      );
    case 'uv':
      return p00.uv * w00 + p10.uv * w10 + p01.uv * w01 + p11.uv * w11;
    default:
      return 0;
  }
}

export function getLayerSampleValue(sample: InterpolatedSample, layer: WeatherMapLayerId): number {
  switch (layer) {
    case 'temperature':
      return sample.temperature;
    case 'wind':
      return sample.windSpeed;
    case 'pressure':
      return sample.pressure;
    case 'precipitation':
      return sample.precipitation;
    case 'clouds':
      return sample.clouds;
    case 'humidity':
      return sample.humidity;
    case 'aqi':
      return sample.aqi;
    case 'uv':
      return sample.uv;
    default:
      return sample.temperature;
  }
}

function latToMercatorY(latDeg: number): number {
  const rad = (Math.max(-85, Math.min(85, latDeg)) * Math.PI) / 180;
  return Math.log(Math.tan(Math.PI / 4 + rad / 2));
}

function mercatorYToLat(y: number): number {
  return ((2 * Math.atan(Math.exp(y)) - Math.PI / 2) * 180) / Math.PI;
}

/**
 * Reusable Offscreen Heatmap Rasterizer:
 * Pre-renders the spatial scalar field ONCE in Web Mercator texture space whenever
 * the grid or active layer changes. During map pan/zoom (`move`), redrawing is a
 * single GPU-accelerated `ctx.drawImage()` (< 0.2ms, zero `unproject`, zero GC!).
 */
export class CachedFieldRenderer {
  private offCanvas: HTMLCanvasElement;
  private offCtx: CanvasRenderingContext2D;
  private cacheKey = '';
  private texW = 144;
  private texH = 144;

  // Cached pressure isobar segments in [lonA, latA, lonB, latB] geo coords
  private cachedIsoGridId = 0;
  private cachedIsobars: { iso: number; segments: [number, number, number, number][]; labelPos: [number, number] | null }[] = [];
  private cachedHL: { maxPt: { lon: number; lat: number; pressure: number }; minPt: { lon: number; lat: number; pressure: number }; spread: number } | null = null;

  constructor() {
    this.offCanvas = document.createElement('canvas');
    this.offCanvas.width = this.texW;
    this.offCanvas.height = this.texH;
    this.offCtx = this.offCanvas.getContext('2d')!;
  }

  private ensureRaster(grid: SpatialGridData, layer: WeatherMapLayerId) {
    const key = `${grid.fetchedAt}:${layer}`;
    if (this.cacheKey === key) return;
    this.cacheKey = key;

    const w = this.texW;
    const h = this.texH;
    const img = this.offCtx.createImageData(w, h);
    const data = img.data;

    const yTop = latToMercatorY(grid.maxLat);
    const yBot = latToMercatorY(grid.minLat);

    for (let sy = 0; sy < h; sy++) {
      const ty = sy / (h - 1);
      const mercY = yTop + (yBot - yTop) * ty;
      const lat = mercatorYToLat(mercY);
      for (let sx = 0; sx < w; sx++) {
        const tx = sx / (w - 1);
        const lon = grid.minLon + (grid.maxLon - grid.minLon) * tx;
        const val = sampleLayerScalar(grid, lat, lon, layer);
        sampleColorInto(layer, val, data, (sy * w + sx) * 4, 1.0);
      }
    }
    this.offCtx.putImageData(img, 0, 0);
  }

  private ensureIsobars(grid: SpatialGridData) {
    if (this.cachedIsoGridId === grid.fetchedAt) return;
    this.cachedIsoGridId = grid.fetchedAt;

    const sub = 24;
    const lats: number[] = [];
    const lons: number[] = [];
    for (let r = 0; r <= sub; r++) lats.push(grid.minLat + ((grid.maxLat - grid.minLat) * r) / sub);
    for (let c = 0; c <= sub; c++) lons.push(grid.minLon + ((grid.maxLon - grid.minLon) * c) / sub);

    let minP = Infinity;
    let maxP = -Infinity;
    let minPt = grid.points[0];
    let maxPt = grid.points[0];
    for (const pt of grid.points) {
      if (pt.pressure < minP) {
        minP = pt.pressure;
        minPt = pt;
      }
      if (pt.pressure > maxP) {
        maxP = pt.pressure;
        maxPt = pt;
      }
    }

    const values: number[][] = [];
    for (let r = 0; r <= sub; r++) {
      const row: number[] = [];
      for (let c = 0; c <= sub; c++) {
        row.push(sampleLayerScalar(grid, lats[r], lons[c], 'pressure'));
      }
      values.push(row);
    }

    const startIso = Math.ceil(minP / 2) * 2;
    const endIso = Math.floor(maxP / 2) * 2;
    const isobars: typeof this.cachedIsobars = [];

    for (let iso = startIso; iso <= endIso; iso += 2) {
      const segments: [number, number, number, number][] = [];
      let labelPos: [number, number] | null = null;

      for (let r = 0; r < sub; r++) {
        for (let c = 0; c < sub; c++) {
          const v00 = values[r][c];
          const v10 = values[r][c + 1];
          const v11 = values[r + 1][c + 1];
          const v01 = values[r + 1][c];

          const crossings: [number, number][] = [];
          const interp = (va: number, vb: number, aLon: number, aLat: number, bLon: number, bLat: number) => {
            if ((va < iso && vb >= iso) || (vb < iso && va >= iso)) {
              const t = (iso - va) / (vb - va);
              crossings.push([aLon + (bLon - aLon) * t, aLat + (bLat - aLat) * t]);
            }
          };
          interp(v00, v10, lons[c], lats[r], lons[c + 1], lats[r]);
          interp(v10, v11, lons[c + 1], lats[r], lons[c + 1], lats[r + 1]);
          interp(v11, v01, lons[c + 1], lats[r + 1], lons[c], lats[r + 1]);
          interp(v01, v00, lons[c], lats[r + 1], lons[c], lats[r]);

          if (crossings.length >= 2) {
            segments.push([crossings[0][0], crossings[0][1], crossings[1][0], crossings[1][1]]);
            if (!labelPos && r > 4 && r < sub - 4 && c > 4 && c < sub - 4) {
              labelPos = [
                (crossings[0][0] + crossings[1][0]) * 0.5,
                (crossings[0][1] + crossings[1][1]) * 0.5,
              ];
            }
          }
        }
      }
      isobars.push({ iso, segments, labelPos });
    }

    this.cachedIsobars = isobars;
    this.cachedHL = { maxPt, minPt, spread: maxP - minP };
  }

  draw(
    canvas: HTMLCanvasElement,
    map: maplibregl.Map,
    grid: SpatialGridData,
    layer: WeatherMapLayerId,
    opacity = 0.72,
    isGlobeProjection = false
  ) {
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const width = canvas.width;
    const height = canvas.height;
    ctx.clearRect(0, 0, width, height);

    if (
      layer === 'radar' ||
      layer === 'owm_precip' ||
      layer === 'owm_clouds' ||
      layer === 'owm_temp'
    ) {
      return;
    }

    this.ensureRaster(grid, layer);

    ctx.save();
    ctx.globalAlpha = opacity;
    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = 'high';

    if (!isGlobeProjection) {
      // Ultra-fast O(1) GPU blit using projected Mercator corners (< 0.2ms!)
      const tl = map.project([grid.minLon, grid.maxLat]);
      const br = map.project([grid.maxLon, grid.minLat]);
      const dw = br.x - tl.x;
      const dh = br.y - tl.y;
      if (dw > 4 && dh > 4) {
        ctx.drawImage(this.offCanvas, tl.x, tl.y, dw, dh);
      }
    } else {
      // Globe projection fallback: coarse 10px unproject pass (still 6.25x fewer samples than 4px)
      const step = 10;
      const sw = Math.max(1, Math.ceil(width / step));
      const sh = Math.max(1, Math.ceil(height / step));
      const off = document.createElement('canvas');
      off.width = sw;
      off.height = sh;
      const octx = off.getContext('2d')!;
      const img = octx.createImageData(sw, sh);
      const data = img.data;
      for (let sy = 0; sy < sh; sy++) {
        const py = sy * step + step * 0.5;
        for (let sx = 0; sx < sw; sx++) {
          const px = sx * step + step * 0.5;
          const ll = map.unproject([px, py]);
          if (ll.lat < grid.minLat || ll.lat > grid.maxLat || ll.lng < grid.minLon || ll.lng > grid.maxLon) continue;
          const val = sampleLayerScalar(grid, ll.lat, ll.lng, layer);
          sampleColorInto(layer, val, data, (sy * sw + sx) * 4, 1.0);
        }
      }
      octx.putImageData(img, 0, 0);
      ctx.drawImage(off, 0, 0, width, height);
    }

    ctx.globalAlpha = 1;

    if (layer === 'pressure') {
      this.ensureIsobars(grid);
      this.drawCachedIsobars(ctx, map);
    }
    if (layer === 'temperature') {
      drawStationTemperatureLabels(ctx, map, grid);
    }
    ctx.restore();
  }

  private drawCachedIsobars(ctx: CanvasRenderingContext2D, map: maplibregl.Map) {
    ctx.strokeStyle = 'rgba(226, 242, 255, 0.68)';
    ctx.lineWidth = 1.25;
    ctx.font = '600 10px "JetBrains Mono Variable", monospace';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';

    for (const band of this.cachedIsobars) {
      ctx.beginPath();
      for (const [lonA, latA, lonB, latB] of band.segments) {
        const pA = map.project([lonA, latA]);
        const pB = map.project([lonB, latB]);
        ctx.moveTo(pA.x, pA.y);
        ctx.lineTo(pB.x, pB.y);
      }
      ctx.stroke();

      if (band.labelPos) {
        const mp = map.project(band.labelPos);
        ctx.fillStyle = 'rgba(6, 12, 24, 0.78)';
        ctx.beginPath();
        ctx.roundRect(mp.x - 17, mp.y - 8, 34, 16, 6);
        ctx.fill();
        ctx.fillStyle = '#e0f2fe';
        ctx.fillText(String(band.iso), mp.x, mp.y);
      }
    }

    if (this.cachedHL && this.cachedHL.spread > 1.2) {
      const drawCenter = (
        pt: { lon: number; lat: number; pressure: number },
        letter: 'H' | 'L',
        color: string
      ) => {
        const p = map.project([pt.lon, pt.lat]);
        ctx.fillStyle = 'rgba(5, 10, 22, 0.85)';
        ctx.beginPath();
        ctx.arc(p.x, p.y, 16, 0, Math.PI * 2);
        ctx.fill();
        ctx.strokeStyle = color;
        ctx.lineWidth = 2;
        ctx.stroke();
        ctx.fillStyle = color;
        ctx.font = '800 13px "Plus Jakarta Sans Variable", sans-serif';
        ctx.fillText(letter, p.x, p.y - 2);
        ctx.font = '600 9px "JetBrains Mono Variable", monospace';
        ctx.fillStyle = '#e2e8f0';
        ctx.fillText(`${Math.round(pt.pressure)}`, p.x, p.y + 23);
      };
      drawCenter(this.cachedHL.maxPt, 'H', '#38bdf8');
      drawCenter(this.cachedHL.minPt, 'L', '#f97316');
    }
  }
}

function drawStationTemperatureLabels(
  ctx: CanvasRenderingContext2D,
  map: maplibregl.Map,
  grid: SpatialGridData
) {
  ctx.font = '600 11px "JetBrains Mono Variable", monospace';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  for (const pt of grid.points) {
    if (pt.row % 2 !== 1 || pt.col % 2 !== 1) continue;
    const p = map.project([pt.lon, pt.lat]);
    const label = `${Math.round(pt.temperature)}°`;
    ctx.fillStyle = 'rgba(5, 10, 22, 0.65)';
    ctx.beginPath();
    ctx.roundRect(p.x - 16, p.y - 9, 32, 18, 9);
    ctx.fill();
    ctx.fillStyle = 'rgba(241, 245, 249, 0.94)';
    ctx.fillText(label, p.x, p.y);
  }
}

/**
 * Windy-style GPU-smooth Animated Wind Particle Streamline Engine
 * Uses a prebaked Float32Array pixel-space vector table so each animation frame
 * performs ZERO `map.unproject()` calls and ZERO object allocations!
 */
export class WindParticleEngine {
  private px: Float32Array;
  private py: Float32Array;
  private age: Float32Array;
  private maxAge: Float32Array;
  private count = 760;

  // Prebaked screen-space vector table (cols x rows x 3: u, v, speed)
  private lutCols = 56;
  private lutRows = 36;
  private lut: Float32Array;
  private lutValid = false;
  private bakedWidth = 1;
  private bakedHeight = 1;

  constructor(width: number, height: number) {
    this.px = new Float32Array(this.count);
    this.py = new Float32Array(this.count);
    this.age = new Float32Array(this.count);
    this.maxAge = new Float32Array(this.count);
    this.lut = new Float32Array(this.lutCols * this.lutRows * 3);
    this.reset(width, height);
  }

  reset(width: number, height: number) {
    this.lutValid = false;
    for (let i = 0; i < this.count; i++) {
      this.px[i] = Math.random() * width;
      this.py[i] = Math.random() * height;
      this.age[i] = Math.random() * 65;
      this.maxAge[i] = 45 + Math.random() * 45;
    }
  }

  invalidate() {
    this.lutValid = false;
  }

  /** Bakes visible viewport wind U/V vectors into a flat Float32Array once after pan/zoom */
  bakeViewportField(map: maplibregl.Map, grid: SpatialGridData, width: number, height: number) {
    this.bakedWidth = Math.max(1, width);
    this.bakedHeight = Math.max(1, height);
    const cols = this.lutCols;
    const rows = this.lutRows;

    for (let r = 0; r < rows; r++) {
      const y = ((r + 0.5) / rows) * height;
      for (let c = 0; c < cols; c++) {
        const x = ((c + 0.5) / cols) * width;
        const ll = map.unproject([x, y]);
        const idx = (r * cols + c) * 3;
        if (
          ll.lat < grid.minLat ||
          ll.lat > grid.maxLat ||
          ll.lng < grid.minLon ||
          ll.lng > grid.maxLon
        ) {
          this.lut[idx] = 0;
          this.lut[idx + 1] = 0;
          this.lut[idx + 2] = -1; // sentinel for out-of-bounds
          continue;
        }
        const s = sampleGridField(grid, ll.lat, ll.lng);
        if (!s) {
          this.lut[idx] = 0;
          this.lut[idx + 1] = 0;
          this.lut[idx + 2] = -1;
        } else {
          this.lut[idx] = s.u;
          this.lut[idx + 1] = s.v;
          this.lut[idx + 2] = s.windSpeed;
        }
      }
    }
    this.lutValid = true;
  }

  step(ctx: CanvasRenderingContext2D, width: number, height: number) {
    if (!this.lutValid) return;

    ctx.save();
    ctx.globalCompositeOperation = 'destination-in';
    ctx.fillStyle = 'rgba(0, 0, 0, 0.88)';
    ctx.fillRect(0, 0, width, height);
    ctx.restore();

    ctx.lineCap = 'round';
    const cols = this.lutCols;
    const rows = this.lutRows;
    const invW = cols / this.bakedWidth;
    const invH = rows / this.bakedHeight;
    const speedScale = 0.085;

    for (let i = 0; i < this.count; i++) {
      this.age[i] += 1;
      const x = this.px[i];
      const y = this.py[i];
      if (this.age[i] > this.maxAge[i] || x < 0 || x >= width || y < 0 || y >= height) {
        this.px[i] = Math.random() * width;
        this.py[i] = Math.random() * height;
        this.age[i] = 0;
        this.maxAge[i] = 45 + Math.random() * 45;
        continue;
      }

      const c = Math.min(cols - 1, Math.max(0, (x * invW) | 0));
      const r = Math.min(rows - 1, Math.max(0, (y * invH) | 0));
      const idx = (r * cols + c) * 3;
      const spd = this.lut[idx + 2];
      if (spd < 0) {
        this.age[i] = this.maxAge[i];
        continue;
      }

      const vx = this.lut[idx] * speedScale;
      const vy = -this.lut[idx + 1] * speedScale;
      if (vx * vx + vy * vy < 0.0025) continue;

      const nx = x + vx;
      const ny = y + vy;

      if (spd > 55) {
        ctx.strokeStyle = 'rgba(251, 146, 60, 0.92)';
        ctx.lineWidth = 1.8;
      } else if (spd > 30) {
        ctx.strokeStyle = 'rgba(250, 204, 21, 0.88)';
        ctx.lineWidth = 1.6;
      } else if (spd > 16) {
        ctx.strokeStyle = 'rgba(56, 189, 248, 0.85)';
        ctx.lineWidth = 1.3;
      } else {
        ctx.strokeStyle = 'rgba(186, 230, 253, 0.78)';
        ctx.lineWidth = 1.2;
      }

      ctx.beginPath();
      ctx.moveTo(x, y);
      ctx.lineTo(nx, ny);
      ctx.stroke();

      this.px[i] = nx;
      this.py[i] = ny;
    }
  }
}
