import React, { useMemo, useState } from 'react';
import {
  AirplaneTilt,
  GitBranch,
  CheckCircle,
} from '@phosphor-icons/react';
import type {
  ForecastModelId,
  MultiModelResponse,
  PressureLevelsResponse,
  UnitSettings,
} from '../../types/weather';
import { isValidForecastModel } from '../../services/openMeteo';
import {
  convertTemp,
  convertWind,
  degreesToCompass,
  formatTemp,
  formatWind,
  windUnitLabel,
} from '../../utils/weatherMeta';
import { EChartBox } from '../common/EChartBox';

interface UpperAirAndModelsProps {
  pressureLevels: PressureLevelsResponse | null;
  multiModel: MultiModelResponse | null;
  units: UnitSettings;
  activeModelId: ForecastModelId;
  onSelectModel: (modelId: ForecastModelId) => void;
  loadingPressure?: boolean;
  loadingModels?: boolean;
}

type ModelMetric = 'temperature_2m' | 'precipitation' | 'wind_speed_10m' | 'pressure_msl';

const MODEL_METRICS: { id: ModelMetric; label: string; unitHint: string }[] = [
  { id: 'temperature_2m', label: '2m 气温', unitHint: '°' },
  { id: 'precipitation', label: '降水量', unitHint: 'mm' },
  { id: 'wind_speed_10m', label: '10m 风速', unitHint: '风速' },
  { id: 'pressure_msl', label: '海平面气压', unitHint: 'hPa' },
];

