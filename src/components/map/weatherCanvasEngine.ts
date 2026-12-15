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

function sampleColor(rampKey: string, val: number): RGBA {
  const stops = COLOR_RAMPS[rampKey] ?? COLOR_RAMPS.temperature;
  if (val <= stops[0].v) return stops[0].c;
  const last = stops[stops.length - 1];
  if (val >= last.v) return last.c;
  for (let i = 0; i < stops.length - 1; i++) {
    const a = stops[i];
    const b = stops[i + 1];
    if (val >= a.v && val <= b.v) {
      const t = (val - a.v) / Math.max(1e-6, b.v - a.v);
      return [
        Math.round(a.c[0] + (b.c[0] - a.c[0]) * t),
        Math.round(a.c[1] + (b.c[1] - a.c[1]) * t),
        Math.round(a.c[2] + (b.c[2] - a.c[2]) * t),
        Math.round(a.c[3] + (b.c[3] - a.c[3]) * t),
      ];
    }
  }
  return last.c;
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

  const bilerp = (a: number, b: number, c: number, d: number) =>
    (a * (1 - tx) + b * tx) * (1 - ty) + (c * (1 - tx) + d * tx) * ty;

  const u = bilerp(p00.u, p10.u, p01.u, p11.u);
  const v = bilerp(p00.v, p10.v, p01.v, p11.v);

  return {
    temperature: bilerp(p00.temperature, p10.temperature, p01.temperature, p11.temperature),
    windSpeed: Math.hypot(u, v),
    u,
    v,
    pressure: bilerp(p00.pressure, p10.pressure, p01.pressure, p11.pressure),
    precipitation: bilerp(p00.precipitation, p10.precipitation, p01.precipitation, p11.precipitation),
    clouds: bilerp(p00.clouds, p10.clouds, p01.clouds, p11.clouds),
    humidity: bilerp(p00.humidity, p10.humidity, p01.humidity, p11.humidity),
    uv: bilerp(p00.uv, p10.uv, p01.uv, p11.uv),
    aqi: bilerp(p00.aqi ?? 35, p10.aqi ?? 35, p01.aqi ?? 35, p11.aqi ?? 35),
  };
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

export function renderSpatialFieldToCanvas(
  canvas: HTMLCanvasElement,
  map: maplibregl.Map,
  grid: SpatialGridData,
  layer: WeatherMapLayerId,
  opacity = 0.72
): void {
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

  // Downsampled offscreen render for crisp bilinear speed (step=4px)
  const step = 4;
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
      const sample = sampleGridField(grid, ll.lat, ll.lng);
      if (!sample) continue;
      const val = getLayerSampleValue(sample, layer);
      const [r, g, b, a] = sampleColor(layer, val);
      const idx = (sy * sw + sx) * 4;
      data[idx] = r;
      data[idx + 1] = g;
      data[idx + 2] = b;
      data[idx + 3] = Math.round(a * opacity);
    }
  }
  octx.putImageData(img, 0, 0);

  ctx.save();
  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = 'high';
  ctx.drawImage(off, 0, 0, width, height);

  // If pressure layer, draw real Marching-Squares Isobars + H/L markers!
  if (layer === 'pressure') {
    drawPressureIsobars(ctx, map, grid);
  }
  // If temperature layer, draw subtle grid station temperature pills
  if (layer === 'temperature') {
    drawStationTemperatureLabels(ctx, map, grid);
  }
  ctx.restore();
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

