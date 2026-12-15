import React, { useEffect, useMemo, useState } from 'react';
import {
  CloudSun,
  Warning,
  Umbrella,
  Sparkle,
  CalendarBlank,
  Leaf,
  MoonStars,
  ClockCounterClockwise,
  MapPin,
  Key,
  ArrowClockwise,
  ShieldCheck,
  Compass,
  SunHorizon,
  CheckCircle,
  Wind,
  Drop,
  Gauge,
  Eye,
  CaretDown,
  GlobeHemisphereEast,
} from '@phosphor-icons/react';
import type { LocationPoint, UnitSettings } from '../../types/weather';
import type {
  QWeatherAlertItem,
  QWeatherConfig,
  QWeatherGeoLocation,
  QWeatherIndicesData,
  QWeatherLocationData,
  QWeatherTimeMachineData,
} from '../../types/qweather';
import {
  getTimeMachineDateOptions,
  isQWeatherConfigured,
  mapQWeatherGeoToLocationPoint,
  qweatherFetchIndices,
  qweatherFetchTimeMachine,
  qweatherTopCities,
} from '../../services/qweather';
import { convertTemp, convertWind, formatPressure, formatTemp, formatWind, windUnitLabel } from '../../utils/weatherMeta';
import { EChartBox } from '../common/EChartBox';

export type QWeatherTabId =
  | 'overview'
  | 'indices'
  | 'forecast'
  | 'air'
  | 'astronomy'
  | 'timemachine'
  | 'geo';

interface QWeatherObservatoryDeckProps {
  config: QWeatherConfig;
  location: LocationPoint;
  units: UnitSettings;
  data: QWeatherLocationData | null;
  loadingModules: Record<string, boolean>;
  onEnsureModule: (module: 'forecast' | 'airQuality' | 'astronomy' | 'poi') => void;
  onLoadAllModules: () => void;
  onSelectLocation: (loc: LocationPoint) => void;
  onOpenApiKeys: () => void;
}

const TABS: {
  id: QWeatherTabId;
  label: string;
  icon: React.ComponentType<{ size?: number; weight?: 'regular' | 'duotone' | 'fill' }>;
}[] = [
  { id: 'overview', label: '实况 · 预警 · 5分降水', icon: CloudSun },
  { id: 'indices', label: '16 项生活指数', icon: Sparkle },
  { id: 'forecast', label: '48h 与 7 日预报', icon: CalendarBlank },
  { id: 'air', label: '多标空气质量', icon: Leaf },
  { id: 'astronomy', label: '天文与太阳高度角', icon: MoonStars },
  { id: 'timemachine', label: '10 日时光机', icon: ClockCounterClockwise },
  { id: 'geo', label: '周边景区与热门城市', icon: MapPin },
];

const FEATURE_CARDS = [
  { title: 'GeoAPI 地理检索', path: '/geo/v2/city · poi', desc: '城市搜索、热门城市、周边景区 POI（不含海洋潮汐站）' },
  { title: '城市天气实况与预报', path: '/weather/v1 (自动兼容 v7)', desc: '实时实况、48 小时逐时预报与 7 日逐天预报' },
  { title: '分钟级临近降水', path: '/v7/minutely/5m', desc: '未来 2 小时逐 5 分钟降水强度与自然语言摘要' },
  { title: '官方灾害预警', path: '/weatheralert/v1/current', desc: '实时气象灾害预警信号、色标、正文与防御指南' },
  { title: '16 项生活指数', path: '/v7/indices/1d · 3d', desc: '穿衣、运动、洗车、防晒、感冒、交通等全量建议' },
  { title: '多标准空气质量', path: '/airquality/v1', desc: '国标/QAQI/美标实时 AQI、污染物分项、24h 与 3 日预报' },
  { title: '天文历算', path: '/v7/astronomy', desc: '日出日落、月升月落与逐时月相、实时太阳高度/方位角' },
  { title: '时光机历史天气', path: '/v7/historical/weather', desc: '按 LocationID 回溯过去 1–10 天实况日统计与 24h 曲线' },
];

function getAlertStyle(alert: QWeatherAlertItem): {
  bg: string;
  ring: string;
  badge: string;
  text: string;
} {
  const code = (alert.color?.code || alert.severity || 'blue').toLowerCase();
  if (code === 'red' || code === 'extreme') {
    return {
      bg: 'bg-rose-500/14',
      ring: 'ring-rose-500/45',
      badge: 'bg-rose-500/25 text-rose-200 ring-rose-400/45',
      text: 'text-rose-200',
    };
  }
  if (code === 'orange' || code === 'severe') {
    return {
      bg: 'bg-orange-500/14',
      ring: 'ring-orange-400/45',
      badge: 'bg-orange-500/25 text-orange-200 ring-orange-400/45',
      text: 'text-orange-200',
    };
  }
  if (code === 'yellow' || code === 'moderate') {
    return {
      bg: 'bg-amber-400/14',
      ring: 'ring-amber-400/45',
      badge: 'bg-amber-400/25 text-amber-200 ring-amber-400/45',
      text: 'text-amber-200',
    };
  }
  return {
    bg: 'bg-sky-500/14',
    ring: 'ring-sky-400/45',
    badge: 'bg-sky-400/25 text-sky-200 ring-sky-400/45',
    text: 'text-sky-200',
  };
}