export const UpperAirAndModels: React.FC<UpperAirAndModelsProps> = ({
  pressureLevels,
  multiModel,
  units,
  activeModelId,
  onSelectModel,
  loadingPressure = false,
  loadingModels = false,
}) => {
  const [soundingOffsetHours, setSoundingOffsetHours] = useState<0 | 12 | 24 | 48>(0);
  const [modelMetric, setModelMetric] = useState<ModelMetric>('temperature_2m');

  // Compute active sounding profile for selected time offset
  const activeProfile = useMemo(() => {
    if (!pressureLevels) return [];
    const idx = Math.min(
      pressureLevels.time.length - 1,
      pressureLevels.currentIndex + soundingOffsetHours
    );
    return pressureLevels.levels.map((lvl) => ({
      levelHpa: lvl,
      altitudeM: pressureLevels.hourly[`geopotential_height_${lvl}hPa`]?.[idx] ?? null,
      temperature: pressureLevels.hourly[`temperature_${lvl}hPa`]?.[idx] ?? null,
      relativeHumidity: pressureLevels.hourly[`relative_humidity_${lvl}hPa`]?.[idx] ?? null,
      cloudCover: pressureLevels.hourly[`cloud_cover_${lvl}hPa`]?.[idx] ?? null,
      windSpeed: pressureLevels.hourly[`wind_speed_${lvl}hPa`]?.[idx] ?? null,
      windDirection: pressureLevels.hourly[`wind_direction_${lvl}hPa`]?.[idx] ?? null,
    }));
  }, [pressureLevels, soundingOffsetHours]);

  // Vertical Radiosonde Profile Chart
  const soundingOption = useMemo(() => {
    if (!activeProfile.length) return null;
    const yLabels = activeProfile.map(
      (p) => `${p.levelHpa}hPa\n${p.altitudeM !== null ? `${(p.altitudeM / 1000).toFixed(1)}km` : ''}`
    );
    const temps = activeProfile.map((p) => convertTemp(p.temperature, units.temp));
    const winds = activeProfile.map((p) => convertWind(p.windSpeed, units.wind));
    const rhs = activeProfile.map((p) => p.relativeHumidity ?? 0);

    return {
      tooltip: {
        trigger: 'axis',
        axisPointer: { type: 'shadow' },
        backgroundColor: 'rgba(6, 12, 24, 0.94)',
        borderColor: 'rgba(56, 189, 248, 0.35)',
        textStyle: { color: '#e2e8f0', fontSize: 11, fontFamily: 'JetBrains Mono Variable, monospace' },
      },
      legend: {
        top: 0,
        textStyle: { color: '#cbd5e1', fontSize: 11 },
      },
      grid: { left: 66, right: 26, top: 38, bottom: 28 },
      yAxis: {
        type: 'category',
        data: yLabels,
        axisLine: { lineStyle: { color: 'rgba(148,163,184,0.22)' } },
        axisLabel: { color: '#cbd5e1', fontSize: 10, fontFamily: 'JetBrains Mono Variable, monospace' },
      },
      xAxis: [
        {
          type: 'value',
          name: `°${units.temp}`,
          nameTextStyle: { color: '#38bdf8', fontSize: 10 },
          splitLine: { lineStyle: { color: 'rgba(148,163,184,0.08)' } },
          axisLabel: { color: '#94a3b8', fontSize: 10 },
        },
        {
          type: 'value',
          min: 0,
          max: (v: { max: number }) => Math.max(100, Math.ceil(v.max / 20) * 20),
          splitLine: { show: false },
          axisLabel: { color: '#f59e0b', fontSize: 10 },
        },
      ],
      series: [
        {
          name: `高空温度 (°${units.temp})`,
          type: 'line',
          xAxisIndex: 0,
          smooth: 0.35,
          symbolSize: 7,
          data: temps,
          lineStyle: { color: '#38bdf8', width: 2.5 },
          itemStyle: { color: '#38bdf8' },
        },
        {
          name: `高空风速 (${windUnitLabel(units.wind)})`,
          type: 'line',
          xAxisIndex: 1,
          smooth: 0.35,
          symbolSize: 6,
          data: winds,
          lineStyle: { color: '#f59e0b', width: 2.2 },
          itemStyle: { color: '#f59e0b' },
        },
        {
          name: '相对湿度 (%)',
          type: 'bar',
          xAxisIndex: 1,
          barMaxWidth: 12,
          data: rhs,
          itemStyle: { color: 'rgba(52, 211, 153, 0.28)', borderRadius: [0, 4, 4, 0] },
        },
      ],
    };
  }, [activeProfile, units]);

  // Multi-Model Consensus Score & Spaghetti Chart
  const { multiModelOption, agreementScore } = useMemo(() => {
    if (!multiModel || !multiModel.time.length) {
      return { multiModelOption: null, agreementScore: null };
    }

    const sliceLen = Math.min(96, multiModel.time.length);
    const labels = multiModel.time.slice(0, sliceLen).map((t) => {
      const hh = t.slice(11, 16);
      return hh === '00:00' ? `${t.slice(5, 10)}\n00:00` : hh;
    });

    const series: Record<string, unknown>[] = [];
    const perHourValues: number[][] = Array.from({ length: sliceLen }, () => []);

    for (const m of multiModel.models) {
      const key = `${modelMetric}_${m.id}`;
      const rawArr = multiModel.hourly[key];
      if (!rawArr) continue;
      const transformed = rawArr.slice(0, sliceLen).map((v, idx) => {
        if (v === null || v === undefined) return null;
        let out = v;
        if (modelMetric === 'temperature_2m') out = convertTemp(v, units.temp) ?? v;
        if (modelMetric === 'wind_speed_10m') out = convertWind(v, units.wind) ?? v;
        perHourValues[idx].push(out);
        return out;
      });

      series.push({
        name: m.name,
        type: 'line',
        smooth: 0.35,
        showSymbol: false,
        data: transformed,
        lineStyle: { color: m.color, width: 2 },
        itemStyle: { color: m.color },
      });
    }

    // Compute average inter-model spread for agreement score (0-100%)
    let spreadSum = 0;
    let spreadCount = 0;
    for (const vals of perHourValues) {
      if (vals.length >= 2) {
        spreadSum += Math.max(...vals) - Math.min(...vals);
        spreadCount += 1;
      }
    }
    const avgSpread = spreadCount > 0 ? spreadSum / spreadCount : 0;
    const normDenominator =
      modelMetric === 'temperature_2m'
        ? 8
        : modelMetric === 'wind_speed_10m'
          ? 25
          : modelMetric === 'pressure_msl'
            ? 12
            : 5;
    const score = Math.max(35, Math.min(99, Math.round(100 - (avgSpread / normDenominator) * 60)));

    const yUnit =
      modelMetric === 'temperature_2m'
        ? `°${units.temp}`
        : modelMetric === 'wind_speed_10m'
          ? windUnitLabel(units.wind)
          : modelMetric === 'pressure_msl'
            ? 'hPa'
            : 'mm';

    return {
      agreementScore: score,
      multiModelOption: {
        tooltip: {
          trigger: 'axis',
          backgroundColor: 'rgba(6, 12, 24, 0.94)',
          borderColor: 'rgba(56, 189, 248, 0.35)',
          textStyle: { color: '#e2e8f0', fontSize: 11, fontFamily: 'JetBrains Mono Variable, monospace' },
        },
        legend: {
          top: 0,
          textStyle: { color: '#cbd5e1', fontSize: 11 },
        },
        grid: { left: 48, right: 20, top: 40, bottom: 32 },
        xAxis: {
          type: 'category',
          data: labels,
          axisLine: { lineStyle: { color: 'rgba(148,163,184,0.2)' } },
          axisLabel: { color: '#94a3b8', fontSize: 10, interval: 11 },
        },
        yAxis: {
          type: 'value',
          scale: modelMetric !== 'precipitation',
          splitLine: { lineStyle: { color: 'rgba(148,163,184,0.08)' } },
          axisLabel: { color: '#94a3b8', fontSize: 10, formatter: `{value} ${yUnit}` },
        },
        series,
      },
    };
  }, [multiModel, modelMetric, units]);

  return (
    <section id="upper-air-deck" className="scroll-mt-24">
      <div className="mb-6">
        <h2 className="text-2xl md:text-3xl font-semibold tracking-tight text-white">
          高空等压面探空与全球数值模式集合
        </h2>
        <p className="mt-1.5 text-sm text-slate-400">
          透视地面 1000 hPa 至 12 km 急流层 200 hPa 的大气垂直结构，并同步比对全球五大权威数值预报模式分歧度。
        </p>
      </div>

      <div className="grid grid-cols-1 xl:grid-cols-12 gap-6">
        {/* Left: Vertical Atmospheric Sounding */}
        <div className="xl:col-span-6 bezel-outer">
          <div className="bezel-inner p-5 sm:p-6 h-full flex flex-col justify-between gap-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-center gap-2.5">
                <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-sky-400/15 text-sky-300 ring-1 ring-sky-400/30">
                  <AirplaneTilt size={18} weight="duotone" />
                </div>
                <div>
                  <h3 className="text-base font-semibold text-white">大气垂直探空剖面 (Sounding)</h3>
                  <div className="font-mono text-[11px] text-slate-400">
                    1000 hPa → 200 hPa 位势高度 / 温度 / 急流风速
                  </div>
                </div>
              </div>

              <div className="inline-flex rounded-full bg-white/5 p-0.5 text-[11px] font-mono ring-1 ring-white/10">
                {([0, 12, 24, 48] as const).map((h) => (
                  <button
                    key={h}
                    type="button"
                    onClick={() => setSoundingOffsetHours(h)}
                    className={`rounded-full px-2.5 py-1 transition ${
                      soundingOffsetHours === h
                        ? 'bg-sky-400/22 text-sky-200'
                        : 'text-slate-400 hover:text-white'
                    }`}
                  >
                    {h === 0 ? '实况' : `+${h}h`}
                  </button>
                ))}
              </div>
            </div>

            {soundingOption ? (
              <EChartBox option={soundingOption} height={275} />
            ) : loadingPressure ? (
              <div className="space-y-3 py-2">
                <div className="h-[275px] w-full rounded-2xl skeleton-shimmer" />
                <div className="h-28 w-full rounded-xl skeleton-shimmer" />
              </div>
            ) : (
              <div className="flex h-[275px] items-center justify-center text-xs text-slate-500">
                暂无等压面探空数据
              </div>
            )}

            {/* Compact Isobaric Level Telemetry Table */}
            {activeProfile.length > 0 && (
              <div className="overflow-x-auto rounded-xl bg-slate-950/50 ring-1 ring-white/8">
                <table className="w-full text-left font-mono text-[11px] tabular-nums">
                  <thead>
                    <tr className="border-b border-white/8 text-slate-400">
                      <th className="px-3 py-2">等压面</th>
                      <th className="px-3 py-2">位势高度</th>
                      <th className="px-3 py-2">气温</th>
                      <th className="px-3 py-2">湿度</th>
                      <th className="px-3 py-2">云量</th>
                      <th className="px-3 py-2">风向风速</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-white/[0.04] text-slate-200">
                    {[...activeProfile].reverse().map((row) => (
                      <tr key={row.levelHpa} className="hover:bg-white/[0.03]">
                        <td className="px-3 py-1.5 font-semibold text-sky-300">{row.levelHpa} hPa</td>
                        <td className="px-3 py-1.5">
                          {row.altitudeM !== null ? `${Math.round(row.altitudeM)} m` : '--'}
                        </td>
                        <td className="px-3 py-1.5">{formatTemp(row.temperature, units.temp, 1)}</td>
                        <td className="px-3 py-1.5">
                          {row.relativeHumidity !== null ? `${Math.round(row.relativeHumidity)}%` : '--'}
                        </td>
                        <td className="px-3 py-1.5">
                          {row.cloudCover !== null ? `${Math.round(row.cloudCover)}%` : '--'}
                        </td>
                        <td className="px-3 py-1.5 text-amber-200">
                          {degreesToCompass(row.windDirection).en}{' '}
                          {formatWind(row.windSpeed, units.wind)}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </div>

        {/* Right: 5-Model Global NWP Consensus */}
        <div className="xl:col-span-6 bezel-outer">
          <div className="bezel-inner p-5 sm:p-6 h-full flex flex-col justify-between gap-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-center gap-2.5">
                <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-sky-400/15 text-sky-300 ring-1 ring-sky-400/30">
                  <GitBranch size={18} weight="duotone" />
                </div>
                <div>
                  <h3 className="text-base font-semibold text-white">五大全球数值模式集合比对</h3>
                  <div className="font-mono text-[11px] text-slate-400">
                    ECMWF · NOAA GFS · DWD ICON · JMA · CMC GEM
                  </div>
                </div>
              </div>

              {agreementScore !== null && (
                <div className="inline-flex items-center gap-1.5 rounded-full bg-emerald-400/12 px-3 py-1 text-xs font-mono text-emerald-300 ring-1 ring-emerald-400/30 tabular-nums">
                  <CheckCircle size={14} weight="fill" />
                  模式共识度 {agreementScore}%
                </div>
              )}
            </div>

            {/* Metric Selector */}
            <div className="flex flex-wrap gap-1.5">
              {MODEL_METRICS.map((m) => (
                <button
                  key={m.id}
                  type="button"
                  onClick={() => setModelMetric(m.id)}
                  className={`rounded-full px-3 py-1.5 text-xs font-medium transition ${
                    modelMetric === m.id
                      ? 'bg-sky-400/20 text-sky-100 ring-1 ring-sky-400/45'
                      : 'bg-white/4 text-slate-400 ring-1 ring-white/8 hover:text-white'
                  }`}
                >
                  {m.label}
                </button>
              ))}
            </div>

            {multiModelOption ? (
              <EChartBox option={multiModelOption} height={275} />
            ) : loadingModels ? (
              <div className="space-y-3 py-2">
                <div className="h-[275px] w-full rounded-2xl skeleton-shimmer" />
                <div className="grid grid-cols-5 gap-2">
                  {Array.from({ length: 5 }).map((_, i) => (
                    <div key={i} className="h-12 rounded-xl skeleton-shimmer" />
                  ))}
                </div>
              </div>
            ) : (
              <div className="flex h-[275px] items-center justify-center text-xs text-slate-500">
                暂无多模式集合数据
              </div>
            )}

            {/* Model Metadata Cards (click to switch observatory forecast model) */}
            <div className="grid grid-cols-2 sm:grid-cols-5 gap-2">
              {multiModel?.models.map((m) => {
                const selectable = isValidForecastModel(m.id);
                const isActive = activeModelId === m.id;
                return (
                  <button
                    key={m.id}
                    type="button"
                    disabled={!selectable}
                    onClick={() => {
                      if (isValidForecastModel(m.id)) onSelectModel(m.id);
                    }}
                    title={isActive ? '当前主预报模型' : `点击切换全站主预报至 ${m.name}`}
                    className={`rounded-xl px-2.5 py-2 text-left ring-1 transition ${
                      isActive
                        ? 'bg-sky-400/18 ring-sky-400/50 shadow-[0_0_20px_-8px_rgba(56,189,248,0.6)]'
                        : 'bg-slate-950/50 ring-white/8 hover:bg-white/[0.06] hover:ring-white/20'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-1">
                      <div className="flex items-center gap-1.5 min-w-0">
                        <span
                          className="h-2 w-2 rounded-full shrink-0"
                          style={{ backgroundColor: m.color }}
                        />
                        <span className="text-[11px] font-semibold text-white truncate">
                          {m.name}
                        </span>
                      </div>
                      {isActive && (
                        <span className="shrink-0 rounded bg-sky-400/25 px-1 py-0.5 font-mono text-[8px] text-sky-200">
                          当前
                        </span>
                      )}
                    </div>
                    <div className="mt-0.5 text-[10px] text-slate-400 truncate">{m.agency}</div>
                  </button>
                );
              })}
            </div>
          </div>
        </div>
      </div>
    </section>
  );
};