function drawPressureIsobars(
  ctx: CanvasRenderingContext2D,
  map: maplibregl.Map,
  grid: SpatialGridData
) {
  const { rows, cols, points } = grid;
  const sub = 24;
  const values: number[][] = [];
  const lats: number[] = [];
  const lons: number[] = [];

  for (let r = 0; r <= sub; r++) {
    lats.push(grid.minLat + ((grid.maxLat - grid.minLat) * r) / sub);
  }
  for (let c = 0; c <= sub; c++) {
    lons.push(grid.minLon + ((grid.maxLon - grid.minLon) * c) / sub);
  }

  let minP = Infinity;
  let maxP = -Infinity;
  let minPt = points[0];
  let maxPt = points[0];

  for (const pt of points) {
    if (pt.pressure < minP) {
      minP = pt.pressure;
      minPt = pt;
    }
    if (pt.pressure > maxP) {
      maxP = pt.pressure;
      maxPt = pt;
    }
  }

  for (let r = 0; r <= sub; r++) {
    const rowVals: number[] = [];
    for (let c = 0; c <= sub; c++) {
      const s = sampleGridField(grid, lats[r], lons[c]);
      rowVals.push(s ? s.pressure : 1013);
    }
    values.push(rowVals);
  }

  const startIso = Math.ceil(minP / 2) * 2;
  const endIso = Math.floor(maxP / 2) * 2;

  ctx.strokeStyle = 'rgba(226, 242, 255, 0.68)';
  ctx.lineWidth = 1.25;
  ctx.font = '600 10px "JetBrains Mono Variable", monospace';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';

  for (let iso = startIso; iso <= endIso; iso += 2) {
    let labeled = false;
    ctx.beginPath();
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
          const pA = map.project(crossings[0]);
          const pB = map.project(crossings[1]);
          ctx.moveTo(pA.x, pA.y);
          ctx.lineTo(pB.x, pB.y);
          if (!labeled && r > 4 && r < sub - 4 && c > 4 && c < sub - 4) {
            labeled = true;
            const mx = (pA.x + pB.x) * 0.5;
            const my = (pA.y + pB.y) * 0.5;
            ctx.stroke();
            ctx.fillStyle = 'rgba(6, 12, 24, 0.78)';
            ctx.beginPath();
            ctx.roundRect(mx - 17, my - 8, 34, 16, 6);
            ctx.fill();
            ctx.fillStyle = '#e0f2fe';
            ctx.fillText(String(iso), mx, my);
            ctx.beginPath();
          }
        }
      }
    }
    ctx.stroke();
  }

  // Draw High (H) and Low (L) Synoptic Pressure Centers
  if (maxP - minP > 1.2 && rows > 0 && cols > 0) {
    const drawCenter = (pt: typeof maxPt, letter: 'H' | 'L', color: string) => {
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
    drawCenter(maxPt, 'H', '#38bdf8');
    drawCenter(minPt, 'L', '#f97316');
  }
}

/**
 * Windy-style GPU-smooth Animated Wind Particle Streamline Engine
 */
export class WindParticleEngine {
  private particles: { x: number; y: number; age: number; maxAge: number }[] = [];
  private count = 780;

  constructor(width: number, height: number) {
    this.reset(width, height);
  }

  reset(width: number, height: number) {
    this.particles = [];
    for (let i = 0; i < this.count; i++) {
      this.particles.push({
        x: Math.random() * width,
        y: Math.random() * height,
        age: Math.random() * 65,
        maxAge: 45 + Math.random() * 45,
      });
    }
  }

  step(
    ctx: CanvasRenderingContext2D,
    map: maplibregl.Map,
    grid: SpatialGridData,
    width: number,
    height: number
  ) {
    // Fade previous frame trails softly using destination-in alpha decay
    ctx.save();
    ctx.globalCompositeOperation = 'destination-in';
    ctx.fillStyle = 'rgba(0, 0, 0, 0.88)';
    ctx.fillRect(0, 0, width, height);
    ctx.restore();

    ctx.lineCap = 'round';

    for (const p of this.particles) {
      p.age += 1;
      if (p.age > p.maxAge || p.x < 0 || p.x > width || p.y < 0 || p.y > height) {
        p.x = Math.random() * width;
        p.y = Math.random() * height;
        p.age = 0;
        p.maxAge = 45 + Math.random() * 45;
        continue;
      }

      const ll = map.unproject([p.x, p.y]);
      const sample = sampleGridField(grid, ll.lat, ll.lng);
      if (!sample) {
        p.age = p.maxAge;
        continue;
      }

      // Scale velocity gracefully in pixel space
      const speedScale = 0.085;
      const vx = sample.u * speedScale;
      const vy = -sample.v * speedScale; // canvas Y is inverted vs North
      const mag = Math.hypot(vx, vy);
      if (mag < 0.05) continue;

      const nx = p.x + vx;
      const ny = p.y + vy;

      const spd = sample.windSpeed;
      let stroke = 'rgba(186, 230, 253, 0.78)';
      if (spd > 55) stroke = 'rgba(251, 146, 60, 0.92)';
      else if (spd > 30) stroke = 'rgba(250, 204, 21, 0.88)';
      else if (spd > 16) stroke = 'rgba(56, 189, 248, 0.85)';

      ctx.strokeStyle = stroke;
      ctx.lineWidth = spd > 35 ? 1.8 : 1.3;
      ctx.beginPath();
      ctx.moveTo(p.x, p.y);
      ctx.lineTo(nx, ny);
      ctx.stroke();

      p.x = nx;
      p.y = ny;
    }
  }
}