function getIndexLevelTone(levelStr: string): string {
  const lv = parseInt(levelStr, 10);
  if (Number.isNaN(lv) || lv <= 1) return 'bg-emerald-400/15 text-emerald-300 ring-emerald-400/30';
  if (lv === 2) return 'bg-sky-400/15 text-sky-200 ring-sky-400/30';
  if (lv === 3) return 'bg-amber-400/15 text-amber-200 ring-amber-400/30';
  return 'bg-rose-400/15 text-rose-200 ring-rose-400/30';
}

export const QWeatherObservatoryDeck: React.FC<QWeatherObservatoryDeckProps> = ({
  config,
  location,
  units,
  data,
  loadingModules,
  onEnsureModule,
  onLoadAllModules,
  onSelectLocation,
  onOpenApiKeys,
}) => {
  const configured = isQWeatherConfigured(config);
  const [activeTab, setActiveTab] = useState<QWeatherTabId>('overview');
  const [expandedAlertId, setExpandedAlertId] = useState<string | null>(null);

  // Indices 1d vs 3d local state
  const [indicesHorizon, setIndicesHorizon] = useState<'1d' | '3d'>('1d');
  const [indices3d, setIndices3d] = useState<QWeatherIndicesData | null>(null);
  const [indicesDayFilter, setIndicesDayFilter] = useState<string>('');
  const [loadingIndices3d, setLoadingIndices3d] = useState(false);

  // Time Machine state (on-demand per date)
  const tmDateOptions = useMemo(() => getTimeMachineDateOptions(10), []);
  const [selectedTmDate, setSelectedTmDate] = useState<string>(() => tmDateOptions[0]?.ymd ?? '');
  const [timeMachine, setTimeMachine] = useState<QWeatherTimeMachineData | null>(null);
  const [loadingTm, setLoadingTm] = useState(false);
  const [tmError, setTmError] = useState<string | null>(null);

  // Top Cities state (on-demand for geo tab)
  const [topRange, setTopRange] = useState<'cn' | 'world'>('cn');
  const [topCities, setTopCities] = useState<QWeatherGeoLocation[]>([]);
  const [loadingTop, setLoadingTop] = useState(false);

  // Trigger lazy module loading when switching tabs
  useEffect(() => {
    if (!configured) return;
    if (activeTab === 'forecast') onEnsureModule('forecast');
    if (activeTab === 'air') onEnsureModule('airQuality');
    if (activeTab === 'astronomy') onEnsureModule('astronomy');
    if (activeTab === 'geo') onEnsureModule('poi');
  }, [activeTab, configured, onEnsureModule]);

  // Reset per-location local sub-states when location changes
  useEffect(() => {
    setIndicesHorizon('1d');
    setIndices3d(null);
    setIndicesDayFilter('');
    setTimeMachine(null);
    setTmError(null);
  }, [location.latitude, location.longitude]);

  // Fetch 3d indices on demand
  useEffect(() => {
    if (!configured || activeTab !== 'indices' || indicesHorizon !== '3d' || indices3d) return;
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
  }, [configured, activeTab, indicesHorizon, indices3d, config, location.latitude, location.longitude]);

  // Fetch Time Machine on demand when user visits timemachine tab
  const resolvedLocationId = data?.geoLocation?.id || location.qweatherId;
  useEffect(() => {
    if (!configured || activeTab !== 'timemachine' || !selectedTmDate) return;
    if (!resolvedLocationId) {
      setTmError('当前坐标尚未解析到和风城市 LocationID（海面或无人区不支持时光机查询）');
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
  }, [configured, activeTab, selectedTmDate, resolvedLocationId, config]);

  // Fetch Top Cities when geo tab opens or range toggles
  useEffect(() => {
    if (!configured || activeTab !== 'geo') return;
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
  }, [configured, activeTab, topRange, config]);

  // Chart 1: Minutely 5m Precipitation
  const minutelyChartOption = useMemo(() => {
    if (!data?.minutely?.minutely?.length) return null;
    const pts = data.minutely.minutely;
    return {
      grid: { left: 40, right: 20, top: 24, bottom: 26 },
      tooltip: {
        trigger: 'axis',
        backgroundColor: 'rgba(6, 12, 24, 0.94)',
        borderColor: 'rgba(56, 189, 248, 0.35)',
        textStyle: { color: '#e2e8f0', fontSize: 11, fontFamily: 'JetBrains Mono Variable, monospace' },
      },
      xAxis: {
        type: 'category',
        data: pts.map((p) => p.fxTime.slice(11, 16)),
        axisLine: { lineStyle: { color: 'rgba(148,163,184,0.2)' } },
        axisLabel: { color: '#94a3b8', fontSize: 10, interval: 3 },
      },
      yAxis: {
        type: 'value',
        name: 'mm/5m',
        min: 0,
        max: (v: { max: number }) => Math.max(0.5, Number((v.max * 1.35).toFixed(2))),
        splitLine: { lineStyle: { color: 'rgba(148,163,184,0.08)' } },
        axisLabel: { color: '#38bdf8', fontSize: 10 },
      },
      series: [
        {
          name: '5 分钟降水量 (mm)',
          type: 'bar',
          data: pts.map((p) => p.precip),
          barMaxWidth: 12,
          itemStyle: {
            color: '#38bdf8',
            borderRadius: [4, 4, 0, 0],
          },
        },
        {
          name: '降水强度包络',
          type: 'line',
          smooth: 0.45,
          showSymbol: false,
          data: pts.map((p) => p.precip),
          lineStyle: { color: '#7dd3fc', width: 2 },
          areaStyle: { color: 'rgba(56, 189, 248, 0.14)' },
        },
      ],
    };
  }, [data?.minutely]);

  // Chart 2: QWeather Hourly Forecast
  const hourlyChartOption = useMemo(() => {
    if (!data?.hourly?.length) return null;
    const pts = data.hourly.slice(0, 48);
    return {
      grid: { left: 42, right: 44, top: 38, bottom: 30 },
      tooltip: {
        trigger: 'axis',
        backgroundColor: 'rgba(6, 12, 24, 0.94)',
        borderColor: 'rgba(56, 189, 248, 0.35)',
        textStyle: { color: '#e2e8f0', fontSize: 11, fontFamily: 'JetBrains Mono Variable, monospace' },
      },
      legend: { top: 0, textStyle: { color: '#cbd5e1', fontSize: 11 } },
      xAxis: {
        type: 'category',
        data: pts.map((p) => p.fxTime.slice(11, 16)),
        axisLine: { lineStyle: { color: 'rgba(148,163,184,0.2)' } },
        axisLabel: { color: '#94a3b8', fontSize: 10, interval: 5 },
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
          max: 100,
          splitLine: { show: false },
          axisLabel: { color: '#38bdf8', fontSize: 10, formatter: '{value}%' },
        },
      ],
      series: [
        {
          name: `和风气温 (°${units.temp})`,
          type: 'line',
          smooth: 0.4,
          showSymbol: false,
          data: pts.map((p) => convertTemp(p.temp, units.temp)),
          lineStyle: { color: '#38bdf8', width: 2.4 },
          areaStyle: { color: 'rgba(56, 189, 248, 0.16)' },
        },
        {
          name: `体感温度 (°${units.temp})`,
          type: 'line',
          smooth: 0.4,
          showSymbol: false,
          data: pts.map((p) => convertTemp(p.feelsLike, units.temp)),
          lineStyle: { color: '#f59e0b', width: 1.6, type: 'dashed' },
        },
        {
          name: '降水概率 (%)',
          type: 'bar',
          yAxisIndex: 1,
          data: pts.map((p) => p.pop ?? 0),
          barMaxWidth: 8,
          itemStyle: { color: 'rgba(56, 189, 248, 0.38)', borderRadius: [3, 3, 0, 0] },
        },
      ],
    };
  }, [data?.hourly, units.temp]);

  // Chart 3: QWeather Air Quality 24h Hourly
  const airHourlyChartOption = useMemo(() => {
    const hours = data?.airQuality?.hourly;
    if (!hours?.length) return null;
    const labels = hours.map((h) => h.forecastTime.slice(11, 16));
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
        borderColor: 'rgba(52, 211, 153, 0.35)',
        textStyle: { color: '#e2e8f0', fontSize: 11, fontFamily: 'JetBrains Mono Variable, monospace' },
      },
      legend: { top: 0, textStyle: { color: '#cbd5e1', fontSize: 11 } },
      xAxis: {
        type: 'category',
        data: labels,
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

  // Chart 4: Time Machine 24h Historical
  const timeMachineChartOption = useMemo(() => {
    if (!timeMachine?.weatherHourly?.length) return null;
    const pts = timeMachine.weatherHourly;
    const wLbl = windUnitLabel(units.wind);
    return {
      grid: { left: 42, right: 48, top: 38, bottom: 28 },
      tooltip: {
        trigger: 'axis',
        backgroundColor: 'rgba(6, 12, 24, 0.94)',
        borderColor: 'rgba(56, 189, 248, 0.35)',
        textStyle: { color: '#e2e8f0', fontSize: 11, fontFamily: 'JetBrains Mono Variable, monospace' },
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

  // Displayed indices list (1d or filtered day of 3d)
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

  const alertCount = data?.alerts?.alerts?.length ?? 0;

  // =========================================================================
  // UNCONFIGURED ONBOARDING VIEW
  // =========================================================================
  if (!configured) {
    return (
      <section id="qweather-deck" className="scroll-mt-24">
        <div className="mb-6 flex flex-wrap items-end justify-between gap-4">
          <div>
            <div className="mb-2 inline-flex items-center gap-2 rounded-full bg-sky-400/12 px-3 py-1 font-mono text-[11px] text-sky-300 ring-1 ring-sky-400/30">
              <Sparkle size={12} weight="fill" />
              QWEATHER FREE API · 8 大免费基础模块
            </div>
            <h2 className="text-2xl md:text-3xl font-semibold tracking-tight text-white">
              和风天气 QWeather 免费气象观测台
            </h2>
            <p className="mt-1.5 text-sm text-slate-400">
              已按官方文档完整接入和风 50,000 次/月免费基础服务（已排除付费的太阳辐照、海洋与热带气旋接口）。填入你的专属 API Host 与 Key 即可激活。
            </p>
          </div>
          <button
            type="button"
            onClick={onOpenApiKeys}
            className="inline-flex items-center gap-2 rounded-full bg-sky-400 px-5 py-2.5 text-xs font-semibold text-slate-950 transition hover:bg-sky-300 active:scale-[0.98]"
          >
            <Key size={15} weight="bold" />
            立即配置和风 API Host &amp; Key
          </button>
        </div>

        <div className="bezel-outer">
          <div className="bezel-inner p-5 sm:p-6">
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3.5">
              {FEATURE_CARDS.map((card) => (
                <div
                  key={card.title}
                  className="rounded-2xl bg-slate-950/55 p-4 ring-1 ring-white/8 flex flex-col justify-between gap-2"
                >
                  <div>
                    <div className="text-sm font-semibold text-white">{card.title}</div>
                    <div className="mt-1 font-mono text-[10px] text-sky-300/85">{card.path}</div>
                  </div>
                  <p className="text-xs leading-relaxed text-slate-400">{card.desc}</p>
                </div>
              ))}
            </div>
          </div>
        </div>
      </section>
    );
  }

  // =========================================================================
  // LIVE CONFIGURED OBSERVATORY VIEW
  // =========================================================================
  const now = data?.now;
  const geo = data?.geoLocation;
  const anyLoading = Object.values(loadingModules).some(Boolean);

  return (
    <section id="qweather-deck" className="scroll-mt-24">
      {/* Header */}
      <div className="mb-5 flex flex-wrap items-end justify-between gap-4">
        <div>
          <div className="mb-2 flex flex-wrap items-center gap-2">
            <span className="inline-flex items-center gap-1.5 rounded-full bg-emerald-400/14 px-3 py-1 font-mono text-[11px] text-emerald-300 ring-1 ring-emerald-400/35">
              <span className="h-1.5 w-1.5 rounded-full bg-emerald-400" />
              QWEATHER LIVE
            </span>
            {geo && (
              <span className="rounded-full bg-white/6 px-2.5 py-1 font-mono text-[11px] text-slate-200 ring-1 ring-white/10">
                GeoAPI #{geo.id} · {geo.country} {geo.adm1} {geo.adm2} {geo.name}
              </span>
            )}
            {now && (
              <span className="rounded-full bg-sky-400/12 px-2.5 py-1 font-mono text-[10px] text-sky-300 ring-1 ring-sky-400/25">
                Weather {now.sourceVersion.toUpperCase()}
              </span>
            )}
          </div>
          <h2 className="text-2xl md:text-3xl font-semibold tracking-tight text-white">
            和风天气 QWeather 全维度免费数据台
          </h2>
          <p className="mt-1 text-sm text-slate-400">
            实时同步 GeoAPI、实况与预报、5 分钟降水、灾害预警、16 项生活指数、多标空气质量、天文历算与 10 日时光机（按需懒加载并缓存 10 分钟以节省免费额度）。
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={onLoadAllModules}
            disabled={anyLoading}
            className="inline-flex items-center gap-1.5 rounded-full bg-sky-400/18 px-3.5 py-2 text-xs font-medium text-sky-100 ring-1 ring-sky-400/40 transition hover:bg-sky-400/28 disabled:opacity-50"
          >
            <ArrowClockwise size={14} className={anyLoading ? 'animate-spin' : ''} />
            全量拉取 8 模块
          </button>
          <button
            type="button"
            onClick={onOpenApiKeys}
            className="inline-flex items-center gap-1.5 rounded-full bg-white/6 px-3.5 py-2 text-xs font-medium text-slate-300 ring-1 ring-white/10 hover:bg-white/10 hover:text-white"
          >
            <Key size={14} />
            配置
          </button>
        </div>
      </div>

      {/* Global Error Notice */}
      {data?.error && (
        <div className="mb-5 rounded-2xl bg-rose-500/12 px-4 py-3.5 text-xs text-rose-200 ring-1 ring-rose-400/35 flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <Warning size={18} weight="duotone" className="text-rose-300 shrink-0" />
            <span>和风接口请求异常：{data.error}</span>
          </div>
          <button
            type="button"
            onClick={onOpenApiKeys}
            className="rounded-full bg-rose-400/20 px-3 py-1 text-[11px] font-medium text-rose-100 ring-1 ring-rose-400/35 hover:bg-rose-400/30"
          >
            检查 API Host / Key
          </button>
        </div>
      )}

      {/* Tab Navigation */}
      <div className="mb-5 flex flex-wrap gap-2">
        {TABS.map((tab) => {
          const Icon = tab.icon;
          const active = activeTab === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              onClick={() => setActiveTab(tab.id)}
              className={`flex items-center gap-1.5 rounded-full px-3.5 py-2 text-xs font-medium transition-all duration-300 ease-[cubic-bezier(0.32,0.72,0,1)] ${
                active
                  ? 'bg-sky-400/20 text-sky-100 ring-1 ring-sky-400/50 shadow-[0_0_24px_-8px_rgba(56,189,248,0.6)]'
                  : 'bg-slate-900/75 text-slate-400 ring-1 ring-white/10 hover:text-white'
              }`}
            >
              <Icon size={15} weight="duotone" />
              {tab.label}
              {tab.id === 'overview' && alertCount > 0 && (
                <span className="ml-0.5 rounded-full bg-rose-500 px-1.5 py-0.2 font-mono text-[10px] font-bold text-white">
                  {alertCount}
                </span>
              )}
            </button>
          );
        })}
      </div>

      {/* Main Content Container */}
      <div className="bezel-outer">
        <div className="bezel-inner p-5 sm:p-6">
          {/* =================================================================
              TAB 1: OVERVIEW (Current + Official Alerts + 5-Min Minutely Rain)
          ================================================================= */}
          {activeTab === 'overview' && (
            <div className="space-y-6">
              {loadingModules.core && !now ? (
                <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
                  <div className="lg:col-span-5 h-56 rounded-2xl skeleton-shimmer" />
                  <div className="lg:col-span-7 h-56 rounded-2xl skeleton-shimmer" />
                </div>
              ) : (
                <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
                  {/* QWeather Real-Time Card */}
                  <div className="lg:col-span-5 rounded-2xl bg-slate-950/55 p-5 ring-1 ring-white/8 flex flex-col justify-between gap-4">
                    <div className="flex items-center justify-between">
                      <span className="text-xs font-semibold text-white">和风实时天气实况</span>
                      <span className="font-mono text-[10px] text-slate-400 tabular-nums">
                        {now?.obsTime ? now.obsTime.replace('T', ' ').slice(0, 16) : '--'}
                      </span>
                    </div>

                    {now ? (
                      <>
                        <div className="flex items-end justify-between gap-4">
                          <div>
                            <div className="flex items-baseline gap-2">
                              <span className="font-mono text-5xl font-semibold text-white tabular-nums">
                                {formatTemp(now.temp, units.temp, 1)}
                              </span>
                              <span className="text-lg font-medium text-sky-200">
                                {now.conditionText}
                              </span>
                            </div>
                            <div className="mt-1 font-mono text-xs text-slate-400 tabular-nums">
                              体感 {formatTemp(now.feelsLike, units.temp, 1)} · 露点{' '}
                              {formatTemp(now.dewPoint, units.temp, 1)} · 代码 #{now.conditionCode}
                            </div>
                          </div>
                        </div>

                        <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5 pt-2 border-t border-white/8 text-xs">
                          <div className="rounded-xl bg-white/[0.03] p-2.5">
                            <div className="flex items-center gap-1 text-[10px] text-slate-400">
                              <Wind size={12} className="text-sky-400" /> 风力风向
                            </div>
                            <div className="mt-1 font-mono text-xs font-semibold text-white">
                              {now.windDir} {now.windScale}
                            </div>
                            <div className="font-mono text-[10px] text-slate-400">
                              {formatWind(now.windSpeedKmh, units.wind)}
                            </div>
                          </div>

                          <div className="rounded-xl bg-white/[0.03] p-2.5">
                            <div className="flex items-center gap-1 text-[10px] text-slate-400">
                              <Drop size={12} className="text-sky-400" /> 湿度 / 降水
                            </div>
                            <div className="mt-1 font-mono text-xs font-semibold text-white">
                              {Math.round(now.humidity)}%
                            </div>
                            <div className="font-mono text-[10px] text-slate-400">
                              {now.precipMm.toFixed(1)} mm
                            </div>
                          </div>

                          <div className="rounded-xl bg-white/[0.03] p-2.5">
                            <div className="flex items-center gap-1 text-[10px] text-slate-400">
                              <Gauge size={12} className="text-sky-400" /> 气压 / 云量
                            </div>
                            <div className="mt-1 font-mono text-xs font-semibold text-white">
                              {formatPressure(now.pressureHpa, units.pressure)}
                            </div>
                            <div className="font-mono text-[10px] text-slate-400">
                              云量 {now.cloudCover !== null ? `${now.cloudCover}%` : '--'}
                            </div>
                          </div>

                          <div className="rounded-xl bg-white/[0.03] p-2.5">
                            <div className="flex items-center gap-1 text-[10px] text-slate-400">
                              <Eye size={12} className="text-sky-400" /> 能见度 / UV
                            </div>
                            <div className="mt-1 font-mono text-xs font-semibold text-white">
                              {now.visibilityKm !== null ? `${now.visibilityKm} km` : '--'}
                            </div>
                            <div className="font-mono text-[10px] text-slate-400">
                              UV {now.uvIndex !== null ? now.uvIndex : '--'}
                            </div>
                          </div>
                        </div>
                      </>
                    ) : (
                      <div className="py-10 text-center text-xs text-slate-400">
                        暂无和风实时实况数据
                      </div>
                    )}
                  </div>

                  {/* Minutely 5m Precipitation Card */}
                  <div className="lg:col-span-7 rounded-2xl bg-slate-950/55 p-5 ring-1 ring-white/8 flex flex-col justify-between gap-3">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="flex items-center gap-2">
                        <Umbrella size={16} weight="duotone" className="text-sky-400" />
                        <span className="text-xs font-semibold text-white">
                          未来 2 小时逐 5 分钟高精度降水预报
                        </span>
                      </div>
                      <span className="rounded-full bg-sky-400/15 px-2.5 py-0.5 font-mono text-[10px] text-sky-200 ring-1 ring-sky-400/30">
                        /v7/minutely/5m
                      </span>
                    </div>

                    {data?.minutely ? (
                      <>
                        <div className="rounded-xl bg-sky-400/10 px-3.5 py-2 text-xs font-medium text-sky-100 ring-1 ring-sky-400/25">
                          {data.minutely.summary}
                        </div>
                        {minutelyChartOption && (
                          <EChartBox option={minutelyChartOption} height={170} />
                        )}
                      </>
                    ) : (
                      <div className="flex h-[200px] items-center justify-center text-xs text-slate-400">
                        当前区域暂不支持 5 分钟级降水预报（主要覆盖中国及部分支持区域）
                      </div>
                    )}
                  </div>
                </div>
              )}

              {/* Official Weather Alerts List */}
              <div className="rounded-2xl bg-slate-950/45 p-5 ring-1 ring-white/8 space-y-3">
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-2">
                    <Warning size={17} weight="duotone" className="text-amber-400" />
                    <span className="text-sm font-semibold text-white">官方实时气象灾害预警</span>
                    <span className="font-mono text-[10px] text-slate-400">
                      /weatheralert/v1/current
                    </span>
                  </div>
                  <span className="font-mono text-xs text-slate-400">
                    {alertCount > 0 ? `${alertCount} 条生效预警` : '安全无预警'}
                  </span>
                </div>

                {data?.alerts && data.alerts.alerts.length > 0 ? (
                  <div className="space-y-3">
                    {data.alerts.alerts.map((alert) => {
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
                            <div className="space-y-1.5">
                              <div className="flex flex-wrap items-center gap-2">
                                <span
                                  className={`rounded-full px-2.5 py-0.5 text-[11px] font-semibold ring-1 ${st.badge}`}
                                >
                                  {alert.eventType?.name || '气象预警'}
                                  {alert.color?.code ? ` · ${alert.color.code.toUpperCase()}` : ''}
                                </span>
                                <span className="text-xs font-medium text-white">
                                  {alert.headline}
                                </span>
                              </div>
                              <div className="font-mono text-[11px] text-slate-300/85">
                                发布台：{alert.senderName} · 生效：
                                {alert.effectiveTime?.replace('T', ' ').slice(0, 16) || '--'} · 截止：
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
                                  <p className="leading-relaxed text-slate-300/90">{alert.criteria}</p>
                                </div>
                              )}
                              {alert.instruction && (
                                <div>
                                  <div className="font-semibold text-slate-300 mb-0.5">官方防御指南</div>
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
                    当前观测坐标暂无生效中的官方气象灾害预警信号。
                  </div>
                )}
              </div>
            </div>
          )}

          {/* =================================================================
              TAB 2: WEATHER LIFE INDICES (16 Full Types, 1d / 3d)
          ================================================================= */}
          {activeTab === 'indices' && (
            <div className="space-y-5">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                  <div className="text-sm font-semibold text-white">
                    和风天气全量生活指数（共 {activeIndicesList.length} 项）
                  </div>
                  <div className="text-xs text-slate-400">
                    涵盖穿衣、运动、洗车、旅游、紫外线、感冒、花粉过敏、交通、晾晒、防晒等 16 项生活辅助决策
                  </div>
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  <div className="inline-flex rounded-full bg-slate-900/90 p-1 ring-1 ring-white/10 text-xs">
                    {(['1d', '3d'] as const).map((h) => (
                      <button
                        key={h}
                        type="button"
                        onClick={() => setIndicesHorizon(h)}
                        className={`rounded-full px-3 py-1 font-medium transition ${
                          indicesHorizon === h
                            ? 'bg-sky-400/20 text-sky-200 ring-1 ring-sky-400/40'
                            : 'text-slate-400 hover:text-white'
                        }`}
                      >
                        {h === '1d' ? '今日 (1d)' : '未来 3 日 (3d)'}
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
                              ? 'bg-sky-400/20 text-sky-100'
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
                      className="rounded-2xl bg-slate-950/55 p-4 ring-1 ring-white/8 flex flex-col justify-between gap-2.5 hover:ring-sky-400/30 transition"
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
                <div className="py-12 text-center text-xs text-slate-400">
                  当前区域暂无和风生活指数数据
                </div>
              )}
            </div>
          )}

          {/* =================================================================
              TAB 3: QWEATHER HOURLY (48h) & DAILY (7d) FORECAST
          ================================================================= */}
          {activeTab === 'forecast' && (
            <div className="space-y-6">
              {loadingModules.forecast && !data?.hourly?.length ? (
                <div className="space-y-4">
                  <div className="h-[260px] rounded-2xl skeleton-shimmer" />
                  <div className="h-44 rounded-2xl skeleton-shimmer" />
                </div>
              ) : (
                <>
                  <div>
                    <div className="mb-3 flex items-center justify-between">
                      <span className="text-sm font-semibold text-white">
                        和风逐小时预报曲线（{data?.hourly?.length ?? 0} 小时）
                      </span>
                      <span className="font-mono text-[11px] text-slate-400">
                        /weather/v1/hourly · 自动兼容 v7/24h
                      </span>
                    </div>
                    {hourlyChartOption ? (
                      <EChartBox option={hourlyChartOption} height={265} />
                    ) : (
                      <div className="py-10 text-center text-xs text-slate-400">暂无逐小时预报数据</div>
                    )}
                  </div>

                  <div className="border-t border-white/8 pt-5">
                    <div className="mb-3 flex items-center justify-between">
                      <span className="text-sm font-semibold text-white">
                        和风 {data?.daily?.length ?? 0} 日逐天天气预报
                      </span>
                      <span className="font-mono text-[11px] text-slate-400">
                        /weather/v1/daily · 自动兼容 v7/7d
                      </span>
                    </div>
                    <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-7 gap-2.5">
                      {(data?.daily ?? []).map((d, idx) => (
                        <div
                          key={d.fxDate}
                          className={`rounded-2xl p-3.5 ring-1 space-y-2 ${
                            idx === 0
                              ? 'bg-sky-400/12 ring-sky-400/35'
                              : 'bg-slate-950/55 ring-white/8'
                          }`}
                        >
                          <div className="flex items-center justify-between">
                            <span className="font-mono text-xs font-semibold text-white">
                              {idx === 0 ? '今天' : idx === 1 ? '明天' : d.fxDate.slice(5)}
                            </span>
                            {d.uvIndex !== null && (
                              <span className="font-mono text-[10px] text-amber-300">
                                UV {d.uvIndex}
                              </span>
                            )}
                          </div>
                          <div className="text-xs text-sky-200 font-medium truncate">
                            {d.textDay}
                            {d.textNight && d.textNight !== d.textDay ? ` 转 ${d.textNight}` : ''}
                          </div>
                          <div className="font-mono text-sm font-semibold text-white tabular-nums">
                            {formatTemp(d.tempMin, units.temp, 0)} ~{' '}
                            {formatTemp(d.tempMax, units.temp, 0)}
                          </div>
                          <div className="space-y-0.5 text-[10px] text-slate-400 font-mono">
                            <div>
                              {d.windDirDay} {d.windScaleDay}
                            </div>
                            <div>
                              湿度 {d.humidity !== null ? `${Math.round(d.humidity)}%` : '--'}
                              {d.pop !== null ? ` · 降水 ${d.pop}%` : ''}
                            </div>
                            {d.moonPhase && <div className="text-slate-500">{d.moonPhase}</div>}
                          </div>
                        </div>
                      ))}
                    </div>
                  </div>
                </>
              )}
            </div>
          )}

          {/* =================================================================
              TAB 4: AIR QUALITY v1 (Multi-standard Current + Hourly + Daily)
          ================================================================= */}
          {activeTab === 'air' && (
            <div className="space-y-6">
              {loadingModules.airQuality && !data?.airQuality ? (
                <div className="space-y-4">
                  <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                    {[0, 1, 2].map((i) => (
                      <div key={i} className="h-36 rounded-2xl skeleton-shimmer" />
                    ))}
                  </div>
                  <div className="h-[240px] rounded-2xl skeleton-shimmer" />
                </div>
              ) : data?.airQuality?.current ? (
                <>
                  {/* Multi-standard AQI Indexes */}
                  <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
                    {data.airQuality.current.indexes.map((idx) => {
                      const c = idx.color;
                      const rgb = c ? `rgb(${c.red}, ${c.green}, ${c.blue})` : '#38bdf8';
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
                                  : 'rgba(56,189,248,0.16)',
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
                                首要污染物：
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

                  {/* Pollutants & Nearby Monitoring Stations */}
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

                  {/* 24h AQI Forecast Chart */}
                  {airHourlyChartOption && (
                    <div>
                      <div className="mb-2 text-xs font-semibold text-white">
                        未来 24 小时空气质量演变趋势
                      </div>
                      <EChartBox option={airHourlyChartOption} height={235} />
                    </div>
                  )}

                  {/* 3-Day AQI Forecast */}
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
                <div className="py-12 text-center text-xs text-slate-400">
                  当前位置暂无和风 Air Quality v1 数据
                </div>
              )}
            </div>
          )}

          {/* =================================================================
              TAB 5: ASTRONOMY (Sun, Moon Phase, Solar Elevation & Azimuth)
          ================================================================= */}
          {activeTab === 'astronomy' && (
            <div className="space-y-5">
              {loadingModules.astronomy && !data?.astronomy ? (
                <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
                  {[0, 1, 2].map((i) => (
                    <div key={i} className="h-52 rounded-2xl skeleton-shimmer" />
                  ))}
                </div>
              ) : data?.astronomy ? (
                <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
                  {/* Sun & Moon Rise/Set */}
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

                  {/* Moon Phase */}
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
                              <span>照明度进度</span>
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

                  {/* Real-Time Solar Elevation & Azimuth */}
                  <div className="lg:col-span-4 rounded-2xl bg-slate-950/55 p-5 ring-1 ring-white/8 space-y-4">
                    <div className="flex items-center justify-between">
                      <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-white">
                        <Compass size={16} className="text-sky-400" /> 实时太阳高度角与方位角
                      </span>
                      <span className="font-mono text-[10px] text-slate-400">
                        solar-elevation-angle
                      </span>
                    </div>

                    {data.astronomy.solarAngle ? (
                      <div className="flex items-center gap-4">
                        {/* Azimuth SVG Compass */}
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
                              <circle cx="28" cy="28" r="2.5" fill="#38bdf8" />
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
                            <span className="text-sky-200">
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
              ) : (
                <div className="py-12 text-center text-xs text-slate-400">暂无天文数据</div>
              )}
            </div>
          )}

          {/* =================================================================
              TAB 6: TIME MACHINE (Past 1–10 Days Historical Reanalysis)
          ================================================================= */}
          {activeTab === 'timemachine' && (
            <div className="space-y-5">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                  <div className="text-sm font-semibold text-white">
                    和风天气时光机（最近 10 天历史实况回溯）
                  </div>
                  <div className="text-xs text-slate-400">
                    使用 GeoAPI 解析的 LocationID{' '}
                    <code className="font-mono text-sky-300">
                      {resolvedLocationId || '未解析'}
                    </code>{' '}
                    按日按需查询历史再分析气象数据
                  </div>
                </div>
              </div>

              {/* 10-Day Date Picker Chips */}
              <div className="flex flex-wrap gap-1.5">
                {tmDateOptions.map((opt) => {
                  const active = selectedTmDate === opt.ymd;
                  return (
                    <button
                      key={opt.ymd}
                      type="button"
                      onClick={() => setSelectedTmDate(opt.ymd)}
                      className={`rounded-full px-3 py-1.5 font-mono text-xs transition ${
                        active
                          ? 'bg-sky-400/20 text-sky-100 ring-1 ring-sky-400/45'
                          : 'bg-white/[0.04] text-slate-400 ring-1 ring-white/8 hover:text-white'
                      }`}
                    >
                      {opt.label}
                    </button>
                  );
                })}
              </div>

              {loadingTm ? (
                <div className="space-y-4">
                  <div className="grid grid-cols-2 sm:grid-cols-5 gap-3">
                    {Array.from({ length: 5 }).map((_, i) => (
                      <div key={i} className="h-20 rounded-xl skeleton-shimmer" />
                    ))}
                  </div>
                  <div className="h-[250px] rounded-2xl skeleton-shimmer" />
                </div>
              ) : tmError ? (
                <div className="rounded-xl bg-amber-400/10 px-4 py-3 text-xs text-amber-200 ring-1 ring-amber-400/30">
                  {tmError}
                </div>
              ) : timeMachine?.weatherDaily ? (
                <>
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
                      {
                        label: '当日月相',
                        val: timeMachine.weatherDaily.moonPhase || '--',
                      },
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
                    <EChartBox option={timeMachineChartOption} height={265} />
                  )}
                </>
              ) : (
                <div className="py-10 text-center text-xs text-slate-400">
                  该日期暂无历史回溯数据
                </div>
              )}
            </div>
          )}

          {/* =================================================================
              TAB 7: GEOAPI SCENIC POI RANGE & TOP CITIES
          ================================================================= */}
          {activeTab === 'geo' && (
            <div className="space-y-6">
              {/* Nearby Scenic POIs */}
              <div>
                <div className="mb-3 flex items-center justify-between">
                  <div className="flex items-center gap-2">
                    <MapPin size={16} weight="duotone" className="text-sky-400" />
                    <span className="text-sm font-semibold text-white">
                      周边 30km 景区 POI 观测点（点击一键切换）
                    </span>
                  </div>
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
                        className="rounded-xl bg-slate-950/55 p-3.5 text-left ring-1 ring-white/8 transition hover:bg-sky-400/12 hover:ring-sky-400/40"
                      >
                        <div className="flex items-center justify-between gap-2">
                          <span className="truncate text-xs font-semibold text-white">
                            {poi.name}
                          </span>
                          <span className="shrink-0 rounded-full bg-sky-400/15 px-1.5 py-0.5 font-mono text-[9px] text-sky-300">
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
                    当前坐标周边 30km 内未检索到景区 POI（可切换至城市中心或旅游景区周边体验）。
                  </div>
                )}
              </div>

              {/* Top Cities */}
              <div className="border-t border-white/8 pt-5">
                <div className="mb-3 flex flex-wrap items-center justify-between gap-3">
                  <div className="flex items-center gap-2">
                    <GlobeHemisphereEast size={16} weight="duotone" className="text-sky-400" />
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
                            ? 'bg-sky-400/20 text-sky-200 ring-1 ring-sky-400/40'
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
                        className="rounded-xl bg-slate-950/55 px-3 py-2.5 text-left ring-1 ring-white/8 transition hover:bg-sky-400/12 hover:ring-sky-400/40"
                      >
                        <div className="flex items-center justify-between gap-1">
                          <span className="truncate text-xs font-semibold text-white">
                            {city.name}
                          </span>
                          <CheckCircle size={12} className="text-sky-400/70 shrink-0" />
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
          )}
        </div>
      </div>
    </section>
  );
};
