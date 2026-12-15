import React, { useMemo, useState } from 'react';
import {
  Leaf,
  SunHorizon,
  Plant,
  Waves,
  Drop,
  ClockCounterClockwise,
  Compass,
  ArrowUpRight,
} from '@phosphor-icons/react';
import type { FullWeatherBundle, LocationPoint, UnitSettings } from '../../types/weather';
import {
  convertTemp,
  degreesToCompass,
  formatTemp,
  getAqiMeta,
} from '../../utils/weatherMeta';
import { EChartBox } from '../common/EChartBox';

import type { WeatherModuleKey } from '../../services/openMeteo';

interface EnvironmentHydroDeckProps {
  bundle: FullWeatherBundle;
  units: UnitSettings;
  pendingModules?: WeatherModuleKey[];
  onSelectLocation: (loc: LocationPoint) => void;
}

type EnvTabId = 'aqi' | 'solar' | 'soil' | 'marine' | 'flood' | 'history';

const ENV_TABS: {
  id: EnvTabId;
  label: string;
  icon: React.ComponentType<{ size?: number; weight?: 'regular' | 'duotone' }>;
}[] = [
  { id: 'aqi', label: '空气质量与花粉', icon: Leaf },
  { id: 'solar', label: '太阳辐射与光伏', icon: SunHorizon },
  { id: 'soil', label: '土壤热湿剖面', icon: Plant },
  { id: 'marine', label: '海洋波浪洋流', icon: Waves },
  { id: 'flood', label: '水文河流径流', icon: Drop },
  { id: 'history', label: '去年同期对比', icon: ClockCounterClockwise },
];

const COASTAL_PRESETS: LocationPoint[] = [
  { name: '三亚 · 亚龙湾海域', sublabel: '中国 · 南海沿岸', country: '中国', latitude: 18.185, longitude: 109.642 },
  { name: '上海 · 长江口外海', sublabel: '中国 · 东海海域', country: '中国', latitude: 31.23, longitude: 122.35 },
  { name: '东京湾海域', sublabel: '日本 · 太平洋沿岸', country: '日本', latitude: 35.35, longitude: 139.85 },
];

