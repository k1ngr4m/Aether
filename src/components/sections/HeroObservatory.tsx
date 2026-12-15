import React, { useMemo, useState } from 'react';
import { motion } from 'motion/react';
import {
  Star,
  MapPin,
  Wind,
  Gauge,
  Drop,
  Eye,
  Sun,
  Lightning,
  Clock,
  Sparkle,
  Mountains,
  ArrowUp,
  ArrowDown,
  Warning,
  CaretDown,
} from '@phosphor-icons/react';
import type { FullWeatherBundle, SceneOverride, UnitSettings } from '../../types/weather';
import type { QWeatherAlertsData, QWeatherMinutelyData, QWeatherNowData } from '../../types/qweather';
import { getForecastModelMeta } from '../../services/openMeteo';
import {
  buildWeatherBriefing,
  convertTemp,
  degreesToCompass,
  formatCoordinatePair,
  formatPressure,
  formatTemp,
  formatWind,
  getAqiMeta,
  getBeaufortScale,
  getCapeRisk,
  getUvMeta,
  getWmoMeta,
  parseLocalMinutes,
} from '../../utils/weatherMeta';
import { WeatherIcon } from '../common/WeatherIcon';
import { EChartBox } from '../common/EChartBox';

interface HeroObservatoryProps {
  bundle: FullWeatherBundle;
  units: UnitSettings;
  isFavorite: boolean;
  sceneOverride: SceneOverride;
  qweatherNow?: QWeatherNowData | null;
  qweatherAlerts?: QWeatherAlertsData | null;
  qweatherMinutely?: QWeatherMinutelyData | null;
  onToggleFavorite: () => void;
  onChangeSceneOverride: (scene: SceneOverride) => void;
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

export const HeroObservatory: React.FC<HeroObservatoryProps> = ({
  bundle,
  units,
  isFavorite,
  sceneOverride,
  qweatherNow,
  qweatherAlerts,
  qweatherMinutely,
  onToggleFavorite,
  onChangeSceneOverride,
}) => {
  const [nowcastMode, setNowcastMode] = useState<'om15' | 'qw5'>('om15');
  const [alertExpanded, setAlertExpanded] = useState(false);
  const { forecast, airQuality, location, modelId } = bundle;
  const modelMeta = getForecastModelMeta(modelId);
  const cur = forecast.current;
  const wmo = getWmoMeta(cur.weather_code, cur.is_day);

  // Locate current hourly index for extended current metrics (visibility, dew point, CAPE, etc.)
  const currentHourIdx = useMemo(() => {
    const targetPrefix = cur.time.slice(0, 13);
    const idx = forecast.hourly.time.findIndex((t) => t.startsWith(targetPrefix));
    return idx >= 0 ? idx : 0;
  }, [cur.time, forecast.hourly.time]);

  const todayMax = forecast.daily.temperature_2m_max[0];
  const todayMin = forecast.daily.temperature_2m_min[0];
  const todayPrecipProb = forecast.daily.precipitation_probability_max[0];
  const sunriseIso = forecast.daily.sunrise[0] ?? '';
  const sunsetIso = forecast.daily.sunset[0] ?? '';
  const daylightSec = forecast.daily.daylight_duration[0] ?? 43200;
  const sunshineSec = forecast.daily.sunshine_duration[0] ?? 0;

  const h = forecast.hourly;
  const dewPoint = h.dew_point_2m[currentHourIdx];
  const wetBulb = h.wet_bulb_temperature_2m[currentHourIdx];
  const vpd = h.vapour_pressure_deficit[currentHourIdx];
  const visibilityM = h.visibility[currentHourIdx];
  const uvNow = h.uv_index[currentHourIdx];
  const uvClear = h.uv_index_clear_sky[currentHourIdx];
  const shortwaveNow = h.shortwave_radiation[currentHourIdx];
  const capeNow = h.cape[currentHourIdx];
  const freezingLvl = h.freezing_level_height[currentHourIdx];
  const boundaryLvl = h.boundary_layer_height[currentHourIdx];
  const cloudLow = h.cloud_cover_low[currentHourIdx] ?? 0;
  const cloudMid = h.cloud_cover_mid[currentHourIdx] ?? 0;
  const cloudHigh = h.cloud_cover_high[currentHourIdx] ?? 0;

  // 3h pressure trend
  const prev3hPressure = h.pressure_msl[Math.max(0, currentHourIdx - 3)];
  const pressureMsl = cur.pressure_msl ?? 1013.25;
  const pressureDelta =
    prev3hPressure !== null && prev3hPressure !== undefined && cur.pressure_msl !== null && cur.pressure_msl !== undefined
      ? cur.pressure_msl - prev3hPressure
      : 0;

  const windSpeedNow = cur.wind_speed_10m ?? 0;
  const windDirNow = cur.wind_direction_10m ?? 0;
  const humidityNow = cur.relative_humidity_2m ?? 0;
  const cloudCoverNow = cur.cloud_cover ?? 0;

  const compass = degreesToCompass(cur.wind_direction_10m);
  const beaufort = getBeaufortScale(windSpeedNow);
  const aqiVal = airQuality?.current?.us_aqi ?? null;
  const aqiMeta = getAqiMeta(aqiVal);
  const uvMeta = getUvMeta(uvNow);
  const capeMeta = getCapeRisk(capeNow);

  const briefing = buildWeatherBriefing(
    cur.temperature_2m ?? 0,
    cur.apparent_temperature ?? cur.temperature_2m ?? 0,
    wmo.zh,
    windSpeedNow,
    windDirNow,
    humidityNow,
    aqiVal,
    todayPrecipProb,
    todayMax,
    todayMin
  );

  // Solar arc progress 0..1
  const solarProgress = useMemo(() => {
    if (!sunriseIso || !sunsetIso) return 0.5;
    const nowM = parseLocalMinutes(cur.time);
    const srM = parseLocalMinutes(sunriseIso);
    const ssM = parseLocalMinutes(sunsetIso);
    if (ssM <= srM) return 0.5;
    return Math.max(0, Math.min(1, (nowM - srM) / (ssM - srM)));
  }, [cur.time, sunriseIso, sunsetIso]);

  // 15-Minute Nowcast ECharts Option (next 6 hours = 24 intervals)
  const nowcastOption = useMemo(() => {
    const m15 = forecast.minutely_15;
    if (!m15 || !m15.time.length) return null;
    const startIdx = Math.max(
      0,
      m15.time.findIndex((t) => t >= cur.time)
    );
    const sliceEnd = Math.min(m15.time.length, startIdx + 24);
    const labels = m15.time.slice(startIdx, sliceEnd).map((t) => t.slice(11, 16));
    const temps = m15.temperature_2m
      .slice(startIdx, sliceEnd)
      .map((v) => convertTemp(v, units.temp));
    const precips = m15.precipitation.slice(startIdx, sliceEnd).map((v) => v ?? 0);

    return {
      grid: { left: 36, right: 44, top: 20, bottom: 22 },
      tooltip: {
        trigger: 'axis',
        backgroundColor: 'rgba(6, 12, 24, 0.92)',
        borderColor: 'rgba(56, 189, 248, 0.35)',
        textStyle: { color: '#e2e8f0', fontSize: 11, fontFamily: 'JetBrains Mono Variable, monospace' },
      },
      xAxis: {
        type: 'category',
        data: labels,
        axisLine: { lineStyle: { color: 'rgba(148,163,184,0.2)' } },
        axisLabel: { color: '#94a3b8', fontSize: 10, interval: 5 },
      },
      yAxis: [
        {
          type: 'value',
          scale: true,
          splitLine: { lineStyle: { color: 'rgba(148,163,184,0.08)' } },
          axisLabel: { color: '#94a3b8', fontSize: 10, formatter: '{value}°' },
        },
        {
          type: 'value',
          min: 0,
          max: (v: { max: number }) => Math.max(1.5, Math.ceil(v.max * 1.4)),
          splitLine: { show: false },
          axisLabel: { color: '#38bdf8', fontSize: 9, formatter: '{value}mm' },
        },
      ],
      series: [
        {
          name: '15分降水量',
          type: 'bar',
          yAxisIndex: 1,
          data: precips,
          barMaxWidth: 8,
          itemStyle: { color: 'rgba(56, 189, 248, 0.55)', borderRadius: [4, 4, 0, 0] },
        },
        {
          name: `气温 (°${units.temp})`,
          type: 'line',
          smooth: 0.45,
          showSymbol: false,
          data: temps,
          lineStyle: { color: '#f8fafc', width: 2 },
          areaStyle: {
            color: {
              type: 'linear',
              x: 0,
              y: 0,
              x2: 0,
              y2: 1,
              colorStops: [
                { offset: 0, color: 'rgba(56, 189, 248, 0.28)' },
                { offset: 1, color: 'rgba(56, 189, 248, 0.0)' },
              ],
            },
          },
        },
      ],
    };
  }, [forecast.minutely_15, cur.time, units.temp]);

  // Next 6h total 15-min precipitation sum
  const next6hPrecip = useMemo(() => {
    const m15 = forecast.minutely_15;
    if (!m15) return 0;
    const startIdx = Math.max(
      0,
      m15.time.findIndex((t) => t >= cur.time)
    );
    return m15.precipitation
      .slice(startIdx, startIdx + 24)
      .reduce<number>((acc, v) => acc + (v ?? 0), 0);
  }, [forecast.minutely_15, cur.time]);

  // QWeather 5-Minute Minutely Chart Option (next 2h = 24 intervals)
  const qwMinutelyOption = useMemo(() => {
    if (!qweatherMinutely?.minutely?.length) return null;
    const pts = qweatherMinutely.minutely;
    return {
      grid: { left: 38, right: 16, top: 20, bottom: 22 },
      tooltip: {
        trigger: 'axis',
        backgroundColor: 'rgba(6, 12, 24, 0.92)',
        borderColor: 'rgba(56, 189, 248, 0.35)',
        textStyle: { color: '#e2e8f0', fontSize: 11, fontFamily: 'JetBrains Mono Variable, monospace' },
      },
      xAxis: {
        type: 'category',
        data: pts.map((p) => p.fxTime.slice(11, 16)),
        axisLine: { lineStyle: { color: 'rgba(148,163,184,0.2)' } },
        axisLabel: { color: '#94a3b8', fontSize: 10, interval: 5 },
      },
      yAxis: {
        type: 'value',
        min: 0,
        max: (v: { max: number }) => Math.max(0.5, Number((v.max * 1.4).toFixed(2))),
        splitLine: { lineStyle: { color: 'rgba(148,163,184,0.08)' } },
        axisLabel: { color: '#38bdf8', fontSize: 9, formatter: '{value}mm' },
      },
      series: [
        {
          name: '和风5分降水',
          type: 'bar',
          data: pts.map((p) => p.precip),
          barMaxWidth: 9,
          itemStyle: { color: '#38bdf8', borderRadius: [4, 4, 0, 0] },
        },
        {
          name: '趋势包络',
          type: 'line',
          smooth: 0.45,
          showSymbol: false,
          data: pts.map((p) => p.precip),
          lineStyle: { color: '#7dd3fc', width: 2 },
          areaStyle: { color: 'rgba(56, 189, 248, 0.16)' },
        },
      ],
    };
  }, [qweatherMinutely]);

  const effectiveNowcastMode = nowcastMode === 'qw5' && qwMinutelyOption ? 'qw5' : 'om15';
  const activeAlerts = qweatherAlerts?.alerts ?? [];
  const primaryAlert = activeAlerts[0] ?? null;

  // Sun coordinates on arc SVG (quadratic curve from (20,76) via (120,4) to (220,76))
  const t = solarProgress;
  const sunX = (1 - t) * (1 - t) * 20 + 2 * (1 - t) * t * 120 + t * t * 220;
  const sunY = (1 - t) * (1 - t) * 76 + 2 * (1 - t) * t * 4 + t * t * 76;

  return (
    <section id="hero-deck" className="relative pt-24 pb-10">
      {/* Official QWeather Active Disaster Alert Banner */}
      {primaryAlert && (
        <div className="mb-5 rounded-2xl bg-amber-500/14 px-4 py-3 backdrop-blur-xl ring-1 ring-amber-400/45 shadow-[0_12px_36px_rgba(0,0,0,0.45)]">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <button
              type="button"
              onClick={() => setAlertExpanded((v) => !v)}
              className="flex flex-1 items-center gap-2.5 text-left"
            >
              <Warning size={19} weight="fill" className="text-amber-300 shrink-0" />
              <div className="min-w-0">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="rounded-full bg-amber-400/25 px-2 py-0.5 font-mono text-[10px] font-semibold text-amber-100 ring-1 ring-amber-300/40">
                    和风官方预警 · {primaryAlert.eventType?.name || '灾害预警'}
                  </span>
                  <span className="text-xs sm:text-sm font-semibold text-white truncate">
                    {primaryAlert.headline}
                  </span>
                  {activeAlerts.length > 1 && (
                    <span className="font-mono text-[10px] text-amber-200">
                      +{activeAlerts.length - 1} 条预警
                    </span>
                  )}
                </div>
              </div>
              <CaretDown
                size={15}
                className={`ml-auto shrink-0 text-amber-200 transition-transform ${
                  alertExpanded ? 'rotate-180' : ''
                }`}
              />
            </button>
            <a
              href="#qweather-deck"
              className="rounded-full bg-white/10 px-2.5 py-1 text-[11px] font-medium text-amber-100 hover:bg-white/15"
            >
              查看详情
            </a>
          </div>
          {alertExpanded && (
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
        {/* Left: Primary Atmospheric Readout */}
        <motion.div
          initial={{ opacity: 0, y: 18 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.7, ease: [0.32, 0.72, 0, 1] }}
          className="lg:col-span-7 flex flex-col justify-between gap-6"
        >
          <div className="space-y-5">
            {/* Location Pill & Coordinates */}
            <div className="flex flex-wrap items-center gap-2.5">
              <div className="inline-flex items-center gap-2 rounded-full bg-slate-950/60 px-3.5 py-1.5 backdrop-blur-md ring-1 ring-white/12">
                <MapPin size={15} weight="duotone" className="text-sky-400" />
                <span className="text-sm font-semibold text-white">{location.name}</span>
                <span className="text-xs text-slate-400">{location.sublabel}</span>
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

              <div
                title={`${modelMeta.name} · ${modelMeta.agency} (${modelMeta.description})`}
                className="inline-flex items-center gap-1.5 rounded-full bg-slate-950/55 px-3 py-1.5 font-mono text-[11px] text-slate-200 backdrop-blur-md ring-1 ring-white/10"
              >
                <span
                  className="h-2 w-2 rounded-full shrink-0"
                  style={{ backgroundColor: modelMeta.color }}
                />
                <span>{modelMeta.name}</span>
                <span className="text-slate-500">·</span>
                <span className="text-slate-400">{modelMeta.resolution}</span>
              </div>
            </div>

            {/* Precision Geodetic Metadata Strip */}
            <div className="flex flex-wrap items-center gap-x-4 gap-y-1.5 font-mono text-xs text-slate-300/90 tabular-nums">
              <span>{formatCoordinatePair(location.latitude, location.longitude)}</span>
              <span className="text-slate-600">•</span>
              <span className="inline-flex items-center gap-1">
                <Mountains size={13} className="text-sky-400" />
                海拔 {Math.round(location.elevation ?? forecast.elevation ?? 0)} m
              </span>
              <span className="text-slate-600">•</span>
              <span className="inline-flex items-center gap-1">
                <Clock size={13} className="text-sky-400" />
                {cur.time.replace('T', ' ')} ({forecast.timezone_abbreviation})
              </span>
            </div>

            {/* Hero Temperature & Weather Condition */}
            <div className="flex flex-wrap items-center gap-6 pt-1">
              <div className="flex items-start">
                <span className="text-7xl sm:text-8xl md:text-[6.5rem] font-semibold leading-none tracking-tighter text-white tabular-nums drop-shadow-[0_12px_40px_rgba(2,10,30,0.65)]">
                  {formatTemp(cur.temperature_2m, units.temp, 1).replace('°', '')}
                </span>
                <span className="mt-2 text-3xl sm:text-4xl font-light text-sky-300">
                  °{units.temp}
                </span>
              </div>

              <div className="space-y-2">
                <div className="flex items-center gap-3">
                  <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-slate-950/60 ring-1 ring-white/12">
                    <WeatherIcon code={cur.weather_code} isDay={cur.is_day} size={30} />
                  </div>
                  <div>
                    <h1 className="text-2xl sm:text-3xl font-semibold tracking-tight text-white">
                      {wmo.zh}
                    </h1>
                    <div className="font-mono text-xs text-slate-400">
                      WMO #{cur.weather_code} · {wmo.en}
                    </div>
                  </div>
                </div>

                <div className="flex flex-wrap items-center gap-3 text-xs sm:text-sm font-mono tabular-nums">
                  <span className="rounded-full bg-slate-950/60 px-3 py-1 text-slate-200 ring-1 ring-white/10">
                    体感 {formatTemp(cur.apparent_temperature, units.temp, 1)}
                  </span>
                  <span className="inline-flex items-center gap-1 rounded-full bg-slate-950/60 px-3 py-1 text-amber-200 ring-1 ring-white/10">
                    <ArrowUp size={12} /> {formatTemp(todayMax, units.temp, 0)}
                  </span>
                  <span className="inline-flex items-center gap-1 rounded-full bg-slate-950/60 px-3 py-1 text-sky-200 ring-1 ring-white/10">
                    <ArrowDown size={12} /> {formatTemp(todayMin, units.temp, 0)}
                  </span>
                  {qweatherNow && (
                    <a
                      href="#qweather-deck"
                      className="inline-flex items-center gap-1.5 rounded-full bg-emerald-400/14 px-3 py-1 text-xs text-emerald-200 ring-1 ring-emerald-400/35 hover:bg-emerald-400/22"
                    >
                      和风实况 {formatTemp(qweatherNow.temp, units.temp, 1)} · {qweatherNow.conditionText}
                    </a>
                  )}
                </div>
              </div>
            </div>

            {/* Meteorological Briefing */}
            <p className="max-w-[60ch] text-sm sm:text-[15px] leading-relaxed text-slate-200/90 drop-shadow-[0_2px_10px_rgba(0,0,0,0.65)]">
              {briefing}
            </p>
          </div>

          {/* Interactive 3D Sky Scene Switcher */}
          <div className="flex flex-wrap items-center gap-2 pt-2">
            <span className="inline-flex items-center gap-1.5 text-[11px] font-mono text-sky-300/90 mr-1">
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
                      ? 'bg-sky-400/22 text-sky-100 ring-1 ring-sky-400/50'
                      : 'bg-slate-950/55 text-slate-400 ring-1 ring-white/10 hover:text-slate-100'
                  }`}
                >
                  {chip.label}
                </button>
              );
            })}
          </div>
        </motion.div>

        {/* Right: 15-Min Precision Nowcast + Solar Arc */}
        <motion.div
          initial={{ opacity: 0, y: 22 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.75, delay: 0.08, ease: [0.32, 0.72, 0, 1] }}
          className="lg:col-span-5 flex flex-col gap-4"
        >
          {/* 15-Minute / QWeather 5-Minute Precision Nowcast Double-Bezel Card */}
          <div className="bezel-outer flex-1">
            <div className="bezel-inner p-4 sm:p-5 h-full flex flex-col justify-between">
              <div className="flex items-center justify-between gap-2 mb-2">
                <div className="min-w-0">
                  <div className="text-xs font-semibold text-white">
                    {effectiveNowcastMode === 'qw5'
                      ? '未来 2 小时逐 5 分钟精准降水（和风）'
                      : '未来 6 小时逐 15 分钟精细临近预报'}
                  </div>
                  <div className="text-[11px] text-slate-400 truncate">
                    {effectiveNowcastMode === 'qw5' ? (
                      <span className="text-sky-200">{qweatherMinutely?.summary}</span>
                    ) : (
                      <>
                        Open-Meteo Minutely-15 · 预计累计降水{' '}
                        <span className="font-mono text-sky-300 tabular-nums">
                          {next6hPrecip.toFixed(1)} mm
                        </span>
                      </>
                    )}
                  </div>
                </div>
                {qwMinutelyOption ? (
                  <div className="inline-flex shrink-0 rounded-full bg-white/6 p-0.5 ring-1 ring-white/10 font-mono text-[10px]">
                    <button
                      type="button"
                      onClick={() => setNowcastMode('om15')}
                      className={`rounded-full px-2 py-0.5 transition ${
                        effectiveNowcastMode === 'om15'
                          ? 'bg-sky-400/25 text-sky-100'
                          : 'text-slate-400 hover:text-white'
                      }`}
                    >
                      OM 15m
                    </button>
                    <button
                      type="button"
                      onClick={() => setNowcastMode('qw5')}
                      className={`rounded-full px-2 py-0.5 transition ${
                        effectiveNowcastMode === 'qw5'
                          ? 'bg-emerald-400/25 text-emerald-200'
                          : 'text-slate-400 hover:text-white'
                      }`}
                    >
                      和风 5m
                    </button>
                  </div>
                ) : (
                  <span className="rounded-full bg-sky-400/15 px-2.5 py-0.5 font-mono text-[10px] text-sky-300 ring-1 ring-sky-400/30">
                    15-MIN LIVE
                  </span>
                )}
              </div>
              {effectiveNowcastMode === 'qw5' && qwMinutelyOption ? (
                <EChartBox option={qwMinutelyOption} height={155} />
              ) : nowcastOption ? (
                <EChartBox option={nowcastOption} height={155} />
              ) : (
                <div className="flex h-[155px] items-center justify-center text-xs text-slate-500">
                  暂无临近预报数据
                </div>
              )}
            </div>
          </div>

          {/* Solar Trajectory & Daylight Arc Card */}
          <div className="bezel-outer">
            <div className="bezel-inner px-5 py-4">
              <div className="flex items-center justify-between text-xs mb-1">
                <span className="font-medium text-white">太阳运行轨迹与日照时长</span>
                <span className="font-mono text-[11px] text-slate-400 tabular-nums">
                  白昼 {(daylightSec / 3600).toFixed(1)}h · 有效日照 {(sunshineSec / 3600).toFixed(1)}h
                </span>
              </div>
              <div className="flex items-center gap-4">
                <div className="text-left">
                  <div className="text-[10px] text-slate-400">日出</div>
                  <div className="font-mono text-sm font-semibold text-amber-200 tabular-nums">
                    {sunriseIso ? sunriseIso.slice(11, 16) : '--:--'}
                  </div>
                </div>
                <div className="flex-1">
                  <svg viewBox="0 0 240 88" className="w-full h-16 overflow-visible">
                    <defs>
                      <linearGradient id="sunArcGrad" x1="0%" y1="0%" x2="100%" y2="0%">
                        <stop offset="0%" stopColor="#f59e0b" stopOpacity="0.45" />
                        <stop offset="50%" stopColor="#38bdf8" stopOpacity="0.95" />
                        <stop offset="100%" stopColor="#fb923c" stopOpacity="0.45" />
                      </linearGradient>
                    </defs>
                    <line x1="12" y1="76" x2="228" y2="76" stroke="rgba(148,163,184,0.22)" strokeDasharray="3 4" />
                    <path
                      d="M 20 76 Q 120 4 220 76"
                      fill="none"
                      stroke="url(#sunArcGrad)"
                      strokeWidth="2.2"
                    />
                    <circle cx={sunX} cy={sunY} r="10" fill="rgba(251, 191, 36, 0.22)" />
                    <circle cx={sunX} cy={sunY} r="4.5" fill="#fde68a" stroke="#f59e0b" strokeWidth="1.2" />
                  </svg>
                </div>
                <div className="text-right">
                  <div className="text-[10px] text-slate-400">日落</div>
                  <div className="font-mono text-sm font-semibold text-orange-300 tabular-nums">
                    {sunsetIso ? sunsetIso.slice(11, 16) : '--:--'}
                  </div>
                </div>
              </div>
            </div>
          </div>
        </motion.div>
      </div>

      {/* 6 Core Machined Meteorological Telemetry Gauges */}
      <div className="mt-8 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-6 gap-4">
        {/* 1. Wind Vector */}
        <div className="bezel-outer-sm">
          <div className="bezel-inner-sm p-4 h-full flex flex-col justify-between gap-3">
            <div className="flex items-center justify-between text-xs text-slate-400">
              <span className="flex items-center gap-1.5">
                <Wind size={15} className="text-sky-400" /> 风速与阵风
              </span>
              <span className="font-mono text-[10px] text-sky-300">{compass.en}</span>
            </div>
            <div className="flex items-center justify-between">
              <div>
                <div className="font-mono text-xl font-semibold text-white tabular-nums">
                  {formatWind(cur.wind_speed_10m, units.wind)}
                </div>
                <div className="text-[11px] text-slate-400 mt-0.5">
                  阵风 <span className="font-mono text-slate-200">{formatWind(cur.wind_gusts_10m, units.wind)}</span>
                </div>
              </div>
              <div className="relative flex h-11 w-11 items-center justify-center rounded-full bg-white/4 ring-1 ring-white/10">
                <span className="absolute top-0.5 text-[8px] font-mono text-slate-500">N</span>
                <div
                  style={{ transform: `rotate(${windDirNow}deg)` }}
                  className="transition-transform duration-700 ease-[cubic-bezier(0.32,0.72,0,1)]"
                >
                  <svg width="20" height="20" viewBox="0 0 24 24" fill="none">
                    <path d="M12 3L15.5 19L12 15.8L8.5 19L12 3Z" fill="#38bdf8" />
                  </svg>
                </div>
              </div>
            </div>
            <div className="text-[11px] text-slate-400">
              {compass.zh}风 ({Math.round(windDirNow)}°) · {beaufort.label}
            </div>
          </div>
        </div>

        {/* 2. Barometric Pressure */}
        <div className="bezel-outer-sm">
          <div className="bezel-inner-sm p-4 h-full flex flex-col justify-between gap-3">
            <div className="flex items-center justify-between text-xs text-slate-400">
              <span className="flex items-center gap-1.5">
                <Gauge size={15} className="text-sky-400" /> 海平面气压
              </span>
              <span className="font-mono text-[10px] text-slate-300 tabular-nums">
                {pressureDelta > 0.3 ? '↑ 上升' : pressureDelta < -0.3 ? '↓ 下降' : '→ 平稳'}
              </span>
            </div>
            <div>
              <div className="font-mono text-xl font-semibold text-white tabular-nums">
                {formatPressure(cur.pressure_msl, units.pressure)}
              </div>
              <div className="text-[11px] text-slate-400 mt-0.5">
                本站气压 <span className="font-mono text-slate-200">{formatPressure(cur.surface_pressure, units.pressure)}</span>
              </div>
            </div>
            <div className="h-1.5 w-full overflow-hidden rounded-full bg-white/8">
              <div
                className="h-full rounded-full bg-gradient-to-r from-indigo-400 via-sky-400 to-amber-400 transition-all duration-700"
                style={{
                  width: `${Math.max(8, Math.min(96, ((pressureMsl - 975) / 70) * 100))}%`,
                }}
              />
            </div>
          </div>
        </div>

        {/* 3. Humidity, Dew Point & VPD */}
        <div className="bezel-outer-sm">
          <div className="bezel-inner-sm p-4 h-full flex flex-col justify-between gap-3">
            <div className="flex items-center justify-between text-xs text-slate-400">
              <span className="flex items-center gap-1.5">
                <Drop size={15} className="text-sky-400" /> 湿度与露点
              </span>
              <span className="font-mono text-[10px] text-slate-400">
                VPD {vpd !== null && vpd !== undefined ? vpd.toFixed(2) : '--'}
              </span>
            </div>
            <div>
              <div className="font-mono text-xl font-semibold text-white tabular-nums">
                {cur.relative_humidity_2m !== null && cur.relative_humidity_2m !== undefined
                  ? `${Math.round(cur.relative_humidity_2m)}%`
                  : '--'}
              </div>
              <div className="text-[11px] text-slate-400 mt-0.5">
                露点 <span className="font-mono text-slate-200">{formatTemp(dewPoint, units.temp, 1)}</span> · 湿球{' '}
                <span className="font-mono text-slate-200">{formatTemp(wetBulb, units.temp, 1)}</span>
              </div>
            </div>
            <div className="h-1.5 w-full overflow-hidden rounded-full bg-white/8">
              <div
                className="h-full rounded-full bg-sky-400 transition-all duration-700"
                style={{ width: `${Math.min(100, humidityNow)}%` }}
              />
            </div>
          </div>
        </div>

        {/* 4. Visibility & Cloud Layers */}
        <div className="bezel-outer-sm">
          <div className="bezel-inner-sm p-4 h-full flex flex-col justify-between gap-3">
            <div className="flex items-center justify-between text-xs text-slate-400">
              <span className="flex items-center gap-1.5">
                <Eye size={15} className="text-sky-400" /> 能见度与云层
              </span>
              <span className="font-mono text-[10px] text-slate-300 tabular-nums">
                总云 {Math.round(cloudCoverNow)}%
              </span>
            </div>
            <div>
              <div className="font-mono text-xl font-semibold text-white tabular-nums">
                {visibilityM !== null && visibilityM !== undefined
                  ? `${(visibilityM / 1000).toFixed(1)} km`
                  : '--'}
              </div>
              <div className="text-[11px] text-slate-400 mt-0.5 font-mono tabular-nums">
                低 {Math.round(cloudLow)}% · 中 {Math.round(cloudMid)}% · 高 {Math.round(cloudHigh)}%
              </div>
            </div>
            <div className="grid grid-cols-3 gap-1">
              {[cloudLow, cloudMid, cloudHigh].map((v, idx) => (
                <div key={idx} className="h-1.5 rounded-full bg-white/8 overflow-hidden">
                  <div className="h-full bg-slate-300/80" style={{ width: `${Math.min(100, v)}%` }} />
                </div>
              ))}
            </div>
          </div>
        </div>

        {/* 5. UV & Solar Radiation */}
        <div className="bezel-outer-sm">
          <div className="bezel-inner-sm p-4 h-full flex flex-col justify-between gap-3">
            <div className="flex items-center justify-between text-xs text-slate-400">
              <span className="flex items-center gap-1.5">
                <Sun size={15} className="text-amber-300" /> 紫外线与辐射
              </span>
              <span className="text-[11px] font-medium" style={{ color: uvMeta.color }}>
                {uvMeta.label}
              </span>
            </div>
            <div>
              <div className="font-mono text-xl font-semibold text-white tabular-nums">
                UV {uvNow !== null && uvNow !== undefined ? uvNow.toFixed(1) : '--'}
              </div>
              <div className="text-[11px] text-slate-400 mt-0.5 font-mono tabular-nums">
                短波 {shortwaveNow !== null && shortwaveNow !== undefined ? `${Math.round(shortwaveNow)} W/m²` : '--'}
              </div>
            </div>
            <div className="text-[11px] text-slate-400 truncate">
              晴空 UV {uvClear !== null && uvClear !== undefined ? uvClear.toFixed(1) : '--'} · {uvMeta.advice}
            </div>
          </div>
        </div>

        {/* 6. AQI & Atmospheric Physics */}
        <div className="bezel-outer-sm">
          <div className="bezel-inner-sm p-4 h-full flex flex-col justify-between gap-3">
            <div className="flex items-center justify-between text-xs text-slate-400">
              <span className="flex items-center gap-1.5">
                <Lightning size={15} className="text-sky-400" /> 空气与对流
              </span>
              <span
                className="rounded-full px-2 py-0.5 text-[10px] font-medium"
                style={{ color: aqiMeta.color, backgroundColor: aqiMeta.bg }}
              >
                {aqiMeta.label.split(' ')[0]}
              </span>
            </div>
            <div>
              <div className="font-mono text-xl font-semibold text-white tabular-nums">
                AQI {aqiVal !== null ? Math.round(aqiVal) : '--'}
              </div>
              <div className="text-[11px] text-slate-400 mt-0.5 font-mono tabular-nums">
                CAPE {capeNow !== null && capeNow !== undefined ? `${Math.round(capeNow)} J/kg` : '--'}
              </div>
            </div>
            <div className="text-[11px] text-slate-400 truncate font-mono tabular-nums">
              0°C层 {freezingLvl ? `${Math.round(freezingLvl)}m` : '--'} · 边界层{' '}
              {boundaryLvl ? `${Math.round(boundaryLvl)}m` : '--'} ·{' '}
              <span style={{ color: capeMeta.color }}>{capeMeta.label}</span>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
};
