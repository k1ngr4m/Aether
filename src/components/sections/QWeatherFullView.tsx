import React, { useEffect, useMemo, useState } from 'react';
import { motion } from 'motion/react';
import {
  Star,
  MapPin,
  Wind,
  Gauge,
  Drop,
  Eye,
  Sun,
  Leaf,
  Clock,
  Sparkle,
  ArrowUp,
  ArrowDown,
  Warning,
  CaretDown,
  Umbrella,
  CalendarBlank,
  MoonStars,
  ClockCounterClockwise,
  Key,
  ArrowClockwise,
  ShieldCheck,
  Compass,
  SunHorizon,
  CheckCircle,
  GlobeHemisphereEast,
  Cpu,
  Thermometer,
  CloudRain,
  Cloud,
} from '@phosphor-icons/react';
import type {
  ForecastModelId,
  LocationPoint,
  SceneOverride,
  UnitSettings,
} from '../../types/weather';
import type {
  QWeatherAlertItem,
  QWeatherConfig,
  QWeatherGeoLocation,
  QWeatherIndicesData,
  QWeatherLocationData,
  QWeatherTimeMachineData,
} from '../../types/qweather';
import { OPEN_METEO_MODELS, QWEATHER_MODEL } from '../../services/openMeteo';
import {
  getTimeMachineDateOptions,
  isQWeatherConfigured,
  isQWeatherNightCode,
  mapQWeatherGeoToLocationPoint,
  qweatherCodeToWmo,
  qweatherFetchIndices,
  qweatherFetchTimeMachine,
  qweatherTopCities,
} from '../../services/qweather';
import {
  convertTemp,
  convertWind,
  formatCoordinatePair,
  formatPressure,
  formatTemp,
  formatWeekdayZh,
  formatWind,
  getUvMeta,
  parseLocalMinutes,
  windUnitLabel,
} from '../../utils/weatherMeta';
import { EChartBox } from '../common/EChartBox';
import { WeatherIcon } from '../common/WeatherIcon';

interface QWeatherFullViewProps {
  config: QWeatherConfig;
  location: LocationPoint;
  units: UnitSettings;
  isFavorite: boolean;
  sceneOverride: SceneOverride;
  data: QWeatherLocationData | null;
  loadingModules: Record<string, boolean>;
  onToggleFavorite: () => void;
  onChangeSceneOverride: (scene: SceneOverride) => void;
  onChangeModel: (modelId: ForecastModelId) => void;
  onSelectLocation: (loc: LocationPoint) => void;
  onRefresh: () => void;
  onOpenApiKeys: () => void;
}

const SCENE_CHIPS: { id: SceneOverride; label: string }[] = [
  { id: 'auto', label: '跟随实况' },
  { id: 'clear-day', label: '晴空' },
  { id: 'golden-hour', label: '暮光' },
  { id: 'cloudy', label: '厚云' },
  { id: 'rain', label: '降雨' },
  { id: 'thunderstorm', label: '雷暴' },
  { id: 'snow', label: '降雪' },
  { id: 'fog', label: '浓雾' },
  { id: 'clear-night', label: '星夜' },
];

type QwHourlyDim = 'thermal' | 'precip' | 'wind' | 'humidity';

const HOURLY_DIMS: {
  id: QwHourlyDim;
  label: string;
  icon: React.ComponentType<{ size?: number }>;
}[] = [
  { id: 'thermal', label: '气温与体感', icon: Thermometer },
  { id: 'precip', label: '降水与概率', icon: CloudRain },
  { id: 'wind', label: '风速与气压', icon: Wind },
  { id: 'humidity', label: '湿度与云量', icon: Cloud },
];

function getAlertStyle(alert: QWeatherAlertItem): {
  bg: string;
  ring: string;
  badge: string;
} {
  const code = (alert.color?.code || alert.severity || 'blue').toLowerCase();
  if (code === 'red' || code === 'extreme') {
    return {
      bg: 'bg-rose-500/14',
      ring: 'ring-rose-500/45',
      badge: 'bg-rose-500/25 text-rose-200 ring-rose-400/45',
    };
  }
  if (code === 'orange' || code === 'severe') {
    return {
      bg: 'bg-orange-500/14',
      ring: 'ring-orange-400/45',
      badge: 'bg-orange-500/25 text-orange-200 ring-orange-400/45',
    };
  }
  if (code === 'yellow' || code === 'moderate') {
    return {
      bg: 'bg-amber-400/14',
      ring: 'ring-amber-400/45',
      badge: 'bg-amber-400/25 text-amber-200 ring-amber-400/45',
    };
  }
  return {
    bg: 'bg-sky-500/14',
    ring: 'ring-sky-400/45',
    badge: 'bg-sky-400/25 text-sky-200 ring-sky-400/45',
  };
}

function getIndexLevelTone(levelStr: string): string {
  const lv = parseInt(levelStr, 10);
  if (Number.isNaN(lv) || lv <= 1)
    return 'bg-emerald-400/15 text-emerald-300 ring-emerald-400/30';
  if (lv === 2) return 'bg-sky-400/15 text-sky-200 ring-sky-400/30';
  if (lv === 3) return 'bg-amber-400/15 text-amber-200 ring-amber-400/30';
  return 'bg-rose-400/15 text-rose-200 ring-rose-400/30';
}

function parseHmMinutes(hm?: string): number | null {
  if (!hm) return null;
  const m = hm.match(/(\d{2}):(\d{2})/);
  if (!m) return null;
  return parseInt(m[1], 10) * 60 + parseInt(m[2], 10);
}