export const EnvironmentHydroDeck: React.FC<EnvironmentHydroDeckProps> = ({
  bundle,
  units,
  pendingModules = [],
  onSelectLocation,
}) => {
  const [activeTab, setActiveTab] = useState<EnvTabId>('aqi');
  const { forecast, airQuality, marine, flood, historical } = bundle;
  const isPending = (key: WeatherModuleKey) => pendingModules.includes(key);

  const currentHourIdx = useMemo(() => {
    const prefix = forecast.current.time.slice(0, 13);
    const idx = forecast.hourly.time.findIndex((t) => t.startsWith(prefix));
    return idx >= 0 ? idx : 0;
  }, [forecast.current.time, forecast.hourly.time]);

  // 1. Air Quality Chart
  const aqiChartOption = useMemo(() => {
    if (!airQuality?.hourly?.time?.length) return null;
    const slice = 72;
    const labels = airQuality.hourly.time.slice(0, slice).map((t) =>
      t.slice(11, 16) === '00:00' ? `${t.slice(5, 10)}\n00:00` : t.slice(11, 16)
    );
    return {
      tooltip: {
        trigger: 'axis',
        backgroundColor: 'rgba(6, 12, 24, 0.94)',
        borderColor: 'rgba(56, 189, 248, 0.35)',
        textStyle: { color: '#e2e8f0', fontSize: 11, fontFamily: 'JetBrains Mono Variable, monospace' },
      },
      legend: { top: 0, type: 'scroll', textStyle: { color: '#cbd5e1', fontSize: 11 } },
      grid: { left: 44, right: 48, top: 44, bottom: 30 },
      xAxis: {
        type: 'category',
        data: labels,
        axisLine: { lineStyle: { color: 'rgba(148,163,184,0.2)' } },
        axisLabel: { color: '#94a3b8', fontSize: 10, interval: 8 },
      },
      yAxis: [
        {
          type: 'value',
          name: 'AQI',
          splitLine: { lineStyle: { color: 'rgba(148,163,184,0.08)' } },
          axisLabel: { color: '#94a3b8', fontSize: 10 },
        },
        {
          type: 'value',
          name: 'μg/m³',
          splitLine: { show: false },
          axisLabel: { color: '#38bdf8', fontSize: 10 },
        },
      ],
      series: [
        {
          name: 'US AQI',
          type: 'line',
          smooth: 0.4,
          showSymbol: false,
          data: airQuality.hourly.us_aqi.slice(0, slice),
          lineStyle: { color: '#f59e0b', width: 2.3 },
          areaStyle: { color: 'rgba(245, 158, 11, 0.14)' },
        },
        {
          name: 'PM2.5',
          type: 'line',
          yAxisIndex: 1,
          smooth: 0.4,
          showSymbol: false,
          data: airQuality.hourly.pm2_5.slice(0, slice),
          lineStyle: { color: '#38bdf8', width: 1.8 },
        },
        {
          name: 'PM10',
          type: 'line',
          yAxisIndex: 1,
          smooth: 0.4,
          showSymbol: false,
          data: airQuality.hourly.pm10.slice(0, slice),
          lineStyle: { color: '#a78bfa', width: 1.5, type: 'dashed' },
        },
        {
          name: '臭氧 O₃',
          type: 'line',
          yAxisIndex: 1,
          smooth: 0.4,
          showSymbol: false,
          data: airQuality.hourly.ozone.slice(0, slice),
          lineStyle: { color: '#34d399', width: 1.5 },
        },
      ],
    };
  }, [airQuality]);

  // 2. Solar Radiation Chart
  const solarChartOption = useMemo(() => {
    const h = forecast.hourly;
    const end = Math.min(h.time.length, currentHourIdx + 48);
    const labels = h.time.slice(currentHourIdx, end).map((t) => t.slice(11, 16));
    return {
      tooltip: {
        trigger: 'axis',
        backgroundColor: 'rgba(6, 12, 24, 0.94)',
        borderColor: 'rgba(250, 204, 21, 0.35)',
        textStyle: { color: '#e2e8f0', fontSize: 11, fontFamily: 'JetBrains Mono Variable, monospace' },
      },
      legend: { top: 0, type: 'scroll', textStyle: { color: '#cbd5e1', fontSize: 11 } },
      grid: { left: 48, right: 44, top: 44, bottom: 28 },
      xAxis: {
        type: 'category',
        data: labels,
        axisLine: { lineStyle: { color: 'rgba(148,163,184,0.2)' } },
        axisLabel: { color: '#94a3b8', fontSize: 10, interval: 5 },
      },
      yAxis: [
        {
          type: 'value',
          name: 'W/m²',
          min: 0,
          splitLine: { lineStyle: { color: 'rgba(148,163,184,0.08)' } },
          axisLabel: { color: '#94a3b8', fontSize: 10 },
        },
        {
          type: 'value',
          name: 'UV',
          min: 0,
          max: 12,
          splitLine: { show: false },
          axisLabel: { color: '#f472b6', fontSize: 10 },
        },
      ],
      series: [
        {
          name: '短波总辐射',
          type: 'line',
          smooth: 0.4,
          showSymbol: false,
          data: h.shortwave_radiation.slice(currentHourIdx, end),
          lineStyle: { color: '#facc15', width: 2.3 },
          areaStyle: { color: 'rgba(250, 204, 21, 0.18)' },
        },
        {
          name: '直接辐射',
          type: 'line',
          smooth: 0.4,
          showSymbol: false,
          data: h.direct_radiation.slice(currentHourIdx, end),
          lineStyle: { color: '#fb923c', width: 1.7 },
        },
        {
          name: '散射辐射',
          type: 'line',
          smooth: 0.4,
          showSymbol: false,
          data: h.diffuse_radiation.slice(currentHourIdx, end),
          lineStyle: { color: '#38bdf8', width: 1.6 },
        },
        {
          name: '法向直射 DNI',
          type: 'line',
          smooth: 0.4,
          showSymbol: false,
          data: h.direct_normal_irradiance.slice(currentHourIdx, end),
          lineStyle: { color: '#a78bfa', width: 1.4, type: 'dashed' },
        },
        {
          name: '实时 UV 指数',
          type: 'line',
          yAxisIndex: 1,
          smooth: 0.4,
          showSymbol: false,
          data: h.uv_index.slice(currentHourIdx, end),
          lineStyle: { color: '#f472b6', width: 2 },
        },
      ],
    };
  }, [forecast.hourly, currentHourIdx]);

  // 3. Soil Profile Chart
  const soilChartOption = useMemo(() => {
    const h = forecast.hourly;
    const end = Math.min(h.time.length, currentHourIdx + 72);
    const labels = h.time.slice(currentHourIdx, end).map((t) =>
      t.slice(11, 16) === '00:00' ? `${t.slice(5, 10)}\n00:00` : t.slice(11, 16)
    );
    return {
      tooltip: {
        trigger: 'axis',
        backgroundColor: 'rgba(6, 12, 24, 0.94)',
        borderColor: 'rgba(52, 211, 153, 0.35)',
        textStyle: { color: '#e2e8f0', fontSize: 11, fontFamily: 'JetBrains Mono Variable, monospace' },
      },
      legend: { top: 0, type: 'scroll', textStyle: { color: '#cbd5e1', fontSize: 11 } },
      grid: { left: 46, right: 52, top: 44, bottom: 30 },
      xAxis: {
        type: 'category',
        data: labels,
        axisLine: { lineStyle: { color: 'rgba(148,163,184,0.2)' } },
        axisLabel: { color: '#94a3b8', fontSize: 10, interval: 8 },
      },
      yAxis: [
        {
          type: 'value',
          name: `°${units.temp}`,
          scale: true,
          splitLine: { lineStyle: { color: 'rgba(148,163,184,0.08)' } },
          axisLabel: { color: '#94a3b8', fontSize: 10 },
        },
        {
          type: 'value',
          name: 'm³/m³',
          min: 0,
          max: 0.6,
          splitLine: { show: false },
          axisLabel: { color: '#34d399', fontSize: 10 },
        },
      ],
      series: [
        {
          name: '表层地温 0cm',
          type: 'line',
          smooth: 0.4,
          showSymbol: false,
          data: h.soil_temperature_0cm.slice(currentHourIdx, end).map((v) => convertTemp(v, units.temp)),
          lineStyle: { color: '#fb923c', width: 2.2 },
        },
        {
          name: '浅层地温 6cm',
          type: 'line',
          smooth: 0.4,
          showSymbol: false,
          data: h.soil_temperature_6cm.slice(currentHourIdx, end).map((v) => convertTemp(v, units.temp)),
          lineStyle: { color: '#facc15', width: 1.7 },
        },
        {
          name: '中层地温 18cm',
          type: 'line',
          smooth: 0.4,
          showSymbol: false,
          data: h.soil_temperature_18cm.slice(currentHourIdx, end).map((v) => convertTemp(v, units.temp)),
          lineStyle: { color: '#38bdf8', width: 1.6 },
        },
        {
          name: '深层地温 54cm',
          type: 'line',
          smooth: 0.4,
          showSymbol: false,
          data: h.soil_temperature_54cm.slice(currentHourIdx, end).map((v) => convertTemp(v, units.temp)),
          lineStyle: { color: '#a78bfa', width: 1.6 },
        },
        {
          name: '表层含水 0–1cm',
          type: 'line',
          yAxisIndex: 1,
          smooth: 0.4,
          showSymbol: false,
          data: h.soil_moisture_0_to_1cm.slice(currentHourIdx, end),
          lineStyle: { color: '#34d399', width: 1.8, type: 'dashed' },
        },
        {
          name: '根系含水 9–27cm',
          type: 'line',
          yAxisIndex: 1,
          smooth: 0.4,
          showSymbol: false,
          data: h.soil_moisture_9_to_27cm.slice(currentHourIdx, end),
          lineStyle: { color: '#22d3ee', width: 1.5, type: 'dotted' },
        },
      ],
    };
  }, [forecast.hourly, currentHourIdx, units.temp]);

  // 4. Marine Chart
  const marineChartOption = useMemo(() => {
    if (!marine?.available || !marine.hourly?.time?.length) return null;
    const slice = Math.min(96, marine.hourly.time.length);
    const labels = marine.hourly.time.slice(0, slice).map((t) =>
      t.slice(11, 16) === '00:00' ? `${t.slice(5, 10)}\n00:00` : t.slice(11, 16)
    );
    return {
      tooltip: {
        trigger: 'axis',
        backgroundColor: 'rgba(6, 12, 24, 0.94)',
        borderColor: 'rgba(56, 189, 248, 0.35)',
        textStyle: { color: '#e2e8f0', fontSize: 11, fontFamily: 'JetBrains Mono Variable, monospace' },
      },
      legend: { top: 0, type: 'scroll', textStyle: { color: '#cbd5e1', fontSize: 11 } },
      grid: { left: 44, right: 54, top: 46, bottom: 30 },
      xAxis: {
        type: 'category',
        data: labels,
        axisLine: { lineStyle: { color: 'rgba(148,163,184,0.2)' } },
        axisLabel: { color: '#94a3b8', fontSize: 10, interval: 11 },
      },
      yAxis: [
        {
          type: 'value',
          name: '浪高 (m)',
          min: 0,
          splitLine: { lineStyle: { color: 'rgba(148,163,184,0.08)' } },
          axisLabel: { color: '#94a3b8', fontSize: 10 },
        },
        {
          type: 'value',
          name: '海面潮位 (m)',
          scale: true,
          splitLine: { show: false },
          axisLabel: { color: '#34d399', fontSize: 10 },
        },
      ],
      series: [
        {
          name: '有效波高 (m)',
          type: 'line',
          smooth: 0.4,
          showSymbol: false,
          data: marine.hourly.wave_height.slice(0, slice),
          lineStyle: { color: '#38bdf8', width: 2.4 },
          areaStyle: { color: 'rgba(56, 189, 248, 0.2)' },
        },
        {
          name: '风浪 (m)',
          type: 'line',
          smooth: 0.4,
          showSymbol: false,
          data: marine.hourly.wind_wave_height.slice(0, slice),
          lineStyle: { color: '#fb923c', width: 1.6 },
        },
        {
          name: '涌浪 (m)',
          type: 'line',
          smooth: 0.4,
          showSymbol: false,
          data: marine.hourly.swell_wave_height.slice(0, slice),
          lineStyle: { color: '#a78bfa', width: 1.6 },
        },
        {
          name: '潮汐海面高程 (MSL m)',
          type: 'line',
          yAxisIndex: 1,
          smooth: 0.4,
          showSymbol: false,
          data: marine.hourly.sea_level_height_msl.slice(0, slice),
          lineStyle: { color: '#34d399', width: 1.8, type: 'dashed' },
        },
      ],
    };
  }, [marine]);

  // 5. River Flood Hydrograph Chart
  const floodChartOption = useMemo(() => {
    if (!flood?.available || !flood.daily?.time?.length) return null;
    const d = flood.daily;
    return {
      tooltip: {
        trigger: 'axis',
        backgroundColor: 'rgba(6, 12, 24, 0.94)',
        borderColor: 'rgba(56, 189, 248, 0.35)',
        textStyle: { color: '#e2e8f0', fontSize: 11, fontFamily: 'JetBrains Mono Variable, monospace' },
      },
      legend: { top: 0, textStyle: { color: '#cbd5e1', fontSize: 11 } },
      grid: { left: 52, right: 20, top: 38, bottom: 30 },
      xAxis: {
        type: 'category',
        data: d.time.map((t) => t.slice(5)),
        axisLine: { lineStyle: { color: 'rgba(148,163,184,0.2)' } },
        axisLabel: { color: '#94a3b8', fontSize: 10 },
      },
      yAxis: {
        type: 'value',
        name: 'm³/s',
        min: 0,
        splitLine: { lineStyle: { color: 'rgba(148,163,184,0.08)' } },
        axisLabel: { color: '#94a3b8', fontSize: 10 },
      },
      series: [
        {
          name: '径流极值上限 (Max)',
          type: 'line',
          smooth: 0.35,
          showSymbol: false,
          data: d.river_discharge_max,
          lineStyle: { color: 'rgba(248, 113, 113, 0.65)', width: 1.4, type: 'dashed' },
        },
        {
          name: '75分位 (P75)',
          type: 'line',
          smooth: 0.35,
          showSymbol: false,
          data: d.river_discharge_p75,
          lineStyle: { color: 'rgba(56, 189, 248, 0.45)', width: 1.2 },
          areaStyle: { color: 'rgba(56, 189, 248, 0.12)' },
        },
        {
          name: '实测/预报径流',
          type: 'line',
          smooth: 0.35,
          showSymbol: false,
          data: d.river_discharge,
          lineStyle: { color: '#38bdf8', width: 2.5 },
        },
        {
          name: '集合均值 (Mean)',
          type: 'line',
          smooth: 0.35,
          showSymbol: false,
          data: d.river_discharge_mean,
          lineStyle: { color: '#34d399', width: 1.8 },
        },
      ],
    };
  }, [flood]);

  // 6. Historical Year-over-Year Comparison Chart + Anomaly Summary
  const { historyOption, tempAnomalyC } = useMemo(() => {
    if (!historical?.available || !historical.daily?.time?.length) {
      return { historyOption: null, tempAnomalyC: null };
    }
    const len = Math.min(14, forecast.daily.time.length, historical.daily.time.length);
    const labels = forecast.daily.time.slice(0, len).map((t) => t.slice(5));
    const curMax = forecast.daily.temperature_2m_max.slice(0, len);
    const prevMax = historical.daily.temperature_2m_max.slice(0, len);
    const curMin = forecast.daily.temperature_2m_min.slice(0, len);
    const prevMin = historical.daily.temperature_2m_min.slice(0, len);

    let sumDiff = 0;
    let cnt = 0;
    for (let i = 0; i < len; i++) {
      if (curMax[i] !== null && prevMax[i] !== null) {
        sumDiff += (curMax[i] as number) - (prevMax[i] as number);
        cnt++;
      }
    }
    const anomaly = cnt > 0 ? sumDiff / cnt : null;

    return {
      tempAnomalyC: anomaly,
      historyOption: {
        tooltip: {
          trigger: 'axis',
          backgroundColor: 'rgba(6, 12, 24, 0.94)',
          borderColor: 'rgba(56, 189, 248, 0.35)',
          textStyle: { color: '#e2e8f0', fontSize: 11, fontFamily: 'JetBrains Mono Variable, monospace' },
        },
        legend: { top: 0, textStyle: { color: '#cbd5e1', fontSize: 11 } },
        grid: { left: 46, right: 20, top: 38, bottom: 28 },
        xAxis: {
          type: 'category',
          data: labels,
          axisLine: { lineStyle: { color: 'rgba(148,163,184,0.2)' } },
          axisLabel: { color: '#94a3b8', fontSize: 10 },
        },
        yAxis: {
          type: 'value',
          scale: true,
          splitLine: { lineStyle: { color: 'rgba(148,163,184,0.08)' } },
          axisLabel: { color: '#94a3b8', fontSize: 10, formatter: `{value}°${units.temp}` },
        },
        series: [
          {
            name: '今年最高温',
            type: 'line',
            smooth: 0.35,
            data: curMax.map((v) => convertTemp(v, units.temp)),
            lineStyle: { color: '#f59e0b', width: 2.4 },
            itemStyle: { color: '#f59e0b' },
          },
          {
            name: '去年同期最高温',
            type: 'line',
            smooth: 0.35,
            data: prevMax.map((v) => convertTemp(v, units.temp)),
            lineStyle: { color: '#f59e0b', width: 1.6, type: 'dashed' },
            itemStyle: { color: '#f59e0b' },
          },
          {
            name: '今年最低温',
            type: 'line',
            smooth: 0.35,
            data: curMin.map((v) => convertTemp(v, units.temp)),
            lineStyle: { color: '#38bdf8', width: 2.4 },
            itemStyle: { color: '#38bdf8' },
          },
          {
            name: '去年同期最低温',
            type: 'line',
            smooth: 0.35,
            data: prevMin.map((v) => convertTemp(v, units.temp)),
            lineStyle: { color: '#38bdf8', width: 1.6, type: 'dashed' },
            itemStyle: { color: '#38bdf8' },
          },
        ],
      },
    };
  }, [historical, forecast.daily, units.temp]);

  const aq = airQuality?.current;
  const aqiMeta = getAqiMeta(aq?.us_aqi);
  const h = forecast.hourly;

  const soilDepthTemps = [
    { depth: '0 cm (地表)', val: h.soil_temperature_0cm[currentHourIdx] },
    { depth: '6 cm (表层)', val: h.soil_temperature_6cm[currentHourIdx] },
    { depth: '18 cm (浅根)', val: h.soil_temperature_18cm[currentHourIdx] },
    { depth: '54 cm (深层)', val: h.soil_temperature_54cm[currentHourIdx] },
  ];

  const soilDepthMoisture = [
    { depth: '0–1 cm', val: h.soil_moisture_0_to_1cm[currentHourIdx] },
    { depth: '1–3 cm', val: h.soil_moisture_1_to_3cm[currentHourIdx] },
    { depth: '3–9 cm', val: h.soil_moisture_3_to_9cm[currentHourIdx] },
    { depth: '9–27 cm', val: h.soil_moisture_9_to_27cm[currentHourIdx] },
    { depth: '27–81 cm', val: h.soil_moisture_27_to_81cm[currentHourIdx] },
  ];

  return (
    <section id="env-deck" className="scroll-mt-24">
      <div className="mb-6 flex flex-wrap items-end justify-between gap-4">
        <div>
          <h2 className="text-2xl md:text-3xl font-semibold tracking-tight text-white">
            环境生态、辐射、土壤与水文海洋全谱系
          </h2>
          <p className="mt-1.5 text-sm text-slate-400">
            集成 Open-Meteo 空气质量花粉、太阳光伏辐射、0–81cm 土壤剖面、海洋波浪洋流、GloFAS 洪水径流与历史归档六大专业引擎。
          </p>
        </div>
      </div>

      {/* Category Switcher */}
      <div className="mb-5 flex flex-wrap gap-2">
        {ENV_TABS.map((tab) => {
          const Icon = tab.icon;
          const active = activeTab === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              onClick={() => setActiveTab(tab.id)}
              className={`flex items-center gap-2 rounded-full px-4 py-2 text-xs font-medium transition-all duration-300 ease-[cubic-bezier(0.32,0.72,0,1)] ${
                active
                  ? 'bg-sky-400/20 text-sky-100 ring-1 ring-sky-400/50 shadow-[0_0_24px_-8px_rgba(56,189,248,0.6)]'
                  : 'bg-slate-900/75 text-slate-400 ring-1 ring-white/10 hover:text-white'
              }`}
            >
              <Icon size={16} weight="duotone" />
              {tab.label}
              {tab.id === 'marine' && marine?.available && (
                <span className="h-1.5 w-1.5 rounded-full bg-emerald-400" />
              )}
            </button>
          );
        })}
      </div>

      <div className="bezel-outer">
        <div className="bezel-inner p-5 sm:p-6">
          {/* TAB 1: AIR QUALITY & POLLEN */}
          {activeTab === 'aqi' && (
            <div className="space-y-6">
              <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
                {/* Summary Card */}
                <div className="lg:col-span-4 rounded-2xl bg-slate-950/55 p-5 ring-1 ring-white/8 flex flex-col justify-between gap-4">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-medium text-slate-400">实时空气质量综合评估</span>
                    <span
                      className="rounded-full px-2.5 py-0.5 text-xs font-semibold"
                      style={{ color: aqiMeta.color, backgroundColor: aqiMeta.bg }}
                    >
                      {aqiMeta.label}
                    </span>
                  </div>
                  <div className="flex items-end gap-6">
                    <div>
                      <div className="text-[11px] font-mono text-slate-400">US AQI</div>
                      <div
                        className="font-mono text-5xl font-semibold tabular-nums"
                        style={{ color: aqiMeta.color }}
                      >
                        {aq?.us_aqi !== null && aq?.us_aqi !== undefined ? Math.round(aq.us_aqi) : '--'}
                      </div>
                    </div>
                    <div className="pb-1">
                      <div className="text-[11px] font-mono text-slate-400">EU AQI (欧标)</div>
                      <div className="font-mono text-2xl font-semibold text-slate-100 tabular-nums">
                        {aq?.european_aqi !== null && aq?.european_aqi !== undefined
                          ? Math.round(aq.european_aqi)
                          : '--'}
                      </div>
                    </div>
                  </div>
                  <p className="text-xs text-slate-300 leading-relaxed">{aqiMeta.advice}</p>
                </div>

                {/* Pollutant Grid */}
                <div className="lg:col-span-8 grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 gap-3">
                  {[
                    { name: 'PM2.5 细颗粒物', val: aq?.pm2_5, unit: 'μg/m³' },
                    { name: 'PM10 可吸入颗粒', val: aq?.pm10, unit: 'μg/m³' },
                    { name: '臭氧 O₃', val: aq?.ozone, unit: 'μg/m³' },
                    { name: '二氧化氮 NO₂', val: aq?.nitrogen_dioxide, unit: 'μg/m³' },
                    { name: '二氧化硫 SO₂', val: aq?.sulphur_dioxide, unit: 'μg/m³' },
                    { name: '一氧化碳 CO', val: aq?.carbon_monoxide, unit: 'μg/m³' },
                    { name: '二氧化碳 CO₂', val: aq?.carbon_dioxide, unit: 'ppm' },
                    { name: '气溶胶 AOD', val: aq?.aerosol_optical_depth, unit: '' },
                    { name: '沙尘浓度 Dust', val: aq?.dust, unit: 'μg/m³' },
                    { name: '氨气 NH₃', val: aq?.ammonia, unit: 'μg/m³' },
                    { name: '甲烷 CH₄', val: aq?.methane, unit: 'μg/m³' },
                    { name: '晴空 UV', val: aq?.uv_index_clear_sky, unit: 'UV' },
                  ].map((item) => (
                    <div
                      key={item.name}
                      className="rounded-xl bg-slate-950/50 p-3 ring-1 ring-white/8"
                    >
                      <div className="text-[11px] text-slate-400 truncate">{item.name}</div>
                      <div className="mt-1.5 font-mono text-lg font-semibold text-white tabular-nums">
                        {item.val !== null && item.val !== undefined ? item.val.toFixed(1) : '--'}
                        <span className="ml-1 text-[10px] font-normal text-slate-400">
                          {item.unit}
                        </span>
                      </div>
                    </div>
                  ))}
                </div>
              </div>

              {/* 6-Species Pollen Strip */}
              <div className="rounded-2xl bg-slate-950/45 p-4 ring-1 ring-white/8">
                <div className="mb-3 flex items-center justify-between">
                  <span className="text-xs font-semibold text-white">六大植物过敏花粉浓度监测 (grains/m³)</span>
                  <span className="text-[11px] text-slate-400">欧洲及部分高分辨率区域覆盖</span>
                </div>
                <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-6 gap-2.5">
                  {[
                    { label: '赤杨 Alder', val: aq?.alder_pollen },
                    { label: '桦树 Birch', val: aq?.birch_pollen },
                    { label: '禾本科 Grass', val: aq?.grass_pollen },
                    { label: '艾草 Mugwort', val: aq?.mugwort_pollen },
                    { label: '油橄榄 Olive', val: aq?.olive_pollen },
                    { label: '豚草 Ragweed', val: aq?.ragweed_pollen },
                  ].map((p) => (
                    <div
                      key={p.label}
                      className="rounded-xl bg-white/[0.03] px-3 py-2 text-center ring-1 ring-white/6"
                    >
                      <div className="text-[11px] text-slate-400">{p.label}</div>
                      <div className="mt-1 font-mono text-sm font-semibold text-slate-100 tabular-nums">
                        {p.val !== null && p.val !== undefined ? `${p.val.toFixed(1)}` : '未检出'}
                      </div>
                    </div>
                  ))}
                </div>
              </div>

              {/* 72h AQI Chart */}
              {aqiChartOption ? (
                <EChartBox option={aqiChartOption} height={275} />
              ) : isPending('airQuality') ? (
                <div className="h-[275px] w-full rounded-2xl skeleton-shimmer" />
              ) : null}
            </div>
          )}

          {/* TAB 2: SOLAR RADIATION & PV */}
          {activeTab === 'solar' && (
            <div className="space-y-6">
              <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3">
                {[
                  { label: '短波总辐射 GHI', val: h.shortwave_radiation[currentHourIdx], unit: 'W/m²' },
                  { label: '直接辐射 Direct', val: h.direct_radiation[currentHourIdx], unit: 'W/m²' },
                  { label: '天空散射 Diffuse', val: h.diffuse_radiation[currentHourIdx], unit: 'W/m²' },
                  { label: '法向直射 DNI', val: h.direct_normal_irradiance[currentHourIdx], unit: 'W/m²' },
                  { label: '倾角总辐射 GTI', val: h.global_tilted_irradiance[currentHourIdx], unit: 'W/m²' },
                  { label: 'FAO 参考蒸散 ET₀', val: h.et0_fao_evapotranspiration[currentHourIdx], unit: 'mm/h' },
                ].map((m) => (
                  <div key={m.label} className="rounded-xl bg-slate-950/50 p-3.5 ring-1 ring-white/8">
                    <div className="text-[11px] text-slate-400">{m.label}</div>
                    <div className="mt-1.5 font-mono text-xl font-semibold text-amber-200 tabular-nums">
                      {m.val !== null && m.val !== undefined ? m.val.toFixed(m.unit === 'mm/h' ? 2 : 0) : '--'}
                      <span className="ml-1 text-[10px] font-normal text-slate-400">{m.unit}</span>
                    </div>
                  </div>
                ))}
              </div>
              <EChartBox option={solarChartOption} height={310} />
            </div>
          )}

          {/* TAB 3: SUBSURFACE SOIL PROFILE */}
          {activeTab === 'soil' && (
            <div className="space-y-6">
              <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
                {/* Thermal Strata */}
                <div className="rounded-2xl bg-slate-950/50 p-4 ring-1 ring-white/8 space-y-3">
                  <div className="text-xs font-semibold text-white">地下 0–54cm 土壤温度垂直分层</div>
                  {soilDepthTemps.map((row) => (
                    <div key={row.depth} className="flex items-center gap-3">
                      <span className="w-24 text-xs text-slate-400 font-mono">{row.depth}</span>
                      <div className="h-2.5 flex-1 rounded-full bg-white/8 overflow-hidden">
                        <div
                          className="h-full rounded-full bg-gradient-to-r from-sky-400 via-amber-300 to-orange-500"
                          style={{
                            width: `${Math.max(8, Math.min(100, (((row.val ?? 0) + 15) / 55) * 100))}%`,
                          }}
                        />
                      </div>
                      <span className="w-16 text-right font-mono text-xs font-semibold text-white tabular-nums">
                        {formatTemp(row.val, units.temp, 1)}
                      </span>
                    </div>
                  ))}
                </div>

                {/* Moisture Strata */}
                <div className="rounded-2xl bg-slate-950/50 p-4 ring-1 ring-white/8 space-y-3">
                  <div className="text-xs font-semibold text-white">地下 0–81cm 体积含水量分层 (m³/m³)</div>
                  {soilDepthMoisture.map((row) => (
                    <div key={row.depth} className="flex items-center gap-3">
                      <span className="w-20 text-xs text-slate-400 font-mono">{row.depth}</span>
                      <div className="h-2.5 flex-1 rounded-full bg-white/8 overflow-hidden">
                        <div
                          className="h-full rounded-full bg-gradient-to-r from-teal-400 to-sky-400"
                          style={{ width: `${Math.max(6, Math.min(100, ((row.val ?? 0) / 0.55) * 100))}%` }}
                        />
                      </div>
                      <span className="w-20 text-right font-mono text-xs font-semibold text-emerald-300 tabular-nums">
                        {row.val !== null && row.val !== undefined ? `${(row.val * 100).toFixed(1)}%` : '--'}
                      </span>
                    </div>
                  ))}
                </div>
              </div>
              <EChartBox option={soilChartOption} height={300} />
            </div>
          )}

          {/* TAB 4: MARINE & SWELL */}
          {activeTab === 'marine' && (
            <div className="space-y-6">
              {isPending('marine') && !marine ? (
                <div className="space-y-4">
                  <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3">
                    {Array.from({ length: 6 }).map((_, i) => (
                      <div key={i} className="h-24 rounded-xl skeleton-shimmer" />
                    ))}
                  </div>
                  <div className="h-[300px] w-full rounded-2xl skeleton-shimmer" />
                </div>
              ) : marine?.available && marine.current ? (
                <>
                  <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3">
                    {[
                      {
                        label: '有效波高',
                        val: marine.current.wave_height !== null ? `${marine.current.wave_height.toFixed(2)} m` : '--',
                        sub: `周期 ${marine.current.wave_period?.toFixed(1) ?? '--'}s · ${degreesToCompass(marine.current.wave_direction).zh}`,
                      },
                      {
                        label: '风浪高度',
                        val: marine.current.wind_wave_height !== null ? `${marine.current.wind_wave_height.toFixed(2)} m` : '--',
                        sub: `周期 ${marine.current.wind_wave_period?.toFixed(1) ?? '--'}s`,
                      },
                      {
                        label: '主涌浪 Swell',
                        val: marine.current.swell_wave_height !== null ? `${marine.current.swell_wave_height.toFixed(2)} m` : '--',
                        sub: `周期 ${marine.current.swell_wave_period?.toFixed(1) ?? '--'}s · ${degreesToCompass(marine.current.swell_wave_direction).zh}`,
                      },
                      {
                        label: '海表温度 SST',
                        val: formatTemp(marine.current.sea_surface_temperature, units.temp, 1),
                        sub: '实时表层海水温度',
                      },
                      {
                        label: '洋流流速',
                        val: marine.current.ocean_current_velocity !== null ? `${marine.current.ocean_current_velocity.toFixed(2)} m/s` : '--',
                        sub: `流向 ${degreesToCompass(marine.current.ocean_current_direction).zh} (${Math.round(marine.current.ocean_current_direction ?? 0)}°)`,
                      },
                      {
                        label: '海面潮位 MSL',
                        val: marine.current.sea_level_height_msl !== null ? `${marine.current.sea_level_height_msl.toFixed(2)} m` : '--',
                        sub: '含天文潮汐高程',
                      },
                    ].map((card) => (
                      <div key={card.label} className="rounded-xl bg-slate-950/50 p-3.5 ring-1 ring-white/8">
                        <div className="text-[11px] text-slate-400">{card.label}</div>
                        <div className="mt-1 font-mono text-xl font-semibold text-sky-200 tabular-nums">
                          {card.val}
                        </div>
                        <div className="mt-1 text-[10px] text-slate-400 truncate">{card.sub}</div>
                      </div>
                    ))}
                  </div>
                  {marineChartOption && <EChartBox option={marineChartOption} height={300} />}
                </>
              ) : (
                <div className="flex flex-col items-center justify-center gap-4 py-12 text-center">
                  <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-sky-400/12 text-sky-300 ring-1 ring-sky-400/30">
                    <Compass size={24} weight="duotone" />
                  </div>
                  <div>
                    <h4 className="text-base font-semibold text-white">当前所选坐标位于内陆区域</h4>
                    <p className="mt-1 max-w-md text-xs text-slate-400">
                      Open-Meteo Marine API 仅覆盖海域与近岸坐标。点击下方一键切换至代表性海区，即可立即查看实时波高、涌浪分解、洋流矢量、海表温度与潮汐曲线：
                    </p>
                  </div>
                  <div className="flex flex-wrap justify-center gap-2">
                    {COASTAL_PRESETS.map((c) => (
                      <button
                        key={c.name}
                        type="button"
                        onClick={() => onSelectLocation(c)}
                        className="group inline-flex items-center gap-1.5 rounded-full bg-sky-400/16 px-4 py-2 text-xs font-medium text-sky-100 ring-1 ring-sky-400/40 transition hover:bg-sky-400/26"
                      >
                        {c.name}
                        <ArrowUpRight size={14} className="transition-transform group-hover:translate-x-0.5 group-hover:-translate-y-0.5" />
                      </button>
                    ))}
                  </div>
                </div>
              )}
            </div>
          )}

          {/* TAB 5: RIVER FLOOD HYDROLOGY */}
          {activeTab === 'flood' && (
            <div className="space-y-5">
              {isPending('flood') && !flood ? (
                <div className="space-y-4">
                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                    {Array.from({ length: 4 }).map((_, i) => (
                      <div key={i} className="h-20 rounded-xl skeleton-shimmer" />
                    ))}
                  </div>
                  <div className="h-[300px] w-full rounded-2xl skeleton-shimmer" />
                </div>
              ) : flood?.available && flood.daily ? (
                <>
                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                    {[
                      { label: '当前河流径流量', val: flood.daily.river_discharge[7] ?? flood.daily.river_discharge[0], unit: 'm³/s' },
                      { label: '集合预测均值', val: flood.daily.river_discharge_mean[7] ?? flood.daily.river_discharge_mean[0], unit: 'm³/s' },
                      { label: '30日峰值上限', val: Math.max(...flood.daily.river_discharge_max.filter((v): v is number => v !== null), 0), unit: 'm³/s' },
                      { label: '中位数基准', val: flood.daily.river_discharge_median[7] ?? flood.daily.river_discharge_median[0], unit: 'm³/s' },
                    ].map((f) => (
                      <div key={f.label} className="rounded-xl bg-slate-950/50 p-3.5 ring-1 ring-white/8">
                        <div className="text-[11px] text-slate-400">{f.label}</div>
                        <div className="mt-1.5 font-mono text-xl font-semibold text-sky-200 tabular-nums">
                          {f.val !== null && f.val !== undefined ? f.val.toFixed(1) : '--'}
                          <span className="ml-1 text-[10px] font-normal text-slate-400">{f.unit}</span>
                        </div>
                      </div>
                    ))}
                  </div>
                  {floodChartOption && <EChartBox option={floodChartOption} height={300} />}
                </>
              ) : (
                <div className="py-12 text-center text-xs text-slate-400">
                  该网格坐标附近暂无 GloFAS 流域径流监测站点数据。
                </div>
              )}
            </div>
          )}

          {/* TAB 6: HISTORICAL ARCHIVE COMPARISON */}
          {activeTab === 'history' && (
            <div className="space-y-5">
              {isPending('historical') && !historical ? (
                <div className="space-y-4">
                  <div className="h-16 w-full rounded-2xl skeleton-shimmer" />
                  <div className="h-[310px] w-full rounded-2xl skeleton-shimmer" />
                </div>
              ) : historyOption ? (
                <>
                  <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl bg-slate-950/50 px-5 py-3.5 ring-1 ring-white/8">
                    <div>
                      <div className="text-xs font-semibold text-white">
                        未来 14 天气温趋势 vs 去年同期历史实况 (Open-Meteo ERA5 Archive)
                      </div>
                      <div className="mt-0.5 text-[11px] text-slate-400">
                        实线为今年预报，虚线为去年同日真实气象归档记录
                      </div>
                    </div>
                    {tempAnomalyC !== null && (
                      <div
                        className={`rounded-full px-3.5 py-1.5 font-mono text-xs font-semibold tabular-nums ring-1 ${
                          tempAnomalyC >= 0
                            ? 'bg-amber-400/15 text-amber-200 ring-amber-400/35'
                            : 'bg-sky-400/15 text-sky-200 ring-sky-400/35'
                        }`}
                      >
                        平均日最高温较去年同期 {tempAnomalyC >= 0 ? `偏暖 +${tempAnomalyC.toFixed(1)}°C` : `偏冷 ${tempAnomalyC.toFixed(1)}°C`}
                      </div>
                    )}
                  </div>
                  <EChartBox option={historyOption} height={310} />
                </>
              ) : (
                <div className="py-12 text-center text-xs text-slate-400">
                  正在载入历史同期气象归档数据...
                </div>
              )}
            </div>
          )}
        </div>
      </div>
    </section>
  );
};
