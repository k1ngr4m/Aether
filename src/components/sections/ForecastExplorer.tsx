import React, { useEffect, useMemo, useState } from 'react';
import {
  Thermometer,
  CloudRain,
  Wind,
  Cloud,
  Atom,
  CaretDown,
  Drop,
  Sun,
  CalendarBlank,
  Cpu,
} from '@phosphor-icons/react';
import type { CoreForecastResponse, ForecastModelId, UnitSettings } from '../../types/weather';
import { OPEN_METEO_MODELS, QWEATHER_MODEL, getForecastModelMeta } from '../../services/openMeteo';
import {
  convertTemp,
  convertWind,
  degreesToCompass,
  formatPrecip,
  formatTemp,
  formatWeekdayZh,
  formatWind,
  getWmoMeta,
  windUnitLabel,
} from '../../utils/weatherMeta';
import { EChartBox } from '../common/EChartBox';
import { WeatherIcon } from '../common/WeatherIcon';

interface ForecastExplorerProps {
  forecast: CoreForecastResponse;
  modelId: ForecastModelId;
  units: UnitSettings;
  onChangeModel: (modelId: ForecastModelId) => void;
}

type HourlyDimension = 'thermal' | 'precip' | 'wind' | 'clouds' | 'physics';

const HOURLY_TABS: {
  id: HourlyDimension;
  label: string;
  icon: React.ComponentType<{ size?: number }>;
}[] = [
  { id: 'thermal', label: '气温与垂直温层', icon: Thermometer },
  { id: 'precip', label: '降水与积雪', icon: CloudRain },
  { id: 'wind', label: '10–180m 风切变', icon: Wind },
  { id: 'clouds', label: '云量分层与能见度', icon: Cloud },
  { id: 'physics', label: '气压与对流物理', icon: Atom },
];