export const QWeatherFullView: React.FC<QWeatherFullViewProps> = ({
  config,
  location,
  units,
  isFavorite,
  sceneOverride,
  data,
  loadingModules,
  onToggleFavorite,
  onChangeSceneOverride,
  onChangeModel,
  onSelectLocation,
  onRefresh,
  onOpenApiKeys,
}) => {
  const configured = isQWeatherConfigured(config);

  const [alertBannerExpanded, setAlertBannerExpanded] = useState(false);
  const [expandedAlertId, setExpandedAlertId] = useState<string | null>(null);
  const [hourlyDim, setHourlyDim] = useState<QwHourlyDim>('thermal');
  const [expandedDay, setExpandedDay] = useState<number | null>(0);

  // Indices 1d vs 3d
  const [indicesHorizon, setIndicesHorizon] = useState<'1d' | '3d'>('1d');
  const [indices3d, setIndices3d] = useState<QWeatherIndicesData | null>(null);
  const [indicesDayFilter, setIndicesDayFilter] = useState('');
  const [loadingIndices3d, setLoadingIndices3d] = useState(false);

  // Time Machine (on-demand per date)
  const tmDateOptions = useMemo(() => getTimeMachineDateOptions(10), []);
  const [selectedTmDate, setSelectedTmDate] = useState<string>(() => tmDateOptions[0]?.ymd ?? '');
  const [timeMachine, setTimeMachine] = useState<QWeatherTimeMachineData | null>(null);
  const [loadingTm, setLoadingTm] = useState(false);
  const [tmError, setTmError] = useState<string | null>(null);
  const [tmActivated, setTmActivated] = useState(false);

  // Top Cities
  const [topRange, setTopRange] = useState<'cn' | 'world'>('cn');
  const [topCities, setTopCities] = useState<QWeatherGeoLocation[]>([]);
  const [loadingTop, setLoadingTop] = useState(false);

  // Reset per-location local sub-states
  useEffect(() => {
    setIndicesHorizon('1d');
    setIndices3d(null);
    setIndicesDayFilter('');
    setTimeMachine(null);
    setTmError(null);
    setExpandedDay(0);
  }, [location.latitude, location.longitude]);

  // Fetch 3d indices on demand
  useEffect(() => {
    if (!configured || indicesHorizon !== '3d' || indices3d) return;
    const controller = new AbortController();
    setLoadingIndices3d(true);
    qweatherFetchIndices(config, location.latitude, location.longitude, '3d', controller.signal)
      .then((res) => {
        if (!controller.signal.aborted) {
          setIndices3d(res);
          const dates = Array.from(new Set(res.daily.map((d) => d.date)));
          if (dates[0]) setIndicesDayFilter(dates[0]);
        }
      })
      .catch(() => {})
      .finally(() => {
        if (!controller.signal.aborted) setLoadingIndices3d(false);
      });
    return () => controller.abort();
  }, [configured, indicesHorizon, indices3d, config, location.latitude, location.longitude]);

  // Fetch Time Machine when activated or date changes
  const resolvedLocationId = data?.geoLocation?.id || location.qweatherId;
  useEffect(() => {
    if (!configured || !tmActivated || !selectedTmDate) return;
    if (!resolvedLocationId) {
      setTmError('当前坐标尚未解析到和风城市 LocationID（海面或无人区暂不支持时光机查询）');
      return;
    }
    const controller = new AbortController();
    setLoadingTm(true);
    setTmError(null);
    qweatherFetchTimeMachine(config, resolvedLocationId, selectedTmDate, controller.signal)
      .then((res) => {
        if (!controller.signal.aborted) setTimeMachine(res);
      })
      .catch((err) => {
        if (!controller.signal.aborted && (err as Error)?.name !== 'AbortError') {
          setTmError(err instanceof Error ? err.message : '时光机历史数据拉取失败');
        }
      })
      .finally(() => {
        if (!controller.signal.aborted) setLoadingTm(false);
      });
    return () => controller.abort();
  }, [configured, tmActivated, selectedTmDate, resolvedLocationId, config]);

  // Fetch Top Cities
  useEffect(() => {
    if (!configured) return;
    const controller = new AbortController();
    setLoadingTop(true);
    qweatherTopCities(config, topRange, 12, controller.signal)
      .then((list) => {
        if (!controller.signal.aborted) setTopCities(list);
      })
      .catch(() => {})
      .finally(() => {
        if (!controller.signal.aborted) setLoadingTop(false);
      });
    return () => controller.abort();
  }, [configured, topRange, config]);

  // Derived weather values
  const now = data?.now ?? null;
  const geo = data?.geoLocation ?? null;
  const todayDaily = data?.daily?.[0] ?? null;
  const alerts = data?.alerts?.alerts ?? [];
  const primaryAlert = alerts[0] ?? null;

  const primaryAqi = useMemo(() => {
    const indexes = data?.airQuality?.current?.indexes;
    if (!indexes?.length) return null;
    return (
      indexes.find((i) => i.code === 'cn-mee') ||
      indexes.find((i) => i.code === 'us-epa') ||
      indexes.find((i) => i.code === 'qaqi') ||
      indexes[0]
    );
  }, [data?.airQuality]);

  const sunriseStr = data?.astronomy?.sunrise?.slice(11, 16) || todayDaily?.sunrise || '';
  const sunsetStr = data?.astronomy?.sunset?.slice(11, 16) || todayDaily?.sunset || '';
  const moonriseStr = data?.astronomy?.moonrise?.slice(11, 16) || todayDaily?.moonrise || '';
  const moonsetStr = data?.astronomy?.moonset?.slice(11, 16) || todayDaily?.moonset || '';

  const solarProgress = useMemo(() => {
    const srM = parseHmMinutes(sunriseStr);
    const ssM = parseHmMinutes(sunsetStr);
    if (srM === null || ssM === null || ssM <= srM) return 0.5;
    const nowM = now?.obsTime
      ? parseLocalMinutes(now.obsTime)
      : new Date().getHours() * 60 + new Date().getMinutes();
    return Math.max(0, Math.min(1, (nowM - srM) / (ssM - srM)));
  }, [sunriseStr, sunsetStr, now?.obsTime]);

  const sunX =
    (1 - solarProgress) * (1 - solarProgress) * 20 +
    2 * (1 - solarProgress) * solarProgress * 120 +
    solarProgress * solarProgress * 220;
  const sunY =
    (1 - solarProgress) * (1 - solarProgress) * 76 +
    2 * (1 - solarProgress) * solarProgress * 4 +
    solarProgress * solarProgress * 76;

  // Natural-language meteorological briefing from pure QWeather data
  const briefing = useMemo(() => {
    if (!now) return '正在同步和风天气官方实况与多维预报数据...';
    const parts: string[] = [];
    parts.push(
      `当前${now.conditionText}，实况气温 ${now.temp.toFixed(1)}°C（体感 ${now.feelsLike.toFixed(1)}°C），${now.windDir} ${now.windScale}，相对湿度 ${Math.round(now.humidity)}%。`
    );
    if (todayDaily) {
      parts.push(
        `今日气温区间 ${Math.round(todayDaily.tempMin)}°C ~ ${Math.round(todayDaily.tempMax)}°C，白天${todayDaily.textDay}，夜间${todayDaily.textNight}。`
      );
    }
    if (data?.minutely?.summary) {
      parts.push(`临近降水：${data.minutely.summary}。`);
    }
    if (primaryAqi) {
      parts.push(
        `${primaryAqi.name} ${primaryAqi.aqiDisplay || primaryAqi.aqi}（${primaryAqi.category}）。`
      );
    }
    return parts.join('');
  }, [now, todayDaily, data?.minutely?.summary, primaryAqi]);

  // Minutely 5m Chart
  const minutelyChartOption = useMemo(() => {
    if (!data?.minutely?.minutely?.length) return null;
    const pts = data.minutely.minutely;
    return {
      grid: { left: 38, right: 16, top: 20, bottom: 22 },
      tooltip: {
        trigger: 'axis',
        backgroundColor: 'rgba(6, 12, 24, 0.94)',
        borderColor: 'rgba(16, 185, 129, 0.4)',
        textStyle: {
          color: '#e2e8f0',
          fontSize: 11,
          fontFamily: 'JetBrains Mono Variable, monospace',
        },
      },
      xAxis: {
        type: 'category',
        data: pts.map((p) => p.fxTime.slice(11, 16)),
        axisLine: { lineStyle: { color: 'rgba(148,163,184,0.2)' } },
        axisLabel: { color: '#94a3b8', fontSize: 10, interval: 4 },
      },
      yAxis: {
        type: 'value',
        min: 0,
        max: (v: { max: number }) => Math.max(0.5, Number((v.max * 1.4).toFixed(2))),
        splitLine: { lineStyle: { color: 'rgba(148,163,184,0.08)' } },
        axisLabel: { color: '#34d399', fontSize: 9, formatter: '{value}mm' },
      },
      series: [
        {
          name: '5 分钟降水量 (mm)',
          type: 'bar',
          data: pts.map((p) => p.precip),
          barMaxWidth: 9,
          itemStyle: { color: '#34d399', borderRadius: [4, 4, 0, 0] },
        },
        {
          name: '趋势包络',
          type: 'line',
          smooth: 0.45,
          showSymbol: false,
          data: pts.map((p) => p.precip),
          lineStyle: { color: '#6ee7b7', width: 2 },
          areaStyle: { color: 'rgba(16, 185, 129, 0.16)' },
        },
      ],
    };
  }, [data?.minutely]);

  // Multi-dimension 48h Hourly Chart
  const hourlyChartOption = useMemo(() => {
    const pts = data?.hourly ?? [];
    if (!pts.length) return null;
    const labels = pts.map((p) => {
      const hh = p.fxTime.slice(11, 16);
      return hh === '00:00' ? `${p.fxTime.slice(5, 10)}\n00:00` : hh;
    });
    const commonTooltip = {
      trigger: 'axis',
      backgroundColor: 'rgba(6, 12, 24, 0.94)',
      borderColor: 'rgba(16, 185, 129, 0.4)',
      textStyle: {
        color: '#e2e8f0',
        fontSize: 11,
        fontFamily: 'JetBrains Mono Variable, monospace',
      },
    };
    const commonXAxis = {
      type: 'category',
      data: labels,
      axisLine: { lineStyle: { color: 'rgba(148,163,184,0.2)' } },
      axisLabel: { color: '#94a3b8', fontSize: 10, interval: Math.max(2, Math.floor(pts.length / 9)) },
    };
    const commonLegend = { top: 0, textStyle: { color: '#cbd5e1', fontSize: 11 } };

    if (hourlyDim === 'thermal') {
      return {
        tooltip: commonTooltip,
        legend: commonLegend,
        grid: { left: 42, right: 24, top: 38, bottom: 32 },
        xAxis: commonXAxis,
        yAxis: {
          type: 'value',
          scale: true,
          splitLine: { lineStyle: { color: 'rgba(148,163,184,0.08)' } },
          axisLabel: { color: '#94a3b8', fontSize: 10, formatter: `{value}°${units.temp}` },
        },
        series: [
          {
            name: `和风气温 (°${units.temp})`,
            type: 'line',
            smooth: 0.4,
            showSymbol: false,
            data: pts.map((p) => convertTemp(p.temp, units.temp)),
            lineStyle: { color: '#34d399', width: 2.5 },
            areaStyle: { color: 'rgba(16, 185, 129, 0.18)' },
          },
          {
            name: `体感温度 (°${units.temp})`,
            type: 'line',
            smooth: 0.4,
            showSymbol: false,
            data: pts.map((p) => convertTemp(p.feelsLike, units.temp)),
            lineStyle: { color: '#f59e0b', width: 1.8, type: 'dashed' },
          },
          {
            name: `露点温度 (°${units.temp})`,
            type: 'line',
            smooth: 0.4,
            showSymbol: false,
            data: pts.map((p) => convertTemp(p.dewPoint, units.temp)),
            lineStyle: { color: '#38bdf8', width: 1.6 },
          },
        ],
      };
    }

    if (hourlyDim === 'precip') {
      return {
        tooltip: commonTooltip,
        legend: commonLegend,
        grid: { left: 42, right: 44, top: 38, bottom: 32 },
        xAxis: commonXAxis,
        yAxis: [
          {
            type: 'value',
            min: 0,
            max: (v: { max: number }) => Math.max(1.5, Math.ceil(v.max * 1.3)),
            splitLine: { lineStyle: { color: 'rgba(148,163,184,0.08)' } },
            axisLabel: { color: '#94a3b8', fontSize: 10, formatter: '{value} mm' },
          },
          {
            type: 'value',
            min: 0,
            max: 100,
            splitLine: { show: false },
            axisLabel: { color: '#38bdf8', fontSize: 10, formatter: '{value}%' },
          },
        ],
        series: [
          {
            name: '降水量 (mm)',
            type: 'bar',
            data: pts.map((p) => p.precipMm),
            barMaxWidth: 10,
            itemStyle: { color: '#38bdf8', borderRadius: [3, 3, 0, 0] },
          },
          {
            name: '降水概率 (%)',
            type: 'line',
            yAxisIndex: 1,
            smooth: 0.35,
            showSymbol: false,
            data: pts.map((p) => p.pop ?? 0),
            lineStyle: { color: '#facc15', width: 2.2 },
          },
        ],
      };
    }

    if (hourlyDim === 'wind') {
      const wLbl = windUnitLabel(units.wind);
      return {
        tooltip: commonTooltip,
        legend: commonLegend,
        grid: { left: 48, right: 54, top: 38, bottom: 32 },
        xAxis: commonXAxis,
        yAxis: [
          {
            type: 'value',
            min: 0,
            splitLine: { lineStyle: { color: 'rgba(148,163,184,0.08)' } },
            axisLabel: { color: '#94a3b8', fontSize: 10, formatter: `{value} ${wLbl}` },
          },
          {
            type: 'value',
            scale: true,
            splitLine: { show: false },
            axisLabel: { color: '#a78bfa', fontSize: 10, formatter: '{value} hPa' },
          },
        ],
        series: [
          {
            name: `风速 (${wLbl})`,
            type: 'line',
            smooth: 0.4,
            showSymbol: false,
            data: pts.map((p) => convertWind(p.windSpeedKmh, units.wind)),
            lineStyle: { color: '#38bdf8', width: 2.3 },
            areaStyle: { color: 'rgba(56, 189, 248, 0.14)' },
          },
          {
            name: '大气压强 (hPa)',
            type: 'line',
            yAxisIndex: 1,
            smooth: 0.4,
            showSymbol: false,
            data: pts.map((p) => p.pressureHpa),
            lineStyle: { color: '#a78bfa', width: 1.8, type: 'dashed' },
          },
        ],
      };
    }

    // humidity & cloudCover
    return {
      tooltip: commonTooltip,
      legend: commonLegend,
      grid: { left: 42, right: 24, top: 38, bottom: 32 },
      xAxis: commonXAxis,
      yAxis: {
        type: 'value',
        min: 0,
        max: 100,
        splitLine: { lineStyle: { color: 'rgba(148,163,184,0.08)' } },
        axisLabel: { color: '#94a3b8', fontSize: 10, formatter: '{value}%' },
      },
      series: [
        {
          name: '相对湿度 (%)',
          type: 'line',
          smooth: 0.4,
          showSymbol: false,
          data: pts.map((p) => p.humidity),
          lineStyle: { color: '#38bdf8', width: 2.3 },
          areaStyle: { color: 'rgba(56, 189, 248, 0.15)' },
        },
        {
          name: '云量 (%)',
          type: 'line',
          smooth: 0.4,
          showSymbol: false,
          data: pts.map((p) => p.cloudCover),
          lineStyle: { color: '#cbd5e1', width: 1.8, type: 'dashed' },
        },
      ],
    };
  }, [data?.hourly, hourlyDim, units.temp, units.wind]);

  // Daily temperature range bounds for spectrum bar
  const dailyBounds = useMemo(() => {
    const days = data?.daily ?? [];
    if (!days.length) return { min: 0, max: 10, span: 10 };
    const min = Math.min(...days.map((d) => d.tempMin));
    const max = Math.max(...days.map((d) => d.tempMax));
    return { min, max, span: Math.max(1, max - min) };
  }, [data?.daily]);

  // Air Quality 24h Chart
  const airHourlyChartOption = useMemo(() => {
    const hours = data?.airQuality?.hourly;
    if (!hours?.length) return null;
    const preferredCode =
      hours[0]?.indexes?.find((i) => i.code === 'cn-mee')?.code ||
      hours[0]?.indexes?.find((i) => i.code === 'us-epa')?.code ||
      hours[0]?.indexes?.[0]?.code ||
      'qaqi';
    const preferredName =
      hours[0]?.indexes?.find((i) => i.code === preferredCode)?.name || 'AQI';

    return {
      grid: { left: 42, right: 44, top: 38, bottom: 28 },
      tooltip: {
        trigger: 'axis',
        backgroundColor: 'rgba(6, 12, 24, 0.94)',
        borderColor: 'rgba(16, 185, 129, 0.4)',
        textStyle: {
          color: '#e2e8f0',
          fontSize: 11,
          fontFamily: 'JetBrains Mono Variable, monospace',
        },
      },
      legend: { top: 0, textStyle: { color: '#cbd5e1', fontSize: 11 } },
      xAxis: {
        type: 'category',
        data: hours.map((h) => h.forecastTime.slice(11, 16)),
        axisLine: { lineStyle: { color: 'rgba(148,163,184,0.2)' } },
        axisLabel: { color: '#94a3b8', fontSize: 10, interval: 3 },
      },
      yAxis: [
        {
          type: 'value',
          name: preferredName,
          splitLine: { lineStyle: { color: 'rgba(148,163,184,0.08)' } },
          axisLabel: { color: '#94a3b8', fontSize: 10 },
        },
        {
          type: 'value',
          name: 'PM2.5',
          splitLine: { show: false },
          axisLabel: { color: '#38bdf8', fontSize: 10 },
        },
      ],
      series: [
        {
          name: preferredName,
          type: 'line',
          smooth: 0.4,
          showSymbol: false,
          data: hours.map(
            (h) => h.indexes.find((i) => i.code === preferredCode)?.aqi ?? null
          ),
          lineStyle: { color: '#34d399', width: 2.4 },
          areaStyle: { color: 'rgba(52, 211, 153, 0.16)' },
        },
        {
          name: 'PM2.5 (μg/m³)',
          type: 'line',
          yAxisIndex: 1,
          smooth: 0.4,
          showSymbol: false,
          data: hours.map(
            (h) =>
              h.pollutants?.find((p) => p.code === 'pm2p5')?.concentration?.value ?? null
          ),
          lineStyle: { color: '#38bdf8', width: 1.8 },
        },
      ],
    };
  }, [data?.airQuality?.hourly]);

  // Time Machine 24h Chart
  const timeMachineChartOption = useMemo(() => {
    if (!timeMachine?.weatherHourly?.length) return null;
    const pts = timeMachine.weatherHourly;
    const wLbl = windUnitLabel(units.wind);
    return {
      grid: { left: 42, right: 48, top: 38, bottom: 28 },
      tooltip: {
        trigger: 'axis',
        backgroundColor: 'rgba(6, 12, 24, 0.94)',
        borderColor: 'rgba(16, 185, 129, 0.4)',
        textStyle: {
          color: '#e2e8f0',
          fontSize: 11,
          fontFamily: 'JetBrains Mono Variable, monospace',
        },
      },
      legend: { top: 0, textStyle: { color: '#cbd5e1', fontSize: 11 } },
      xAxis: {
        type: 'category',
        data: pts.map((p) => p.time.slice(-5)),
        axisLine: { lineStyle: { color: 'rgba(148,163,184,0.2)' } },
        axisLabel: { color: '#94a3b8', fontSize: 10, interval: 2 },
      },
      yAxis: [
        {
          type: 'value',
          scale: true,
          splitLine: { lineStyle: { color: 'rgba(148,163,184,0.08)' } },
          axisLabel: { color: '#94a3b8', fontSize: 10, formatter: `{value}°${units.temp}` },
        },
        {
          type: 'value',
          min: 0,
          splitLine: { show: false },
          axisLabel: { color: '#38bdf8', fontSize: 10, formatter: `{value} ${wLbl}` },
        },
      ],
      series: [
        {
          name: `实况气温 (°${units.temp})`,
          type: 'line',
          smooth: 0.4,
          data: pts.map((p) => convertTemp(parseFloat(p.temp), units.temp)),
          lineStyle: { color: '#f59e0b', width: 2.3 },
          itemStyle: { color: '#f59e0b' },
        },
        {
          name: `风速 (${wLbl})`,
          type: 'line',
          yAxisIndex: 1,
          smooth: 0.4,
          showSymbol: false,
          data: pts.map((p) => convertWind(parseFloat(p.windSpeed), units.wind)),
          lineStyle: { color: '#38bdf8', width: 1.7, type: 'dashed' },
        },
        {
          name: '降水量 (mm)',
          type: 'bar',
          yAxisIndex: 1,
          data: pts.map((p) => parseFloat(p.precip) || 0),
          barMaxWidth: 8,
          itemStyle: { color: 'rgba(56, 189, 248, 0.45)', borderRadius: [3, 3, 0, 0] },
        },
      ],
    };
  }, [timeMachine, units.temp, units.wind]);

  const activeIndicesList = useMemo(() => {
    if (indicesHorizon === '3d' && indices3d?.daily?.length) {
      const target = indicesDayFilter || indices3d.daily[0]?.date;
      return indices3d.daily.filter((item) => item.date === target);
    }
    return data?.indices?.daily ?? [];
  }, [indicesHorizon, indices3d, indicesDayFilter, data?.indices]);

  const indices3dDates = useMemo(() => {
    if (!indices3d?.daily?.length) return [];
    return Array.from(new Set(indices3d.daily.map((d) => d.date)));
  }, [indices3d]);

  // =========================================================================
  // UNCONFIGURED FULL-PAGE PROMPT
  // =========================================================================
  if (!configured) {
    return (
      <section className="pt-28 pb-12">
        <div className="bezel-outer max-w-2xl mx-auto">
          <div className="bezel-inner p-7 sm:p-8 text-center space-y-5">
            <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl bg-emerald-400/15 text-emerald-300 ring-1 ring-emerald-400/35">
              <Key size={26} weight="duotone" />
            </div>
            <div className="space-y-2">
              <h2 className="text-xl sm:text-2xl font-semibold text-white">
                尚未配置和风天气专属 API Host 与 Key
              </h2>
              <p className="text-xs sm:text-sm text-slate-400 leading-relaxed max-w-lg mx-auto">
                配置你的和风天气专属 API Host（如 <code className="font-mono text-emerald-300">xxx.re.qweatherapi.com</code>）与 API Key / JWT 后，整个界面将自动切换为纯和风免费 API 驱动（GeoAPI、实况、48h/7日预报、5 分钟降水、灾害预警、16 项生活指数、多标 AQI、天文与 10 日时光机），不再请求 Open-Meteo。
              </p>
            </div>
            <div className="flex flex-wrap items-center justify-center gap-3 pt-1">
              <button
                type="button"
                onClick={onOpenApiKeys}
                className="inline-flex items-center gap-2 rounded-full bg-emerald-400 px-5 py-2.5 text-xs font-semibold text-slate-950 transition hover:bg-emerald-300"
              >
                <Key size={15} weight="bold" />
                立即配置和风 API Host &amp; Key
              </button>
              <button
                type="button"
                onClick={() => onChangeModel('best_match')}
                className="inline-flex items-center gap-2 rounded-full bg-white/6 px-5 py-2.5 text-xs font-medium text-slate-200 ring-1 ring-white/12 hover:bg-white/10"
              >
                先切换回零 Key Open-Meteo 模式
              </button>
            </div>
          </div>
        </div>
      </section>
    );
  }

  // =========================================================================
  // INITIAL LOADING SKELETON
  // =========================================================================
  if (loadingModules.core && !now && !data?.error) {
    return (
      <div className="pt-28 space-y-6">
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          <div className="lg:col-span-7 space-y-4">
            <div className="h-8 w-64 rounded-full skeleton-shimmer" />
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
    );
  }

  // =========================================================================
  // ERROR FALLBACK IF CORE REQUEST COMPLETELY FAILED
  // =========================================================================
  if (data?.error && !now) {
    return (
      <div className="pt-28">
        <div className="bezel-outer max-w-xl mx-auto">
          <div className="bezel-inner p-6 flex items-start gap-4">
            <Warning size={26} className="text-rose-400 shrink-0" weight="duotone" />
            <div className="space-y-3">
              <h2 className="text-base font-semibold text-white">和风天气数据拉取异常</h2>
              <p className="text-xs text-slate-300 leading-relaxed">{data.error}</p>
              <div className="flex flex-wrap gap-2">
                <button
                  type="button"
                  onClick={onRefresh}
                  className="inline-flex items-center gap-1.5 rounded-full bg-emerald-400/20 px-4 py-2 text-xs font-medium text-emerald-100 ring-1 ring-emerald-400/40 hover:bg-emerald-400/30"
                >
                  <ArrowClockwise size={14} /> 重新请求
                </button>
                <button
                  type="button"
                  onClick={onOpenApiKeys}
                  className="inline-flex items-center gap-1.5 rounded-full bg-white/8 px-4 py-2 text-xs font-medium text-slate-200 ring-1 ring-white/12 hover:bg-white/14"
                >
                  <Key size={14} /> 检查 API Host / Key
                </button>
              </div>
            </div>
          </div>
        </div>
      </div>
    );
  }

  const uvVal = now?.uvIndex ?? todayDaily?.uvIndex ?? null;
  const uvMeta = getUvMeta(uvVal);
  const wmoEquiv = qweatherCodeToWmo(now?.conditionCode);
  const isDayFlag = isQWeatherNightCode(now?.conditionCode) ? 0 : 1;

  return (
    <div className="space-y-16 md:space-y-20">
      {/* =====================================================================
          SECTION 1: QWEATHER HERO OBSERVATORY (#qw-hero-deck)
      ===================================================================== */}
      <section id="qw-hero-deck" className="relative pt-24 pb-6">
        {/* Top Active Disaster Alert Banner */}
        {primaryAlert && (
          <div className="mb-5 rounded-2xl bg-amber-500/14 px-4 py-3 backdrop-blur-xl ring-1 ring-amber-400/45 shadow-[0_12px_36px_rgba(0,0,0,0.45)]">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <button
                type="button"
                onClick={() => setAlertBannerExpanded((v) => !v)}
                className="flex flex-1 items-center gap-2.5 text-left"
              >
                <Warning size={19} weight="fill" className="text-amber-300 shrink-0" />
                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="rounded-full bg-amber-400/25 px-2 py-0.5 font-mono text-[10px] font-semibold text-amber-100 ring-1 ring-amber-300/40">
                      官方灾害预警 · {primaryAlert.eventType?.name || '预警'}
                    </span>
                    <span className="text-xs sm:text-sm font-semibold text-white truncate">
                      {primaryAlert.headline}
                    </span>
                    {alerts.length > 1 && (
                      <span className="font-mono text-[10px] text-amber-200">
                        +{alerts.length - 1} 条预警
                      </span>
                    )}
                  </div>
                </div>
                <CaretDown
                  size={15}
                  className={`ml-auto shrink-0 text-amber-200 transition-transform ${
                    alertBannerExpanded ? 'rotate-180' : ''
                  }`}
                />
              </button>
              <a
                href="#qw-indices-deck"
                className="rounded-full bg-white/10 px-2.5 py-1 text-[11px] font-medium text-amber-100 hover:bg-white/15"
              >
                全部预警
              </a>
            </div>
            {alertBannerExpanded && (
              <div className="mt-2.5 border-t border-amber-300/20 pt-2.5 text-xs leading-relaxed text-amber-50/90 space-y-1.5">
                <p>{primaryAlert.description}</p>
                {primaryAlert.instruction && (
                  <p className="text-[11px] text-amber-100/80 whitespace-pre-line">
                    防御指南：{primaryAlert.instruction}
                  </p>
                )}
              </div>
            )}
          </div>
        )}

        {/* Main Split Hero Grid */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-stretch">
          {/* Left: Primary QWeather Atmospheric Readout */}
          <motion.div
            initial={{ opacity: 0, y: 18 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.65, ease: [0.32, 0.72, 0, 1] }}
            className="lg:col-span-7 flex flex-col justify-between gap-6"
          >
            <div className="space-y-5">
              {/* Location Pill & QWeather Engine Badge */}
              <div className="flex flex-wrap items-center gap-2.5">
                <div className="inline-flex items-center gap-2 rounded-full bg-slate-950/60 px-3.5 py-1.5 backdrop-blur-md ring-1 ring-white/12">
                  <MapPin size={15} weight="duotone" className="text-emerald-400" />
                  <span className="text-sm font-semibold text-white">
                    {geo?.name || location.name}
                  </span>
                  <span className="text-xs text-slate-400">
                    {geo
                      ? [geo.country, geo.adm1, geo.adm2]
                          .filter((v, i, a) => v && v !== geo.name && a.indexOf(v) === i)
                          .join(' · ')
                      : location.sublabel}
                  </span>
                </div>

                <button
                  type="button"
                  onClick={onToggleFavorite}
                  className={`inline-flex items-center gap-1.5 rounded-full px-3 py-1.5 text-xs transition ring-1 ${
                    isFavorite
                      ? 'bg-amber-400/15 text-amber-200 ring-amber-400/35'
                      : 'bg-slate-950/50 text-slate-300 ring-white/10 hover:text-white'
                  }`}
                >
                  <Star size={13} weight={isFavorite ? 'fill' : 'regular'} />
                  {isFavorite ? '已收藏' : '收藏站点'}
                </button>

                <div className="inline-flex items-center gap-1.5 rounded-full bg-emerald-400/14 px-3 py-1.5 font-mono text-[11px] text-emerald-200 backdrop-blur-md ring-1 ring-emerald-400/35">
                  <span className="h-2 w-2 rounded-full bg-emerald-400 shrink-0" />
                  <span>和风气象 QWeather</span>
                  {now && (
                    <>
                      <span className="text-emerald-400/50">·</span>
                      <span className="text-emerald-300/90">{now.sourceVersion.toUpperCase()}</span>
                    </>
                  )}
                </div>
              </div>

              {/* Geodetic Metadata Strip */}
              <div className="flex flex-wrap items-center gap-x-4 gap-y-1.5 font-mono text-xs text-slate-300/90 tabular-nums">
                <span>{formatCoordinatePair(location.latitude, location.longitude)}</span>
                {geo?.id && (
                  <>
                    <span className="text-slate-600">•</span>
                    <span>GeoAPI #{geo.id}</span>
                  </>
                )}
                <span className="text-slate-600">•</span>
                <span className="inline-flex items-center gap-1">
                  <Clock size={13} className="text-emerald-400" />
                  {now?.obsTime ? now.obsTime.replace('T', ' ').slice(0, 16) : '--'}
                  {geo?.tz ? ` (${geo.tz})` : ''}
                </span>
              </div>

              {/* Hero Temperature & Weather Condition */}
              <div className="flex flex-wrap items-center gap-6 pt-1">
                <div className="flex items-start">
                  <span className="text-7xl sm:text-8xl md:text-[6.5rem] font-semibold leading-none tracking-tighter text-white tabular-nums drop-shadow-[0_12px_40px_rgba(2,10,30,0.65)]">
                    {now ? formatTemp(now.temp, units.temp, 1).replace('°', '') : '--'}
                  </span>
                  <span className="mt-2 text-3xl sm:text-4xl font-light text-emerald-300">
                    °{units.temp}
                  </span>
                </div>

                <div className="space-y-2">
                  <div className="flex items-center gap-3">
                    <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-slate-950/60 ring-1 ring-white/12">
                      <WeatherIcon code={wmoEquiv} isDay={isDayFlag} size={30} />
                    </div>
                    <div>
                      <h1 className="text-2xl sm:text-3xl font-semibold tracking-tight text-white">
                        {now?.conditionText ?? '加载中'}
                      </h1>
                      <div className="font-mono text-xs text-slate-400">
                        QWeather #{now?.conditionCode ?? '--'} · 官方网格实况
                      </div>
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center gap-3 text-xs sm:text-sm font-mono tabular-nums">
                    <span className="rounded-full bg-slate-950/60 px-3 py-1 text-slate-200 ring-1 ring-white/10">
                      体感 {formatTemp(now?.feelsLike, units.temp, 1)}
                    </span>
                    {todayDaily && (
                      <>
                        <span className="inline-flex items-center gap-1 rounded-full bg-slate-950/60 px-3 py-1 text-amber-200 ring-1 ring-white/10">
                          <ArrowUp size={12} /> {formatTemp(todayDaily.tempMax, units.temp, 0)}
                        </span>
                        <span className="inline-flex items-center gap-1 rounded-full bg-slate-950/60 px-3 py-1 text-sky-200 ring-1 ring-white/10">
                          <ArrowDown size={12} /> {formatTemp(todayDaily.tempMin, units.temp, 0)}
                        </span>
                      </>
                    )}
                  </div>
                </div>
              </div>

              {/* Briefing */}
              <p className="max-w-[62ch] text-sm sm:text-[15px] leading-relaxed text-slate-200/90 drop-shadow-[0_2px_10px_rgba(0,0,0,0.65)]">
                {briefing}
              </p>
            </div>

            {/* 3D Sky Scene Switcher */}
            <div className="flex flex-wrap items-center gap-2 pt-2">
              <span className="inline-flex items-center gap-1.5 text-[11px] font-mono text-emerald-300/90 mr-1">
                <Sparkle size={13} weight="fill" />
                3D 苍穹渲染引擎
              </span>
              {SCENE_CHIPS.map((chip) => {
                const active = sceneOverride === chip.id;
                return (
                  <button
                    key={chip.id}
                    type="button"
                    onClick={() => onChangeSceneOverride(chip.id)}
                    className={`rounded-full px-3 py-1 text-[11px] font-medium transition-all duration-300 ease-[cubic-bezier(0.32,0.72,0,1)] ${
                      active
                        ? 'bg-emerald-400/22 text-emerald-100 ring-1 ring-emerald-400/50'
                        : 'bg-slate-950/55 text-slate-400 ring-1 ring-white/10 hover:text-slate-100'
                    }`}
                  >
                    {chip.label}
                  </button>
                );
              })}
            </div>
          </motion.div>

          {/* Right: 5-Minute Minutely Rain + Solar/Lunar Arc */}
          <motion.div
            initial={{ opacity: 0, y: 22 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.7, delay: 0.08, ease: [0.32, 0.72, 0, 1] }}
            className="lg:col-span-5 flex flex-col gap-4"
          >
            {/* 5-Minute Minutely Precipitation */}
            <div className="bezel-outer flex-1">
              <div className="bezel-inner p-4 sm:p-5 h-full flex flex-col justify-between">
                <div className="flex items-center justify-between gap-2 mb-2">
                  <div className="min-w-0">
                    <div className="flex items-center gap-1.5 text-xs font-semibold text-white">
                      <Umbrella size={14} className="text-emerald-400" />
                      未来 2 小时逐 5 分钟精准降水
                    </div>
                    <div className="mt-0.5 text-[11px] text-emerald-200/90 truncate">
                      {data?.minutely?.summary || '和风 /v7/minutely/5m 临近预报'}
                    </div>
                  </div>
                  <span className="shrink-0 rounded-full bg-emerald-400/15 px-2.5 py-0.5 font-mono text-[10px] text-emerald-300 ring-1 ring-emerald-400/30">
                    5-MIN LIVE
                  </span>
                </div>
                {minutelyChartOption ? (
                  <EChartBox option={minutelyChartOption} height={155} />
                ) : (
                  <div className="flex h-[155px] items-center justify-center text-xs text-slate-500">
                    当前坐标暂不支持 5 分钟级降水（主要覆盖中国及支持区域）
                  </div>
                )}
              </div>
            </div>

            {/* Solar & Lunar Trajectory Arc */}
            <div className="bezel-outer">
              <div className="bezel-inner px-5 py-4">
                <div className="flex items-center justify-between text-xs mb-1">
                  <span className="font-medium text-white">太阳轨迹与月相时刻</span>
                  <span className="font-mono text-[11px] text-slate-400 tabular-nums">
                    {todayDaily?.moonPhase ? `月相 ${todayDaily.moonPhase}` : ''}
                    {moonriseStr && moonsetStr ? ` · 月 ${moonriseStr}/${moonsetStr}` : ''}
                  </span>
                </div>
                <div className="flex items-center gap-4">
                  <div className="text-left">
                    <div className="text-[10px] text-slate-400">日出</div>
                    <div className="font-mono text-sm font-semibold text-amber-200 tabular-nums">
                      {sunriseStr || '--:--'}
                    </div>
                  </div>
                  <div className="flex-1">
                    <svg viewBox="0 0 240 88" className="w-full h-16 overflow-visible">
                      <defs>
                        <linearGradient id="qwSunArcGrad" x1="0%" y1="0%" x2="100%" y2="0%">
                          <stop offset="0%" stopColor="#f59e0b" stopOpacity="0.45" />
                          <stop offset="50%" stopColor="#34d399" stopOpacity="0.95" />
                          <stop offset="100%" stopColor="#fb923c" stopOpacity="0.45" />
                        </linearGradient>
                      </defs>
                      <line
                        x1="12"
                        y1="76"
                        x2="228"
                        y2="76"
                        stroke="rgba(148,163,184,0.22)"
                        strokeDasharray="3 4"
                      />
                      <path
                        d="M 20 76 Q 120 4 220 76"
                        fill="none"
                        stroke="url(#qwSunArcGrad)"
                        strokeWidth="2.2"
                      />
                      <circle cx={sunX} cy={sunY} r="10" fill="rgba(251, 191, 36, 0.22)" />
                      <circle
                        cx={sunX}
                        cy={sunY}
                        r="4.5"
                        fill="#fde68a"
                        stroke="#f59e0b"
                        strokeWidth="1.2"
                      />
                    </svg>
                  </div>
                  <div className="text-right">
                    <div className="text-[10px] text-slate-400">日落</div>
                    <div className="font-mono text-sm font-semibold text-orange-300 tabular-nums">
                      {sunsetStr || '--:--'}
                    </div>
                  </div>
                </div>
              </div>
            </div>
          </motion.div>
        </div>

        {/* 6 Core Machined Telemetry Gauges (100% QWeather) */}
        <div className="mt-8 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-6 gap-4">
          {/* 1. Wind */}
          <div className="bezel-outer-sm">
            <div className="bezel-inner-sm p-4 h-full flex flex-col justify-between gap-3">
              <div className="flex items-center justify-between text-xs text-slate-400">
                <span className="flex items-center gap-1.5">
                  <Wind size={15} className="text-emerald-400" /> 风速与风级
                </span>
                <span className="font-mono text-[10px] text-emerald-300">{now?.windScale ?? '--'}</span>
              </div>
              <div className="flex items-center justify-between">
                <div>
                  <div className="font-mono text-xl font-semibold text-white tabular-nums">
                    {formatWind(now?.windSpeedKmh, units.wind)}
                  </div>
                  <div className="text-[11px] text-slate-400 mt-0.5">
                    阵风{' '}
                    <span className="font-mono text-slate-200">
                      {now?.windGustKmh !== null && now?.windGustKmh !== undefined
                        ? formatWind(now.windGustKmh, units.wind)
                        : '--'}
                    </span>
                  </div>
                </div>
                <div className="relative flex h-11 w-11 items-center justify-center rounded-full bg-white/4 ring-1 ring-white/10">
                  <span className="absolute top-0.5 text-[8px] font-mono text-slate-500">N</span>
                  <div
                    style={{ transform: `rotate(${now?.windDegree ?? 0}deg)` }}
                    className="transition-transform duration-700"
                  >
                    <svg width="20" height="20" viewBox="0 0 24 24" fill="none">
                      <path d="M12 3L15.5 19L12 15.8L8.5 19L12 3Z" fill="#34d399" />
                    </svg>
                  </div>
                </div>
              </div>
              <div className="text-[11px] text-slate-400">
                {now?.windDir ?? '--'} ({Math.round(now?.windDegree ?? 0)}°)
              </div>
            </div>
          </div>

          {/* 2. Pressure */}
          <div className="bezel-outer-sm">
            <div className="bezel-inner-sm p-4 h-full flex flex-col justify-between gap-3">
              <div className="flex items-center justify-between text-xs text-slate-400">
                <span className="flex items-center gap-1.5">
                  <Gauge size={15} className="text-emerald-400" /> 大气压强
                </span>
                <span className="font-mono text-[10px] text-slate-300">海平面</span>
              </div>
              <div>
                <div className="font-mono text-xl font-semibold text-white tabular-nums">
                  {formatPressure(now?.pressureHpa, units.pressure)}
                </div>
                <div className="text-[11px] text-slate-400 mt-0.5">标准大气压 1013.2 hPa</div>
              </div>
              <div className="h-1.5 w-full overflow-hidden rounded-full bg-white/8">
                <div
                  className="h-full rounded-full bg-gradient-to-r from-indigo-400 via-emerald-400 to-amber-400 transition-all duration-700"
                  style={{
                    width: `${Math.max(8, Math.min(96, (((now?.pressureHpa ?? 1013) - 975) / 70) * 100))}%`,
                  }}
                />
              </div>
            </div>
          </div>

          {/* 3. Humidity & Dew */}
          <div className="bezel-outer-sm">
            <div className="bezel-inner-sm p-4 h-full flex flex-col justify-between gap-3">
              <div className="flex items-center justify-between text-xs text-slate-400">
                <span className="flex items-center gap-1.5">
                  <Drop size={15} className="text-emerald-400" /> 湿度与露点
                </span>
                <span className="font-mono text-[10px] text-slate-400">RH</span>
              </div>
              <div>
                <div className="font-mono text-xl font-semibold text-white tabular-nums">
                  {now ? `${Math.round(now.humidity)}%` : '--'}
                </div>
                <div className="text-[11px] text-slate-400 mt-0.5">
                  露点温度{' '}
                  <span className="font-mono text-slate-200">
                    {formatTemp(now?.dewPoint, units.temp, 1)}
                  </span>
                </div>
              </div>
              <div className="h-1.5 w-full overflow-hidden rounded-full bg-white/8">
                <div
                  className="h-full rounded-full bg-emerald-400 transition-all duration-700"
                  style={{ width: `${Math.min(100, now?.humidity ?? 0)}%` }}
                />
              </div>
            </div>
          </div>

          {/* 4. Visibility & Clouds */}
          <div className="bezel-outer-sm">
            <div className="bezel-inner-sm p-4 h-full flex flex-col justify-between gap-3">
              <div className="flex items-center justify-between text-xs text-slate-400">
                <span className="flex items-center gap-1.5">
                  <Eye size={15} className="text-emerald-400" /> 能见度与云量
                </span>
                <span className="font-mono text-[10px] text-slate-300 tabular-nums">
                  云 {now?.cloudCover !== null && now?.cloudCover !== undefined ? `${now.cloudCover}%` : '--'}
                </span>
              </div>
              <div>
                <div className="font-mono text-xl font-semibold text-white tabular-nums">
                  {now?.visibilityKm !== null && now?.visibilityKm !== undefined
                    ? `${now.visibilityKm.toFixed(1)} km`
                    : '--'}
                </div>
                <div className="text-[11px] text-slate-400 mt-0.5">水平大气能见度</div>
              </div>
              <div className="h-1.5 w-full overflow-hidden rounded-full bg-white/8">
                <div
                  className="h-full rounded-full bg-slate-300/80 transition-all duration-700"
                  style={{ width: `${Math.min(100, now?.cloudCover ?? 0)}%` }}
                />
              </div>
            </div>
          </div>

          {/* 5. UV & Precip */}
          <div className="bezel-outer-sm">
            <div className="bezel-inner-sm p-4 h-full flex flex-col justify-between gap-3">
              <div className="flex items-center justify-between text-xs text-slate-400">
                <span className="flex items-center gap-1.5">
                  <Sun size={15} className="text-amber-300" /> 紫外线与降水
                </span>
                <span className="text-[11px] font-medium" style={{ color: uvMeta.color }}>
                  {uvMeta.label}
                </span>
              </div>
              <div>
                <div className="font-mono text-xl font-semibold text-white tabular-nums">
                  UV {uvVal !== null ? uvVal : '--'}
                </div>
                <div className="text-[11px] text-slate-400 mt-0.5 font-mono tabular-nums">
                  当前降水 {now ? `${now.precipMm.toFixed(1)} mm` : '--'}
                </div>
              </div>
              <div className="text-[11px] text-slate-400 truncate">{uvMeta.advice}</div>
            </div>
          </div>

          {/* 6. QWeather AQI */}
          <div className="bezel-outer-sm">
            <div className="bezel-inner-sm p-4 h-full flex flex-col justify-between gap-3">
              <div className="flex items-center justify-between text-xs text-slate-400">
                <span className="flex items-center gap-1.5">
                  <Leaf size={15} className="text-emerald-400" /> 实时空气质量
                </span>
                {primaryAqi && (
                  <span
                    className="rounded-full px-2 py-0.5 text-[10px] font-medium"
                    style={{
                      color: primaryAqi.color
                        ? `rgb(${primaryAqi.color.red},${primaryAqi.color.green},${primaryAqi.color.blue})`
                        : '#34d399',
                      backgroundColor: primaryAqi.color
                        ? `rgba(${primaryAqi.color.red},${primaryAqi.color.green},${primaryAqi.color.blue},0.16)`
                        : 'rgba(52,211,153,0.16)',
                    }}
                  >
                    {primaryAqi.category}
                  </span>
                )}
              </div>
              <div>
                <div className="font-mono text-xl font-semibold text-white tabular-nums">
                  AQI {primaryAqi?.aqiDisplay ?? '--'}
                </div>
                <div className="text-[11px] text-slate-400 mt-0.5 truncate">
                  {primaryAqi?.name || 'Air Quality v1'}
                </div>
              </div>
              <div className="text-[11px] text-slate-400 truncate">
                首要：{primaryAqi?.primaryPollutant?.name || '无明显污染物'}
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* =====================================================================
          SECTION 2: QWEATHER HOURLY (48h) & DAILY (7d) FORECAST (#qw-forecast-deck)
      ===================================================================== */}
      <section id="qw-forecast-deck" className="scroll-mt-24 space-y-8">
        <div>
          <div className="mb-5 flex flex-wrap items-end justify-between gap-4">
            <div>
              <h2 className="text-2xl md:text-3xl font-semibold tracking-tight text-white">
                和风逐小时演进与 {data?.daily?.length || 7} 日预报矩阵
              </h2>
              <p className="mt-1.5 text-sm text-slate-400">
                纯和风官方气象预报引擎（Weather v1，自动兼容 v7），涵盖 48 小时逐时多维曲线与未来 7 天昼夜趋势。
              </p>
            </div>
          </div>

          {/* Inline Quick Provider Switcher Strip (QWeather vs Open-Meteo only; sub-models hidden in QWeather mode) */}
          <div className="mb-4 flex items-center gap-1.5 overflow-x-auto pb-1">
            <span className="inline-flex shrink-0 items-center gap-1 pr-1 font-mono text-[11px] text-slate-400">
              <Cpu size={13} className="text-emerald-400" />
              数据源切换
            </span>
            <button
              type="button"
              onClick={() => onChangeModel('qweather')}
              title={`${QWEATHER_MODEL.name} · ${QWEATHER_MODEL.agency} (${QWEATHER_MODEL.resolution}, ${QWEATHER_MODEL.horizonDays}天)`}
              className="inline-flex shrink-0 items-center gap-1.5 rounded-full bg-emerald-400/20 px-3 py-1.5 text-xs font-medium text-emerald-100 ring-1 ring-emerald-400/45 transition-all duration-300 ease-[cubic-bezier(0.32,0.72,0,1)]"
            >
              <span
                className="h-1.5 w-1.5 rounded-full shrink-0"
                style={{ backgroundColor: QWEATHER_MODEL.color }}
              />
              <span>和风气象</span>
              <span className="font-mono text-[10px] opacity-70">{QWEATHER_MODEL.horizonDays}d</span>
            </button>
            <button
              type="button"
              onClick={() => onChangeModel('best_match')}
              title={`切换至 Open-Meteo 多源数值模型引擎（含 ${OPEN_METEO_MODELS.length} 个预报模型）`}
              className="inline-flex shrink-0 items-center gap-1.5 rounded-full bg-white/[0.04] px-3 py-1.5 text-xs font-medium text-slate-400 ring-1 ring-white/8 transition-all duration-300 ease-[cubic-bezier(0.32,0.72,0,1)] hover:bg-white/[0.08] hover:text-white"
            >
              <span className="h-1.5 w-1.5 rounded-full shrink-0 bg-sky-400" />
              <span>Open-Meteo</span>
              <span className="font-mono text-[10px] opacity-70">{OPEN_METEO_MODELS.length}模型</span>
            </button>
          </div>

          <div className="bezel-outer">
            <div className="bezel-inner p-4 sm:p-6">
              <div className="mb-5 flex flex-wrap items-center gap-2">
                {HOURLY_DIMS.map((tab) => {
                  const Icon = tab.icon;
                  const active = hourlyDim === tab.id;
                  return (
                    <button
                      key={tab.id}
                      type="button"
                      onClick={() => setHourlyDim(tab.id)}
                      className={`flex items-center gap-1.5 rounded-full px-3.5 py-2 text-xs font-medium transition ${
                        active
                          ? 'bg-emerald-400/20 text-emerald-100 ring-1 ring-emerald-400/45'
                          : 'bg-white/4 text-slate-400 ring-1 ring-white/8 hover:text-white'
                      }`}
                    >
                      <Icon size={15} />
                      {tab.label}
                    </button>
                  );
                })}
              </div>

              {hourlyChartOption ? (
                <EChartBox option={hourlyChartOption} height={310} />
              ) : loadingModules.forecast ? (
                <div className="h-[310px] rounded-2xl skeleton-shimmer" />
              ) : (
                <div className="flex h-[240px] items-center justify-center text-xs text-slate-400">
                  暂无逐小时预报数据
                </div>
              )}

              {/* Compact 24h Horizontal Strip */}
              {data?.hourly && data.hourly.length > 0 && (
                <div className="mt-5 border-t border-white/8 pt-4 overflow-x-auto">
                  <div className="flex gap-2.5 min-w-max pb-1">
                    {data.hourly.slice(0, 24).map((h, i) => (
                      <div
                        key={h.fxTime}
                        className={`flex w-[78px] flex-col items-center gap-1.5 rounded-2xl px-2 py-2.5 ring-1 transition ${
                          i === 0
                            ? 'bg-emerald-400/14 ring-emerald-400/40'
                            : 'bg-white/[0.025] ring-white/6 hover:bg-white/[0.06]'
                        }`}
                      >
                        <span className="font-mono text-[10px] text-slate-400 tabular-nums">
                          {i === 0 ? '现在' : h.fxTime.slice(11, 16)}
                        </span>
                        <WeatherIcon
                          code={qweatherCodeToWmo(h.conditionCode)}
                          isDay={isQWeatherNightCode(h.conditionCode) ? 0 : 1}
                          size={22}
                        />
                        <span className="font-mono text-sm font-semibold text-white tabular-nums">
                          {formatTemp(h.temp, units.temp, 0)}
                        </span>
                        <span className="font-mono text-[10px] text-sky-300/90 tabular-nums">
                          {h.pop !== null && h.pop > 0 ? `${Math.round(h.pop)}%` : h.conditionText}
                        </span>
                        <div className="flex items-center gap-1 font-mono text-[9px] text-slate-400 tabular-nums">
                          <span
                            style={{ transform: `rotate(${h.windDegree}deg)` }}
                            className="inline-block text-emerald-400"
                          >
                            ↑
                          </span>
                          {convertWind(h.windSpeedKmh, units.wind)?.toFixed(0) ?? '--'}
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </div>
          </div>
        </div>

        {/* 7-Day Daily Matrix */}
        <div>
          <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-2.5">
              <CalendarBlank size={22} weight="duotone" className="text-emerald-400" />
              <h3 className="text-xl font-semibold text-white">
                和风 {data?.daily?.length || 7} 日逐天趋势矩阵
              </h3>
            </div>
            <span className="font-mono text-xs text-slate-400">
              点击任意日期展开昼夜明细、日月升落与月相
            </span>
          </div>

          <div className="bezel-outer">
            <div className="bezel-inner divide-y divide-white/[0.06]">
              {(data?.daily ?? []).map((d, idx) => {
                const leftPct = ((d.tempMin - dailyBounds.min) / dailyBounds.span) * 100;
                const widthPct = Math.max(
                  6,
                  ((d.tempMax - d.tempMin) / dailyBounds.span) * 100
                );
                const isExpanded = expandedDay === idx;
                return (
                  <div key={d.fxDate} className="transition hover:bg-white/[0.02]">
                    <button
                      type="button"
                      onClick={() => setExpandedDay(isExpanded ? null : idx)}
                      className="grid w-full grid-cols-12 items-center gap-2 px-4 sm:px-6 py-3.5 text-left"
                    >
                      <div className="col-span-3 sm:col-span-2">
                        <div className="text-sm font-medium text-white">
                          {formatWeekdayZh(d.fxDate, idx)}
                        </div>
                        <div className="font-mono text-[11px] text-slate-400 tabular-nums">
                          {d.fxDate.slice(5)}
                        </div>
                      </div>

                      <div className="col-span-3 sm:col-span-2 flex items-center gap-2">
                        <WeatherIcon code={qweatherCodeToWmo(d.iconDay)} isDay={1} size={22} />
                        <span className="hidden md:inline truncate text-xs text-slate-200">
                          {d.textDay}
                        </span>
                      </div>

                      <div className="col-span-2 sm:col-span-2 flex items-center gap-1.5 font-mono text-xs tabular-nums">
                        <Drop
                          size={13}
                          weight={(d.pop ?? 0) >= 30 || (d.precipMm ?? 0) > 0 ? 'fill' : 'regular'}
                          className={
                            (d.pop ?? 0) >= 30 || (d.precipMm ?? 0) > 0
                              ? 'text-sky-400'
                              : 'text-slate-600'
                          }
                        />
                        <span className="text-sky-300">
                          {d.pop !== null ? `${d.pop}%` : `${(d.precipMm ?? 0).toFixed(1)}mm`}
                        </span>
                      </div>

                      <div className="col-span-4 sm:col-span-4 flex items-center gap-2.5">
                        <span className="w-9 text-right font-mono text-xs text-slate-400 tabular-nums">
                          {formatTemp(d.tempMin, units.temp, 0)}
                        </span>
                        <div className="relative h-2 flex-1 rounded-full bg-white/8 overflow-hidden">
                          <div
                            className="absolute top-0 bottom-0 rounded-full bg-gradient-to-r from-sky-400 via-emerald-300 to-amber-400"
                            style={{ left: `${leftPct}%`, width: `${widthPct}%` }}
                          />
                        </div>
                        <span className="w-9 font-mono text-xs font-semibold text-white tabular-nums">
                          {formatTemp(d.tempMax, units.temp, 0)}
                        </span>
                      </div>

                      <div className="hidden sm:flex sm:col-span-2 items-center justify-end gap-3 font-mono text-xs text-slate-400">
                        <span className="hidden lg:inline">
                          {d.windDirDay} {d.windScaleDay}
                        </span>
                        <CaretDown
                          size={14}
                          className={`transition-transform duration-300 ${
                            isExpanded ? 'rotate-180 text-emerald-400' : ''
                          }`}
                        />
                      </div>
                    </button>

                    {isExpanded && (
                      <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3 bg-slate-950/45 px-5 py-4 text-xs border-t border-white/[0.05]">
                        <div>
                          <div className="text-slate-400">白天 / 夜间天气</div>
                          <div className="mt-1 text-slate-100">
                            {d.textDay} / {d.textNight}
                          </div>
                        </div>
                        <div>
                          <div className="text-slate-400">日出 / 日落</div>
                          <div className="mt-1 font-mono text-amber-200 tabular-nums">
                            {d.sunrise || '--'} / {d.sunset || '--'}
                          </div>
                        </div>
                        <div>
                          <div className="text-slate-400">月升 / 月落 / 月相</div>
                          <div className="mt-1 font-mono text-indigo-200 tabular-nums">
                            {d.moonrise || '--'} / {d.moonset || '--'}{' '}
                            {d.moonPhase ? `· ${d.moonPhase}` : ''}
                          </div>
                        </div>
                        <div>
                          <div className="text-slate-400">相对湿度 / 降水</div>
                          <div className="mt-1 font-mono text-sky-200 tabular-nums">
                            {d.humidity !== null ? `${Math.round(d.humidity)}%` : '--'} ·{' '}
                            {d.precipMm !== null ? `${d.precipMm.toFixed(1)} mm` : '--'}
                          </div>
                        </div>
                        <div>
                          <div className="text-slate-400">白天风向风力</div>
                          <div className="mt-1 font-mono text-slate-100 tabular-nums">
                            {d.windDirDay} {d.windScaleDay}
                            {d.windSpeedDayKmh !== null
                              ? ` (${formatWind(d.windSpeedDayKmh, units.wind)})`
                              : ''}
                          </div>
                        </div>
                        <div>
                          <div className="text-slate-400">紫外线峰值</div>
                          <div className="mt-1 font-mono text-amber-200 tabular-nums">
                            UV {d.uvIndex !== null ? d.uvIndex : '--'}
                          </div>
                        </div>
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      </section>

      {/* =====================================================================
          SECTION 3: OFFICIAL ALERTS & 16 LIFE INDICES (#qw-indices-deck)
      ===================================================================== */}
      <section id="qw-indices-deck" className="scroll-mt-24 space-y-6">
        <div className="flex flex-wrap items-end justify-between gap-4">
          <div>
            <h2 className="text-2xl md:text-3xl font-semibold tracking-tight text-white">
              官方气象灾害预警与 16 项生活指数
            </h2>
            <p className="mt-1.5 text-sm text-slate-400">
              覆盖实时灾害预警发布台正文与防御指南，以及穿衣、运动、洗车、防晒、感冒、花粉等 16 项生活指数。
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <div className="inline-flex rounded-full bg-slate-900/90 p-1 ring-1 ring-white/10 text-xs">
              {(['1d', '3d'] as const).map((h) => (
                <button
                  key={h}
                  type="button"
                  onClick={() => setIndicesHorizon(h)}
                  className={`rounded-full px-3.5 py-1.5 font-medium transition ${
                    indicesHorizon === h
                      ? 'bg-emerald-400/20 text-emerald-200 ring-1 ring-emerald-400/40'
                      : 'text-slate-400 hover:text-white'
                  }`}
                >
                  {h === '1d' ? '今日指数 (1d)' : '未来 3 日 (3d)'}
                </button>
              ))}
            </div>
            {indicesHorizon === '3d' && indices3dDates.length > 0 && (
              <div className="inline-flex rounded-full bg-white/5 p-1 ring-1 ring-white/10 text-xs">
                {indices3dDates.map((d) => (
                  <button
                    key={d}
                    type="button"
                    onClick={() => setIndicesDayFilter(d)}
                    className={`rounded-full px-2.5 py-1 font-mono text-[11px] transition ${
                      (indicesDayFilter || indices3dDates[0]) === d
                        ? 'bg-emerald-400/20 text-emerald-100'
                        : 'text-slate-400 hover:text-white'
                    }`}
                  >
                    {d.slice(5)}
                  </button>
                ))}
              </div>
            )}
          </div>
        </div>

        <div className="bezel-outer">
          <div className="bezel-inner p-5 sm:p-6 space-y-6">
            {/* Alerts Panel */}
            <div className="space-y-3">
              <div className="flex items-center justify-between">
                <span className="inline-flex items-center gap-2 text-sm font-semibold text-white">
                  <Warning size={17} weight="duotone" className="text-amber-400" />
                  官方实时灾害预警 ({alerts.length})
                </span>
                <span className="font-mono text-[10px] text-slate-400">
                  /weatheralert/v1/current
                </span>
              </div>

              {alerts.length > 0 ? (
                <div className="space-y-3">
                  {alerts.map((alert) => {
                    const st = getAlertStyle(alert);
                    const isOpen = expandedAlertId === alert.id;
                    return (
                      <div
                        key={alert.id}
                        className={`rounded-2xl p-4 ring-1 transition ${st.bg} ${st.ring}`}
                      >
                        <button
                          type="button"
                          onClick={() => setExpandedAlertId(isOpen ? null : alert.id)}
                          className="flex w-full items-start justify-between gap-3 text-left"
                        >
                          <div className="space-y-1">
                            <div className="flex flex-wrap items-center gap-2">
                              <span
                                className={`rounded-full px-2.5 py-0.5 text-[11px] font-semibold ring-1 ${st.badge}`}
                              >
                                {alert.eventType?.name || '灾害预警'}
                                {alert.color?.code ? ` · ${alert.color.code.toUpperCase()}` : ''}
                              </span>
                              <span className="text-xs font-semibold text-white">
                                {alert.headline}
                              </span>
                            </div>
                            <div className="font-mono text-[11px] text-slate-300/85">
                              {alert.senderName} · 生效{' '}
                              {alert.effectiveTime?.replace('T', ' ').slice(0, 16) || '--'} · 截止{' '}
                              {alert.expireTime?.replace('T', ' ').slice(0, 16) || '--'}
                            </div>
                          </div>
                          <CaretDown
                            size={16}
                            className={`shrink-0 mt-1 text-slate-300 transition-transform ${
                              isOpen ? 'rotate-180' : ''
                            }`}
                          />
                        </button>
                        <p className="mt-2.5 text-xs leading-relaxed text-slate-100/90">
                          {alert.description}
                        </p>
                        {isOpen && (alert.criteria || alert.instruction) && (
                          <div className="mt-3 space-y-2 border-t border-white/10 pt-3 text-xs text-slate-200/90">
                            {alert.criteria && (
                              <div>
                                <div className="font-semibold text-slate-300 mb-0.5">预警标准</div>
                                <p className="leading-relaxed text-slate-300/90">
                                  {alert.criteria}
                                </p>
                              </div>
                            )}
                            {alert.instruction && (
                              <div>
                                <div className="font-semibold text-slate-300 mb-0.5">防御指南</div>
                                <p className="whitespace-pre-line leading-relaxed text-slate-300/90">
                                  {alert.instruction}
                                </p>
                              </div>
                            )}
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>
              ) : (
                <div className="flex items-center gap-2.5 rounded-xl bg-emerald-400/10 px-4 py-3 text-xs text-emerald-200 ring-1 ring-emerald-400/25">
                  <ShieldCheck size={18} weight="duotone" className="text-emerald-300 shrink-0" />
                  当前观测位置暂无生效中的官方气象灾害预警信号。
                </div>
              )}
            </div>

            {/* 16 Life Indices Grid */}
            <div className="border-t border-white/8 pt-5">
              {(loadingModules.core || loadingIndices3d) && activeIndicesList.length === 0 ? (
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
                  {Array.from({ length: 8 }).map((_, i) => (
                    <div key={i} className="h-28 rounded-2xl skeleton-shimmer" />
                  ))}
                </div>
              ) : activeIndicesList.length > 0 ? (
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3.5">
                  {activeIndicesList.map((item) => (
                    <div
                      key={`${item.date}-${item.type}`}
                      className="rounded-2xl bg-slate-950/55 p-4 ring-1 ring-white/8 flex flex-col justify-between gap-2.5 hover:ring-emerald-400/30 transition"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-xs font-semibold text-white">{item.name}</span>
                        <span
                          className={`shrink-0 rounded-full px-2 py-0.5 text-[10px] font-medium ring-1 ${getIndexLevelTone(
                            item.level
                          )}`}
                        >
                          {item.category}
                        </span>
                      </div>
                      <p className="text-[11px] leading-relaxed text-slate-300/90">
                        {item.text || `当前等级：Lv.${item.level}（${item.category}）`}
                      </p>
                    </div>
                  ))}
                </div>
              ) : (
                <div className="py-8 text-center text-xs text-slate-400">
                  当前区域暂无生活指数数据
                </div>
              )}
            </div>
          </div>
        </div>
      </section>

      {/* =====================================================================
          SECTION 4: MULTI-STANDARD AIR QUALITY v1 (#qw-air-deck)
      ===================================================================== */}
      <section id="qw-air-deck" className="scroll-mt-24 space-y-5">
        <div>
          <h2 className="text-2xl md:text-3xl font-semibold tracking-tight text-white">
            和风多标准空气质量与 24h / 3 日预报
          </h2>
          <p className="mt-1.5 text-sm text-slate-400">
            同步展示中国国标、和风 QAQI 与美标等实时空气质量指数、污染物分项、周边国控监测站与未来演变趋势。
          </p>
        </div>

        <div className="bezel-outer">
          <div className="bezel-inner p-5 sm:p-6 space-y-6">
            {loadingModules.airQuality && !data?.airQuality ? (
              <div className="space-y-4">
                <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                  {[0, 1, 2].map((i) => (
                    <div key={i} className="h-36 rounded-2xl skeleton-shimmer" />
                  ))}
                </div>
                <div className="h-[235px] rounded-2xl skeleton-shimmer" />
              </div>
            ) : data?.airQuality?.current ? (
              <>
                <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
                  {data.airQuality.current.indexes.map((idx) => {
                    const c = idx.color;
                    const rgb = c ? `rgb(${c.red}, ${c.green}, ${c.blue})` : '#34d399';
                    return (
                      <div
                        key={idx.code}
                        className="rounded-2xl bg-slate-950/55 p-4 ring-1 ring-white/10 space-y-2.5"
                      >
                        <div className="flex items-center justify-between gap-2">
                          <span className="text-xs font-semibold text-white">{idx.name}</span>
                          <span
                            className="rounded-full px-2.5 py-0.5 text-[10px] font-semibold"
                            style={{
                              color: rgb,
                              backgroundColor: c
                                ? `rgba(${c.red}, ${c.green}, ${c.blue}, 0.16)`
                                : 'rgba(52,211,153,0.16)',
                            }}
                          >
                            {idx.category}
                          </span>
                        </div>
                        <div className="flex items-baseline gap-3">
                          <span
                            className="font-mono text-4xl font-semibold tabular-nums"
                            style={{ color: rgb }}
                          >
                            {idx.aqiDisplay || idx.aqi}
                          </span>
                          {idx.primaryPollutant && (
                            <span className="text-[11px] text-slate-400">
                              首要：
                              <strong className="text-slate-200">{idx.primaryPollutant.name}</strong>
                            </span>
                          )}
                        </div>
                        {idx.health?.effect && (
                          <p className="text-[11px] text-slate-300 leading-relaxed">
                            {idx.health.effect}
                          </p>
                        )}
                        {idx.health?.advice?.sensitivePopulation && (
                          <p className="text-[11px] text-slate-400 leading-relaxed">
                            敏感人群：{idx.health.advice.sensitivePopulation}
                          </p>
                        )}
                      </div>
                    );
                  })}
                </div>

                <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
                  <div className="lg:col-span-8 grid grid-cols-2 sm:grid-cols-3 md:grid-cols-6 gap-2.5">
                    {data.airQuality.current.pollutants.map((p) => (
                      <div
                        key={p.code}
                        className="rounded-xl bg-slate-950/50 p-3 ring-1 ring-white/8"
                      >
                        <div className="text-[11px] text-slate-400">{p.name}</div>
                        <div className="mt-1 font-mono text-base font-semibold text-white tabular-nums">
                          {p.concentration.value.toFixed(1)}
                        </div>
                        <div className="font-mono text-[10px] text-slate-500">
                          {p.concentration.unit}
                        </div>
                      </div>
                    ))}
                  </div>

                  <div className="lg:col-span-4 rounded-xl bg-slate-950/50 p-3.5 ring-1 ring-white/8">
                    <div className="text-[11px] font-semibold text-slate-300 mb-2">
                      周边实体空气质量监测站
                    </div>
                    {data.airQuality.current.stations.length > 0 ? (
                      <div className="flex flex-wrap gap-1.5">
                        {data.airQuality.current.stations.map((s) => (
                          <span
                            key={s.id}
                            className="rounded-full bg-white/5 px-2.5 py-1 text-[11px] text-slate-200 ring-1 ring-white/10"
                          >
                            {s.name}
                          </span>
                        ))}
                      </div>
                    ) : (
                      <div className="text-[11px] text-slate-500">基于区域网格同化评估</div>
                    )}
                  </div>
                </div>

                {airHourlyChartOption && (
                  <div>
                    <div className="mb-2 text-xs font-semibold text-white">
                      未来 24 小时空气质量趋势
                    </div>
                    <EChartBox option={airHourlyChartOption} height={240} />
                  </div>
                )}

                {data.airQuality.daily.length > 0 && (
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                    {data.airQuality.daily.slice(0, 3).map((d) => {
                      const main =
                        d.indexes.find((i) => i.code === 'cn-mee') ||
                        d.indexes.find((i) => i.code === 'us-epa') ||
                        d.indexes[0];
                      return (
                        <div
                          key={d.forecastStartTime}
                          className="rounded-xl bg-slate-950/50 p-3.5 ring-1 ring-white/8 flex items-center justify-between"
                        >
                          <div>
                            <div className="font-mono text-xs text-slate-400">
                              {d.forecastStartTime.slice(0, 10)}
                            </div>
                            <div className="mt-0.5 text-xs font-semibold text-white">
                              {main?.category || '--'}
                            </div>
                          </div>
                          <div className="text-right font-mono">
                            <div className="text-lg font-semibold text-emerald-300 tabular-nums">
                              {main?.aqiDisplay ?? '--'}
                            </div>
                            <div className="text-[10px] text-slate-400">{main?.name}</div>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}
              </>
            ) : (
              <div className="py-10 text-center text-xs text-slate-400">
                当前坐标暂无和风空气质量数据
              </div>
            )}
          </div>
        </div>
      </section>

      {/* =====================================================================
          SECTION 5: ASTRONOMY & 10-DAY TIME MACHINE (#qw-astro-deck)
      ===================================================================== */}
      <section id="qw-astro-deck" className="scroll-mt-24 space-y-6">
        <div>
          <h2 className="text-2xl md:text-3xl font-semibold tracking-tight text-white">
            天文历算、太阳高度角与 10 日时光机
          </h2>
          <p className="mt-1.5 text-sm text-slate-400">
            实时日月升落、月相照明度、太阳高度与方位角精确解算，以及按 LocationID 回溯最近 10 天历史实况。
          </p>
        </div>

        {/* Astronomy 3-Card Row */}
        <div className="bezel-outer">
          <div className="bezel-inner p-5 sm:p-6 space-y-6">
            {loadingModules.astronomy && !data?.astronomy ? (
              <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
                {[0, 1, 2].map((i) => (
                  <div key={i} className="h-48 rounded-2xl skeleton-shimmer" />
                ))}
              </div>
            ) : data?.astronomy ? (
              <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
                <div className="lg:col-span-4 rounded-2xl bg-slate-950/55 p-5 ring-1 ring-white/8 space-y-4">
                  <div className="flex items-center justify-between">
                    <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-white">
                      <SunHorizon size={16} className="text-amber-300" /> 日月升落时刻
                    </span>
                    <span className="font-mono text-[10px] text-slate-400">
                      {data.astronomy.date}
                    </span>
                  </div>
                  <div className="grid grid-cols-2 gap-3">
                    <div className="rounded-xl bg-white/[0.03] p-3 ring-1 ring-white/6">
                      <div className="text-[11px] text-slate-400">日出 Sunrise</div>
                      <div className="mt-1 font-mono text-lg font-semibold text-amber-200 tabular-nums">
                        {data.astronomy.sunrise?.slice(11, 16) || '--:--'}
                      </div>
                    </div>
                    <div className="rounded-xl bg-white/[0.03] p-3 ring-1 ring-white/6">
                      <div className="text-[11px] text-slate-400">日落 Sunset</div>
                      <div className="mt-1 font-mono text-lg font-semibold text-orange-300 tabular-nums">
                        {data.astronomy.sunset?.slice(11, 16) || '--:--'}
                      </div>
                    </div>
                    <div className="rounded-xl bg-white/[0.03] p-3 ring-1 ring-white/6">
                      <div className="text-[11px] text-slate-400">月升 Moonrise</div>
                      <div className="mt-1 font-mono text-lg font-semibold text-sky-200 tabular-nums">
                        {data.astronomy.moonrise?.slice(11, 16) || '--:--'}
                      </div>
                    </div>
                    <div className="rounded-xl bg-white/[0.03] p-3 ring-1 ring-white/6">
                      <div className="text-[11px] text-slate-400">月落 Moonset</div>
                      <div className="mt-1 font-mono text-lg font-semibold text-indigo-200 tabular-nums">
                        {data.astronomy.moonset?.slice(11, 16) || '--:--'}
                      </div>
                    </div>
                  </div>
                </div>

                <div className="lg:col-span-4 rounded-2xl bg-slate-950/55 p-5 ring-1 ring-white/8 space-y-4">
                  <div className="flex items-center justify-between">
                    <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-white">
                      <MoonStars size={16} className="text-indigo-300" /> 今日月相与照明度
                    </span>
                    <span className="font-mono text-[10px] text-slate-400">/v7/astronomy/moon</span>
                  </div>
                  {(() => {
                    const curHour = new Date().getHours();
                    const phase =
                      data.astronomy.moonPhase[curHour] || data.astronomy.moonPhase[0];
                    if (!phase) {
                      return <div className="text-xs text-slate-500">暂无逐时月相数据</div>;
                    }
                    const illum = parseFloat(phase.illumination) || 0;
                    return (
                      <div className="space-y-3">
                        <div className="flex items-center justify-between">
                          <div>
                            <div className="text-2xl font-semibold text-white">{phase.name}</div>
                            <div className="mt-0.5 font-mono text-xs text-slate-400 tabular-nums">
                              月相值 {phase.value} · 照明度 {phase.illumination}%
                            </div>
                          </div>
                          <div className="relative flex h-14 w-14 items-center justify-center rounded-full bg-indigo-500/15 ring-1 ring-indigo-300/35">
                            <div
                              className="h-9 w-9 rounded-full bg-gradient-to-tr from-slate-700 via-indigo-200 to-amber-100"
                              style={{ opacity: Math.max(0.25, illum / 100) }}
                            />
                          </div>
                        </div>
                        <div className="space-y-1">
                          <div className="flex justify-between text-[10px] font-mono text-slate-400">
                            <span>照明度</span>
                            <span>{phase.illumination}%</span>
                          </div>
                          <div className="h-1.5 w-full overflow-hidden rounded-full bg-white/8">
                            <div
                              className="h-full rounded-full bg-gradient-to-r from-indigo-400 to-amber-200"
                              style={{ width: `${Math.min(100, illum)}%` }}
                            />
                          </div>
                        </div>
                      </div>
                    );
                  })()}
                </div>

                <div className="lg:col-span-4 rounded-2xl bg-slate-950/55 p-5 ring-1 ring-white/8 space-y-4">
                  <div className="flex items-center justify-between">
                    <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-white">
                      <Compass size={16} className="text-emerald-400" /> 太阳高度角与方位角
                    </span>
                    <span className="font-mono text-[10px] text-slate-400">
                      solar-elevation-angle
                    </span>
                  </div>
                  {data.astronomy.solarAngle ? (
                    <div className="flex items-center gap-4">
                      <div className="relative flex h-24 w-24 shrink-0 items-center justify-center rounded-full bg-white/[0.03] ring-1 ring-white/12">
                        <span className="absolute top-1 text-[9px] font-mono text-slate-400">N</span>
                        <span className="absolute bottom-1 text-[9px] font-mono text-slate-500">S</span>
                        <span className="absolute left-1.5 text-[9px] font-mono text-slate-500">W</span>
                        <span className="absolute right-1.5 text-[9px] font-mono text-slate-500">E</span>
                        <div
                          style={{
                            transform: `rotate(${data.astronomy.solarAngle.solarAzimuthAngle}deg)`,
                          }}
                          className="transition-transform duration-700"
                        >
                          <svg width="56" height="56" viewBox="0 0 56 56">
                            <line
                              x1="28"
                              y1="28"
                              x2="28"
                              y2="8"
                              stroke="#fbbf24"
                              strokeWidth="2.2"
                              strokeLinecap="round"
                            />
                            <circle cx="28" cy="10" r="4" fill="#fde68a" />
                            <circle cx="28" cy="28" r="2.5" fill="#34d399" />
                          </svg>
                        </div>
                      </div>
                      <div className="flex-1 space-y-1.5 font-mono text-xs tabular-nums">
                        <div className="flex justify-between">
                          <span className="text-slate-400">太阳高度角</span>
                          <span className="font-semibold text-amber-200">
                            {data.astronomy.solarAngle.solarElevationAngle.toFixed(2)}°
                          </span>
                        </div>
                        <div className="flex justify-between">
                          <span className="text-slate-400">太阳方位角</span>
                          <span className="font-semibold text-white">
                            {data.astronomy.solarAngle.solarAzimuthAngle.toFixed(2)}°
                          </span>
                        </div>
                        <div className="flex justify-between">
                          <span className="text-slate-400">真太阳时</span>
                          <span className="text-emerald-200">
                            {data.astronomy.solarAngle.solarHour.length === 4
                              ? `${data.astronomy.solarAngle.solarHour.slice(0, 2)}:${data.astronomy.solarAngle.solarHour.slice(2)}`
                              : data.astronomy.solarAngle.solarHour || '--'}
                          </span>
                        </div>
                        <div className="flex justify-between">
                          <span className="text-slate-400">太阳时角</span>
                          <span className="text-slate-200">
                            {data.astronomy.solarAngle.hourAngle.toFixed(2)}°
                          </span>
                        </div>
                      </div>
                    </div>
                  ) : (
                    <div className="py-8 text-center text-xs text-slate-500">
                      暂无太阳高度角计算结果
                    </div>
                  )}
                </div>
              </div>
            ) : null}

            {/* 10-Day Time Machine Sub-Deck */}
            <div className="border-t border-white/8 pt-5 space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div className="flex items-center gap-2">
                  <ClockCounterClockwise size={17} weight="duotone" className="text-emerald-400" />
                  <span className="text-sm font-semibold text-white">
                    和风天气时光机（过去 10 天历史实况）
                  </span>
                  <span className="font-mono text-[10px] text-slate-400">
                    LocationID: {resolvedLocationId || '未解析'}
                  </span>
                </div>
                {!tmActivated && (
                  <button
                    type="button"
                    onClick={() => setTmActivated(true)}
                    className="rounded-full bg-emerald-400/18 px-3.5 py-1.5 text-xs font-medium text-emerald-100 ring-1 ring-emerald-400/40 hover:bg-emerald-400/28"
                  >
                    加载昨日历史实况
                  </button>
                )}
              </div>

              <div className="flex flex-wrap gap-1.5">
                {tmDateOptions.map((opt) => {
                  const active = tmActivated && selectedTmDate === opt.ymd;
                  return (
                    <button
                      key={opt.ymd}
                      type="button"
                      onClick={() => {
                        setSelectedTmDate(opt.ymd);
                        setTmActivated(true);
                      }}
                      className={`rounded-full px-3 py-1.5 font-mono text-xs transition ${
                        active
                          ? 'bg-emerald-400/20 text-emerald-100 ring-1 ring-emerald-400/45'
                          : 'bg-white/[0.04] text-slate-400 ring-1 ring-white/8 hover:text-white'
                      }`}
                    >
                      {opt.label}
                    </button>
                  );
                })}
              </div>

              {tmActivated && (
                <>
                  {loadingTm ? (
                    <div className="h-[240px] rounded-2xl skeleton-shimmer" />
                  ) : tmError ? (
                    <div className="rounded-xl bg-amber-400/10 px-4 py-3 text-xs text-amber-200 ring-1 ring-amber-400/30">
                      {tmError}
                    </div>
                  ) : timeMachine?.weatherDaily ? (
                    <div className="space-y-4">
                      <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3">
                        {[
                          {
                            label: '历史温区',
                            val: `${formatTemp(parseFloat(timeMachine.weatherDaily.tempMin), units.temp, 0)} ~ ${formatTemp(parseFloat(timeMachine.weatherDaily.tempMax), units.temp, 0)}`,
                          },
                          { label: '平均相对湿度', val: `${timeMachine.weatherDaily.humidity}%` },
                          { label: '当日累计降水', val: `${timeMachine.weatherDaily.precip} mm` },
                          {
                            label: '海平面气压',
                            val: formatPressure(
                              parseFloat(timeMachine.weatherDaily.pressure),
                              units.pressure
                            ),
                          },
                          {
                            label: '日出 / 日落',
                            val: `${timeMachine.weatherDaily.sunrise || '--'} / ${timeMachine.weatherDaily.sunset || '--'}`,
                          },
                          { label: '当日月相', val: timeMachine.weatherDaily.moonPhase || '--' },
                        ].map((kpi) => (
                          <div
                            key={kpi.label}
                            className="rounded-xl bg-slate-950/55 p-3.5 ring-1 ring-white/8"
                          >
                            <div className="text-[11px] text-slate-400">{kpi.label}</div>
                            <div className="mt-1 font-mono text-sm font-semibold text-white tabular-nums">
                              {kpi.val}
                            </div>
                          </div>
                        ))}
                      </div>
                      {timeMachineChartOption && (
                        <EChartBox option={timeMachineChartOption} height={255} />
                      )}
                    </div>
                  ) : null}
                </>
              )}
            </div>
          </div>
        </div>
      </section>

      {/* =====================================================================
          SECTION 6: GEOAPI SCENIC POIS & TOP CITIES (#qw-geo-deck)
      ===================================================================== */}
      <section id="qw-geo-deck" className="scroll-mt-24 space-y-5">
        <div>
          <h2 className="text-2xl md:text-3xl font-semibold tracking-tight text-white">
            GeoAPI 周边景区 POI 与热门城市直达
          </h2>
          <p className="mt-1.5 text-sm text-slate-400">
            基于和风 GeoAPI 实时检索当前位置周边 30km 景区观测点与国内/全球热门城市（已排除海洋站点）。
          </p>
        </div>

        <div className="bezel-outer">
          <div className="bezel-inner p-5 sm:p-6 space-y-6">
            <div>
              <div className="mb-3 flex items-center justify-between">
                <span className="inline-flex items-center gap-2 text-sm font-semibold text-white">
                  <MapPin size={16} weight="duotone" className="text-emerald-400" />
                  周边 30km 景区 POI（点击一键切换）
                </span>
                <span className="font-mono text-[10px] text-slate-400">
                  /geo/v2/poi/range?type=scenic
                </span>
              </div>

              {loadingModules.poi && !(data?.nearbyPois?.length) ? (
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
                  {Array.from({ length: 4 }).map((_, i) => (
                    <div key={i} className="h-20 rounded-xl skeleton-shimmer" />
                  ))}
                </div>
              ) : data?.nearbyPois && data.nearbyPois.length > 0 ? (
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
                  {data.nearbyPois.map((poi) => (
                    <button
                      key={poi.id}
                      type="button"
                      onClick={() =>
                        onSelectLocation(mapQWeatherGeoToLocationPoint(poi, 'qweather-poi'))
                      }
                      className="rounded-xl bg-slate-950/55 p-3.5 text-left ring-1 ring-white/8 transition hover:bg-emerald-400/12 hover:ring-emerald-400/40"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="truncate text-xs font-semibold text-white">
                          {poi.name}
                        </span>
                        <span className="shrink-0 rounded-full bg-emerald-400/15 px-1.5 py-0.5 font-mono text-[9px] text-emerald-300">
                          景区
                        </span>
                      </div>
                      <div className="mt-1 truncate text-[11px] text-slate-400">
                        {poi.adm1} · {poi.adm2}
                      </div>
                      <div className="mt-1 font-mono text-[10px] text-slate-500 tabular-nums">
                        {parseFloat(poi.lat).toFixed(3)}°, {parseFloat(poi.lon).toFixed(3)}°
                      </div>
                    </button>
                  ))}
                </div>
              ) : (
                <div className="rounded-xl bg-slate-950/45 px-4 py-4 text-xs text-slate-400 ring-1 ring-white/6">
                  当前坐标周边 30km 内未检索到景区 POI。
                </div>
              )}
            </div>

            <div className="border-t border-white/8 pt-5">
              <div className="mb-3 flex flex-wrap items-center justify-between gap-3">
                <div className="flex items-center gap-2">
                  <GlobeHemisphereEast size={16} weight="duotone" className="text-emerald-400" />
                  <span className="text-sm font-semibold text-white">和风热门城市直达</span>
                  <span className="font-mono text-[10px] text-slate-400">/geo/v2/city/top</span>
                </div>
                <div className="inline-flex rounded-full bg-slate-900/90 p-1 ring-1 ring-white/10 text-xs">
                  {([
                    ['cn', '国内热门'],
                    ['world', '全球热门'],
                  ] as const).map(([r, lbl]) => (
                    <button
                      key={r}
                      type="button"
                      onClick={() => setTopRange(r)}
                      className={`rounded-full px-3 py-1 font-medium transition ${
                        topRange === r
                          ? 'bg-emerald-400/20 text-emerald-200 ring-1 ring-emerald-400/40'
                          : 'text-slate-400 hover:text-white'
                      }`}
                    >
                      {lbl}
                    </button>
                  ))}
                </div>
              </div>

              {loadingTop ? (
                <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-2.5">
                  {Array.from({ length: 6 }).map((_, i) => (
                    <div key={i} className="h-16 rounded-xl skeleton-shimmer" />
                  ))}
                </div>
              ) : (
                <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-2.5">
                  {topCities.map((city) => (
                    <button
                      key={city.id}
                      type="button"
                      onClick={() =>
                        onSelectLocation(mapQWeatherGeoToLocationPoint(city, 'qweather-city'))
                      }
                      className="rounded-xl bg-slate-950/55 px-3 py-2.5 text-left ring-1 ring-white/8 transition hover:bg-emerald-400/12 hover:ring-emerald-400/40"
                    >
                      <div className="flex items-center justify-between gap-1">
                        <span className="truncate text-xs font-semibold text-white">
                          {city.name}
                        </span>
                        <CheckCircle size={12} className="text-emerald-400/70 shrink-0" />
                      </div>
                      <div className="mt-0.5 truncate text-[10px] text-slate-400">
                        {city.country} · {city.adm1}
                      </div>
                    </button>
                  ))}
                </div>
              )}
            </div>
          </div>
        </div>
      </section>
    </div>
  );
};