export const ForecastExplorer: React.FC<ForecastExplorerProps> = ({
  forecast,
  modelId,
  units,
  onChangeModel,
}) => {
  const [dimension, setDimension] = useState<HourlyDimension>('thermal');
  const [horizonHours, setHorizonHours] = useState<48 | 72 | 168>(48);
  const [expandedDay, setExpandedDay] = useState<number | null>(0);
  const activeModel = getForecastModelMeta(modelId);

  const startIdx = useMemo(() => {
    const prefix = forecast.current.time.slice(0, 13);
    const idx = forecast.hourly.time.findIndex((t) => t.startsWith(prefix));
    return idx >= 0 ? idx : 0;
  }, [forecast.current.time, forecast.hourly.time]);

  const hourlyChartOption = useMemo(() => {
    const h = forecast.hourly;
    const end = Math.min(h.time.length, startIdx + horizonHours);
    const labels = h.time.slice(startIdx, end).map((t) => {
      const dd = t.slice(5, 10);
      const hh = t.slice(11, 16);
      return hh === '00:00' ? `${dd}\n00:00` : hh;
    });

    const commonTooltip = {
      trigger: 'axis',
      backgroundColor: 'rgba(6, 12, 24, 0.94)',
      borderColor: 'rgba(56, 189, 248, 0.35)',
      textStyle: { color: '#e2e8f0', fontSize: 11, fontFamily: 'JetBrains Mono Variable, monospace' },
    };
    const commonXAxis = {
      type: 'category',
      data: labels,
      axisLine: { lineStyle: { color: 'rgba(148,163,184,0.2)' } },
      axisLabel: { color: '#94a3b8', fontSize: 10, interval: horizonHours === 168 ? 11 : 5 },
    };
    const commonLegend = {
      top: 0,
      textStyle: { color: '#cbd5e1', fontSize: 11 },
      itemWidth: 14,
      itemHeight: 8,
    };

    if (dimension === 'thermal') {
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
            name: '2m 气温',
            type: 'line',
            smooth: 0.4,
            showSymbol: false,
            data: h.temperature_2m.slice(startIdx, end).map((v) => convertTemp(v, units.temp)),
            lineStyle: { color: '#38bdf8', width: 2.5 },
            areaStyle: {
              color: {
                type: 'linear',
                x: 0,
                y: 0,
                x2: 0,
                y2: 1,
                colorStops: [
                  { offset: 0, color: 'rgba(56, 189, 248, 0.25)' },
                  { offset: 1, color: 'rgba(56, 189, 248, 0)' },
                ],
              },
            },
          },
          {
            name: '体感温度',
            type: 'line',
            smooth: 0.4,
            showSymbol: false,
            data: h.apparent_temperature.slice(startIdx, end).map((v) => convertTemp(v, units.temp)),
            lineStyle: { color: '#f59e0b', width: 1.8, type: 'dashed' },
          },
          {
            name: '露点温度',
            type: 'line',
            smooth: 0.4,
            showSymbol: false,
            data: h.dew_point_2m.slice(startIdx, end).map((v) => convertTemp(v, units.temp)),
            lineStyle: { color: '#34d399', width: 1.6 },
          },
          {
            name: '湿球温度',
            type: 'line',
            smooth: 0.4,
            showSymbol: false,
            data: h.wet_bulb_temperature_2m.slice(startIdx, end).map((v) => convertTemp(v, units.temp)),
            lineStyle: { color: '#a78bfa', width: 1.4, type: 'dotted' },
          },
          {
            name: '180m 高空温度',
            type: 'line',
            smooth: 0.4,
            showSymbol: false,
            data: h.temperature_180m.slice(startIdx, end).map((v) => convertTemp(v, units.temp)),
            lineStyle: { color: '#f472b6', width: 1.3 },
          },
        ],
      };
    }

    if (dimension === 'precip') {
      return {
        tooltip: commonTooltip,
        legend: commonLegend,
        grid: { left: 42, right: 44, top: 38, bottom: 32 },
        xAxis: commonXAxis,
        yAxis: [
          {
            type: 'value',
            min: 0,
            max: (v: { max: number }) => Math.max(2, Math.ceil(v.max * 1.25)),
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
            name: '降雨量 (mm)',
            type: 'bar',
            stack: 'p',
            data: h.rain.slice(startIdx, end).map((v) => v ?? 0),
            itemStyle: { color: '#38bdf8', borderRadius: [3, 3, 0, 0] },
          },
          {
            name: '阵雨 (mm)',
            type: 'bar',
            stack: 'p',
            data: h.showers.slice(startIdx, end).map((v) => v ?? 0),
            itemStyle: { color: '#2563eb' },
          },
          {
            name: '降雪量 (cm)',
            type: 'bar',
            data: h.snowfall.slice(startIdx, end).map((v) => v ?? 0),
            itemStyle: { color: '#e0f2fe', borderRadius: [3, 3, 0, 0] },
          },
          {
            name: '降水概率 (%)',
            type: 'line',
            yAxisIndex: 1,
            smooth: 0.35,
            showSymbol: false,
            data: h.precipitation_probability.slice(startIdx, end).map((v) => v ?? 0),
            lineStyle: { color: '#facc15', width: 2 },
          },
        ],
      };
    }

    if (dimension === 'wind') {
      const wLbl = windUnitLabel(units.wind);
      return {
        tooltip: commonTooltip,
        legend: commonLegend,
        grid: { left: 46, right: 24, top: 38, bottom: 32 },
        xAxis: commonXAxis,
        yAxis: {
          type: 'value',
          min: 0,
          splitLine: { lineStyle: { color: 'rgba(148,163,184,0.08)' } },
          axisLabel: { color: '#94a3b8', fontSize: 10, formatter: `{value} ${wLbl}` },
        },
        series: [
          {
            name: '10m 风速',
            type: 'line',
            smooth: 0.4,
            showSymbol: false,
            data: h.wind_speed_10m.slice(startIdx, end).map((v) => convertWind(v, units.wind)),
            lineStyle: { color: '#38bdf8', width: 2.2 },
          },
          {
            name: '10m 阵风',
            type: 'line',
            smooth: 0.3,
            showSymbol: false,
            data: h.wind_gusts_10m.slice(startIdx, end).map((v) => convertWind(v, units.wind)),
            lineStyle: { color: '#f97316', width: 1.6, type: 'dashed' },
          },
          {
            name: '80m 风速',
            type: 'line',
            smooth: 0.4,
            showSymbol: false,
            data: h.wind_speed_80m.slice(startIdx, end).map((v) => convertWind(v, units.wind)),
            lineStyle: { color: '#34d399', width: 1.6 },
          },
          {
            name: '120m 风速',
            type: 'line',
            smooth: 0.4,
            showSymbol: false,
            data: h.wind_speed_120m.slice(startIdx, end).map((v) => convertWind(v, units.wind)),
            lineStyle: { color: '#a78bfa', width: 1.5 },
          },
          {
            name: '180m 高空风',
            type: 'line',
            smooth: 0.4,
            showSymbol: false,
            data: h.wind_speed_180m.slice(startIdx, end).map((v) => convertWind(v, units.wind)),
            lineStyle: { color: '#f472b6', width: 1.8 },
          },
        ],
      };
    }

    if (dimension === 'clouds') {
      return {
        tooltip: commonTooltip,
        legend: commonLegend,
        grid: { left: 42, right: 48, top: 38, bottom: 32 },
        xAxis: commonXAxis,
        yAxis: [
          {
            type: 'value',
            min: 0,
            max: 100,
            splitLine: { lineStyle: { color: 'rgba(148,163,184,0.08)' } },
            axisLabel: { color: '#94a3b8', fontSize: 10, formatter: '{value}%' },
          },
          {
            type: 'value',
            min: 0,
            splitLine: { show: false },
            axisLabel: { color: '#34d399', fontSize: 10, formatter: '{value}km' },
          },
        ],
        series: [
          {
            name: '低云 (0–3km)',
            type: 'line',
            smooth: 0.35,
            showSymbol: false,
            data: h.cloud_cover_low.slice(startIdx, end),
            lineStyle: { color: '#38bdf8', width: 1.5 },
            areaStyle: { color: 'rgba(56, 189, 248, 0.16)' },
          },
          {
            name: '中云 (3–8km)',
            type: 'line',
            smooth: 0.35,
            showSymbol: false,
            data: h.cloud_cover_mid.slice(startIdx, end),
            lineStyle: { color: '#818cf8', width: 1.5 },
            areaStyle: { color: 'rgba(129, 140, 248, 0.12)' },
          },
          {
            name: '高云 (>8km)',
            type: 'line',
            smooth: 0.35,
            showSymbol: false,
            data: h.cloud_cover_high.slice(startIdx, end),
            lineStyle: { color: '#cbd5e1', width: 1.4, type: 'dashed' },
          },
          {
            name: '水平能见度 (km)',
            type: 'line',
            yAxisIndex: 1,
            smooth: 0.35,
            showSymbol: false,
            data: h.visibility.slice(startIdx, end).map((v) => (v !== null ? Number((v / 1000).toFixed(1)) : null)),
            lineStyle: { color: '#34d399', width: 2.2 },
          },
        ],
      };
    }

    // Physics: Pressure + CAPE + Boundary Layer + Freezing Level
    return {
      tooltip: commonTooltip,
      legend: commonLegend,
      grid: { left: 52, right: 52, top: 38, bottom: 32 },
      xAxis: commonXAxis,
      yAxis: [
        {
          type: 'value',
          scale: true,
          splitLine: { lineStyle: { color: 'rgba(148,163,184,0.08)' } },
          axisLabel: { color: '#94a3b8', fontSize: 10, formatter: '{value} hPa' },
        },
        {
          type: 'value',
          min: 0,
          splitLine: { show: false },
          axisLabel: { color: '#f59e0b', fontSize: 10, formatter: '{value} m' },
        },
      ],
      series: [
        {
          name: '海平面气压 (hPa)',
          type: 'line',
          smooth: 0.4,
          showSymbol: false,
          data: h.pressure_msl.slice(startIdx, end),
          lineStyle: { color: '#38bdf8', width: 2.4 },
        },
        {
          name: '边界层高度 (m)',
          type: 'line',
          yAxisIndex: 1,
          smooth: 0.4,
          showSymbol: false,
          data: h.boundary_layer_height.slice(startIdx, end),
          lineStyle: { color: '#f59e0b', width: 1.8 },
          areaStyle: { color: 'rgba(245, 158, 11, 0.12)' },
        },
        {
          name: '0°C 冻结层高度 (m)',
          type: 'line',
          yAxisIndex: 1,
          smooth: 0.4,
          showSymbol: false,
          data: h.freezing_level_height.slice(startIdx, end),
          lineStyle: { color: '#a78bfa', width: 1.6, type: 'dashed' },
        },
        {
          name: 'CAPE 对流能量 (J/kg)',
          type: 'bar',
          yAxisIndex: 1,
          data: h.cape.slice(startIdx, end),
          itemStyle: { color: 'rgba(244, 63, 94, 0.45)', borderRadius: [3, 3, 0, 0] },
        },
      ],
    };
  }, [forecast.hourly, startIdx, horizonHours, dimension, units]);

  // Filter out trailing days where the selected single model has no forecast values
  const validDailyIndices = useMemo(() => {
    const d = forecast.daily;
    const indices: number[] = [];
    for (let idx = 0; idx < d.time.length; idx++) {
      const hasTemp =
        d.temperature_2m_max[idx] !== null || d.temperature_2m_min[idx] !== null;
      const hasCode = d.weather_code[idx] !== null;
      if (hasTemp || hasCode) {
        indices.push(idx);
      }
    }
    return indices.length > 0 ? indices : d.time.map((_, i) => i);
  }, [forecast.daily]);

  useEffect(() => {
    if (expandedDay !== null && !validDailyIndices.includes(expandedDay)) {
      setExpandedDay(validDailyIndices[0] ?? null);
    }
  }, [expandedDay, validDailyIndices]);

  // Global min/max across valid days for proportional temperature spectrum bar
  const dailyBounds = useMemo(() => {
    const mins = validDailyIndices
      .map((idx) => forecast.daily.temperature_2m_min[idx])
      .filter((v): v is number => v !== null && v !== undefined);
    const maxs = validDailyIndices
      .map((idx) => forecast.daily.temperature_2m_max[idx])
      .filter((v): v is number => v !== null && v !== undefined);
    const min = mins.length > 0 ? Math.min(...mins) : 0;
    const max = maxs.length > 0 ? Math.max(...maxs) : 10;
    return { min, max, span: Math.max(1, max - min) };
  }, [forecast.daily, validDailyIndices]);

  return (
    <section id="forecast-deck" className="scroll-mt-24 space-y-8">
      {/* Part 1: Multi-Dimensional Hourly Explorer */}
      <div>
        <div className="mb-5 flex flex-wrap items-end justify-between gap-4">
          <div>
            <h2 className="text-2xl md:text-3xl font-semibold tracking-tight text-white">
              高分辨率逐小时多维演进
            </h2>
            <p className="mt-1.5 text-sm text-slate-400">
              覆盖近地面与 180m 边界层温风剖面、分层云量、湿球温度与强对流 CAPE 能量演进。
            </p>
          </div>

          <div className="inline-flex rounded-full bg-slate-900/90 p-1 ring-1 ring-white/10 text-xs">
            {([
              [48, '48 小时'],
              [72, '72 小时'],
              [168, '7 天全览'],
            ] as const).map(([hrs, label]) => (
              <button
                key={hrs}
                type="button"
                onClick={() => setHorizonHours(hrs)}
                className={`rounded-full px-3.5 py-1.5 font-medium transition ${
                  horizonHours === hrs
                    ? 'bg-sky-400/20 text-sky-200 ring-1 ring-sky-400/40'
                    : 'text-slate-400 hover:text-white'
                }`}
              >
                {label}
              </button>
            ))}
          </div>
        </div>

        <div className="bezel-outer">
          <div className="bezel-inner p-4 sm:p-6">
            {/* Dimension Tabs */}
            <div className="mb-5 flex flex-wrap items-center gap-2">
              {HOURLY_TABS.map((tab) => {
                const Icon = tab.icon;
                const active = dimension === tab.id;
                return (
                  <button
                    key={tab.id}
                    type="button"
                    onClick={() => setDimension(tab.id)}
                    className={`flex items-center gap-1.5 rounded-full px-3.5 py-2 text-xs font-medium transition-all duration-300 ease-[cubic-bezier(0.32,0.72,0,1)] ${
                      active
                        ? 'bg-sky-400/20 text-sky-100 ring-1 ring-sky-400/45'
                        : 'bg-white/4 text-slate-400 ring-1 ring-white/8 hover:text-white'
                    }`}
                  >
                    <Icon size={15} />
                    {tab.label}
                  </button>
                );
              })}
            </div>

            <EChartBox option={hourlyChartOption} height={320} />

            {/* Compact Next-24h Horizontal Weather Strip */}
            <div className="mt-5 border-t border-white/8 pt-4 overflow-x-auto">
              <div className="flex gap-2.5 min-w-max pb-1">
                {forecast.hourly.time.slice(startIdx, startIdx + 24).map((t, i) => {
                  const idx = startIdx + i;
                  const code = forecast.hourly.weather_code[idx];
                  const isDay = forecast.hourly.is_day[idx];
                  const temp = forecast.hourly.temperature_2m[idx];
                  const pop = forecast.hourly.precipitation_probability[idx] ?? 0;
                  const wspd = forecast.hourly.wind_speed_10m[idx];
                  const wdir = forecast.hourly.wind_direction_10m[idx] ?? 0;
                  return (
                    <div
                      key={t}
                      className={`flex w-[76px] flex-col items-center gap-1.5 rounded-2xl px-2 py-2.5 ring-1 transition ${
                        i === 0
                          ? 'bg-sky-400/14 ring-sky-400/40'
                          : 'bg-white/[0.025] ring-white/6 hover:bg-white/[0.06]'
                      }`}
                    >
                      <span className="font-mono text-[10px] text-slate-400 tabular-nums">
                        {i === 0 ? '现在' : t.slice(11, 16)}
                      </span>
                      <WeatherIcon code={code} isDay={isDay} size={22} />
                      <span className="font-mono text-sm font-semibold text-white tabular-nums">
                        {formatTemp(temp, units.temp, 0)}
                      </span>
                      <span className="font-mono text-[10px] text-sky-300/90 tabular-nums">
                        {pop > 0 ? `${Math.round(pop)}%` : '—'}
                      </span>
                      <div className="flex items-center gap-1 font-mono text-[9px] text-slate-400 tabular-nums">
                        <span
                          style={{ transform: `rotate(${wdir}deg)` }}
                          className="inline-block text-sky-400"
                        >
                          ↑
                        </span>
                        {convertWind(wspd, units.wind)?.toFixed(0) ?? '--'}
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* Part 2: Extended Meteorological Forecast Matrix */}
      <div>
        <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-2.5">
            <CalendarBlank size={22} weight="duotone" className="text-sky-400" />
            <h3 className="text-xl font-semibold text-white">
              {validDailyIndices.length} 日延伸气象趋势矩阵
            </h3>
            <span className="inline-flex items-center gap-1.5 rounded-full bg-white/6 px-2.5 py-0.5 font-mono text-[11px] text-sky-200 ring-1 ring-white/10">
              <span
                className="h-1.5 w-1.5 rounded-full"
                style={{ backgroundColor: activeModel.color }}
              />
              {activeModel.name}
            </span>
          </div>
          <span className="font-mono text-xs text-slate-400">
            {validDailyIndices.length < 16
              ? `该模型覆盖 ${validDailyIndices.length} 天 · 切换自动择优或 NOAA GFS 可看满 16 天`
              : '点击任意日期展开全量日维度明细'}
          </span>
        </div>

        {/* Inline Quick Provider + Open-Meteo Model Switcher Strip */}
        <div className="mb-4 flex items-center gap-1.5 overflow-x-auto pb-1">
          <span className="inline-flex shrink-0 items-center gap-1 pr-1 font-mono text-[11px] text-slate-400">
            <Cpu size={13} className="text-sky-400" />
            数据源
          </span>
          <button
            type="button"
            onClick={() => onChangeModel('qweather')}
            title={`${QWEATHER_MODEL.name} · ${QWEATHER_MODEL.agency} (${QWEATHER_MODEL.resolution}, ${QWEATHER_MODEL.horizonDays}天)`}
            className="inline-flex shrink-0 items-center gap-1.5 rounded-full bg-white/[0.04] px-3 py-1.5 text-xs font-medium text-slate-400 ring-1 ring-white/8 transition-all duration-300 ease-[cubic-bezier(0.32,0.72,0,1)] hover:bg-emerald-400/12 hover:text-emerald-200 hover:ring-emerald-400/30"
          >
            <span
              className="h-1.5 w-1.5 rounded-full shrink-0"
              style={{ backgroundColor: QWEATHER_MODEL.color }}
            />
            <span>和风气象</span>
          </button>
          <span className="inline-flex shrink-0 items-center gap-1.5 rounded-full bg-sky-400/20 px-3 py-1.5 text-xs font-medium text-sky-100 ring-1 ring-sky-400/45">
            <span className="h-1.5 w-1.5 rounded-full shrink-0 bg-sky-400" />
            <span>Open-Meteo</span>
          </span>
          <span className="mx-1 h-4 w-px shrink-0 bg-white/12" aria-hidden="true" />
          {OPEN_METEO_MODELS.map((m) => {
            const active = m.id === modelId;
            return (
              <button
                key={m.id}
                type="button"
                onClick={() => onChangeModel(m.id)}
                title={`${m.name} · ${m.agency} (${m.resolution}, ${m.horizonDays}天)`}
                className={`inline-flex shrink-0 items-center gap-1.5 rounded-full px-3 py-1.5 text-xs font-medium transition-all duration-300 ease-[cubic-bezier(0.32,0.72,0,1)] ${
                  active
                    ? 'bg-sky-400/20 text-sky-100 ring-1 ring-sky-400/45'
                    : 'bg-white/[0.04] text-slate-400 ring-1 ring-white/8 hover:bg-white/[0.08] hover:text-white'
                }`}
              >
                <span
                  className="h-1.5 w-1.5 rounded-full shrink-0"
                  style={{ backgroundColor: m.color }}
                />
                <span>{m.shortName}</span>
                <span className="font-mono text-[10px] opacity-70">{m.horizonDays}d</span>
              </button>
            );
          })}
        </div>

        <div className="bezel-outer">
          <div className="bezel-inner divide-y divide-white/[0.06]">
            {validDailyIndices.map((idx) => {
              const d = forecast.daily;
              const dateStr = d.time[idx];
              const code = d.weather_code[idx];
              const wmo = getWmoMeta(code, 1);
              const tMin = d.temperature_2m_min[idx];
              const tMax = d.temperature_2m_max[idx];
              const popMax = d.precipitation_probability_max[idx] ?? 0;
              const pSum = d.precipitation_sum[idx] ?? 0;
              const wMax = d.wind_speed_10m_max[idx];
              const gMax = d.wind_gusts_10m_max[idx];
              const wDom = d.wind_direction_10m_dominant[idx];
              const uvMax = d.uv_index_max[idx];
              const isExpanded = expandedDay === idx;

              const leftPct =
                tMin !== null ? ((tMin - dailyBounds.min) / dailyBounds.span) * 100 : 0;
              const widthPct =
                tMin !== null && tMax !== null
                  ? Math.max(6, ((tMax - tMin) / dailyBounds.span) * 100)
                  : 20;

              return (
                <div key={dateStr} className="transition hover:bg-white/[0.02]">
                  <button
                    type="button"
                    onClick={() => setExpandedDay(isExpanded ? null : idx)}
                    className="grid w-full grid-cols-12 items-center gap-2 px-4 sm:px-6 py-3.5 text-left"
                  >
                    {/* Date + Weekday */}
                    <div className="col-span-3 sm:col-span-2">
                      <div className="text-sm font-medium text-white">
                        {formatWeekdayZh(dateStr, idx)}
                      </div>
                      <div className="font-mono text-[11px] text-slate-400 tabular-nums">
                        {dateStr.slice(5)}
                      </div>
                    </div>

                    {/* Weather Icon + Label */}
                    <div className="col-span-3 sm:col-span-2 flex items-center gap-2">
                      <WeatherIcon code={code} isDay={1} size={22} />
                      <span className="hidden md:inline truncate text-xs text-slate-200">
                        {wmo.zh}
                      </span>
                    </div>

                    {/* Precip Prob + Sum */}
                    <div className="col-span-2 sm:col-span-2 flex items-center gap-1.5 font-mono text-xs tabular-nums">
                      <Drop
                        size={13}
                        weight={popMax >= 30 ? 'fill' : 'regular'}
                        className={popMax >= 30 ? 'text-sky-400' : 'text-slate-600'}
                      />
                      <span className={popMax >= 30 ? 'text-sky-300' : 'text-slate-500'}>
                        {Math.round(popMax)}%
                      </span>
                      {pSum > 0.1 && (
                        <span className="hidden lg:inline text-[10px] text-slate-400">
                          ({formatPrecip(pSum, units.precip)})
                        </span>
                      )}
                    </div>

                    {/* Temperature Spectrum Range Bar */}
                    <div className="col-span-4 sm:col-span-4 flex items-center gap-2.5">
                      <span className="w-9 text-right font-mono text-xs text-slate-400 tabular-nums">
                        {formatTemp(tMin, units.temp, 0)}
                      </span>
                      <div className="relative h-2 flex-1 rounded-full bg-white/8 overflow-hidden">
                        <div
                          className="absolute top-0 bottom-0 rounded-full bg-gradient-to-r from-sky-400 via-teal-300 to-amber-400"
                          style={{ left: `${leftPct}%`, width: `${widthPct}%` }}
                        />
                      </div>
                      <span className="w-9 font-mono text-xs font-semibold text-white tabular-nums">
                        {formatTemp(tMax, units.temp, 0)}
                      </span>
                    </div>

                    {/* Wind + Expand Chevron */}
                    <div className="hidden sm:flex sm:col-span-2 items-center justify-end gap-3 font-mono text-xs text-slate-400 tabular-nums">
                      <span className="hidden lg:inline">
                        {formatWind(wMax, units.wind)}
                      </span>
                      <CaretDown
                        size={14}
                        className={`transition-transform duration-300 ${
                          isExpanded ? 'rotate-180 text-sky-400' : ''
                        }`}
                      />
                    </div>
                  </button>

                  {isExpanded && (
                    <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-6 gap-3 bg-slate-950/45 px-5 py-4 text-xs border-t border-white/[0.05]">
                      <div>
                        <div className="text-slate-400">体感温区</div>
                        <div className="mt-1 font-mono text-slate-100 tabular-nums">
                          {formatTemp(d.apparent_temperature_min[idx], units.temp, 1)} ~{' '}
                          {formatTemp(d.apparent_temperature_max[idx], units.temp, 1)}
                        </div>
                      </div>
                      <div>
                        <div className="text-slate-400">日出 / 日落</div>
                        <div className="mt-1 font-mono text-amber-200 tabular-nums">
                          {d.sunrise[idx]?.slice(11, 16) ?? '--'} /{' '}
                          {d.sunset[idx]?.slice(11, 16) ?? '--'}
                        </div>
                      </div>
                      <div>
                        <div className="text-slate-400">白昼 / 有效日照</div>
                        <div className="mt-1 font-mono text-slate-100 tabular-nums">
                          {((d.daylight_duration[idx] ?? 0) / 3600).toFixed(1)}h /{' '}
                          {((d.sunshine_duration[idx] ?? 0) / 3600).toFixed(1)}h
                        </div>
                      </div>
                      <div>
                        <div className="text-slate-400">降水细分 (雨/阵雨/雪)</div>
                        <div className="mt-1 font-mono text-sky-200 tabular-nums">
                          {(d.rain_sum[idx] ?? 0).toFixed(1)} / {(d.showers_sum[idx] ?? 0).toFixed(1)}mm ·{' '}
                          {(d.snowfall_sum[idx] ?? 0).toFixed(1)}cm ({d.precipitation_hours[idx] ?? 0}h)
                        </div>
                      </div>
                      <div>
                        <div className="text-slate-400">主导风向 / 最大阵风</div>
                        <div className="mt-1 font-mono text-slate-100 tabular-nums">
                          {degreesToCompass(wDom).zh}风 · {formatWind(gMax, units.wind)}
                        </div>
                      </div>
                      <div>
                        <div className="text-slate-400 flex items-center gap-1">
                          <Sun size={12} className="text-amber-300" /> UV 峰值 / 辐射 / ET₀
                        </div>
                        <div className="mt-1 font-mono text-slate-100 tabular-nums">
                          UV {uvMax?.toFixed(1) ?? '--'} · {(d.shortwave_radiation_sum[idx] ?? 0).toFixed(1)} MJ ·{' '}
                          {(d.et0_fao_evapotranspiration[idx] ?? 0).toFixed(1)} mm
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
  );
};
