import React, { useMemo, useState } from 'react';
import { X, DownloadSimple, Code, MagnifyingGlass } from '@phosphor-icons/react';
import type { FullWeatherBundle } from '../../types/weather';
import type { QWeatherLocationData } from '../../types/qweather';
import { getForecastModelMeta } from '../../services/openMeteo';

interface RawTelemetryModalProps {
  open: boolean;
  bundle: FullWeatherBundle | null;
  qweatherData?: QWeatherLocationData | null;
  onClose: () => void;
}

interface MetricRow {
  category: string;
  key: string;
  value: string;
  unit: string;
}

export const RawTelemetryModal: React.FC<RawTelemetryModalProps> = ({
  open,
  bundle,
  qweatherData,
  onClose,
}) => {
  const [filter, setFilter] = useState('');

  const rows = useMemo<MetricRow[]>(() => {
    if (!bundle) return [];
    const list: MetricRow[] = [];
    const { forecast, airQuality, marine, pressureLevels, flood, modelId } = bundle;
    const modelMeta = getForecastModelMeta(modelId);

    list.push({
      category: 'Model 气象模型',
      key: 'models',
      value: `${modelMeta.name} (${modelId})`,
      unit: `${modelMeta.resolution}`,
    });

    // 1. Current Forecast
    for (const [k, v] of Object.entries(forecast.current)) {
      list.push({
        category: 'Current 实况',
        key: k,
        value: String(v ?? '--'),
        unit: forecast.current_units[k] ?? '',
      });
    }

    // 2. Current Hour of Hourly (all 59 hourly variables!)
    const curIdx = Math.max(
      0,
      forecast.hourly.time.findIndex((t) => t.startsWith(forecast.current.time.slice(0, 13)))
    );
    for (const [k, arr] of Object.entries(forecast.hourly)) {
      if (k === 'time' || !Array.isArray(arr)) continue;
      list.push({
        category: 'Hourly 当时全量',
        key: k,
        value: String(arr[curIdx] ?? '--'),
        unit: forecast.hourly_units[k] ?? '',
      });
    }

    // 3. Today's Daily variables
    for (const [k, arr] of Object.entries(forecast.daily)) {
      if (k === 'time' || !Array.isArray(arr)) continue;
      list.push({
        category: 'Daily 今日全量',
        key: k,
        value: String(arr[0] ?? '--'),
        unit: forecast.daily_units[k] ?? '',
      });
    }

    // 4. Air Quality
    if (airQuality?.current) {
      for (const [k, v] of Object.entries(airQuality.current)) {
        list.push({
          category: 'Air Quality 空气与花粉',
          key: k,
          value: String(v ?? '--'),
          unit: airQuality.current_units?.[k] ?? '',
        });
      }
    }

    // 5. Pressure Levels
    if (pressureLevels) {
      for (const p of pressureLevels.currentProfile) {
        list.push({
          category: 'Upper Air 等压面探空',
          key: `${p.levelHpa}hPa (高度 / 气温 / 湿度 / 风速)`,
          value: `${p.altitudeM ?? '--'}m / ${p.temperature ?? '--'}°C / ${p.relativeHumidity ?? '--'}% / ${p.windSpeed ?? '--'}km/h`,
          unit: 'hPa',
        });
      }
    }

    // 6. Marine
    if (marine?.available && marine.current) {
      for (const [k, v] of Object.entries(marine.current)) {
        list.push({
          category: 'Marine 海洋波浪',
          key: k,
          value: String(v ?? '--'),
          unit: '',
        });
      }
    }

    // 7. Flood
    if (flood?.available && flood.daily) {
      list.push({
        category: 'Flood 河流径流',
        key: 'river_discharge (今日 / 均值 / 峰值)',
        value: `${flood.daily.river_discharge[7] ?? '--'} / ${flood.daily.river_discharge_mean[7] ?? '--'} / ${flood.daily.river_discharge_max[7] ?? '--'}`,
        unit: 'm³/s',
      });
    }

    // 8. QWeather Free APIs (when configured)
    if (qweatherData) {
      if (qweatherData.geoLocation) {
        const g = qweatherData.geoLocation;
        list.push({
          category: 'QWeather GeoAPI',
          key: 'location_id / adm',
          value: `${g.id} · ${g.country} ${g.adm1} ${g.adm2} ${g.name}`,
          unit: g.tz,
        });
      }
      if (qweatherData.now) {
        const n = qweatherData.now;
        list.push(
          { category: `QWeather 实况 (${n.sourceVersion})`, key: 'temp / feelsLike', value: `${n.temp} / ${n.feelsLike}`, unit: '°C' },
          { category: `QWeather 实况 (${n.sourceVersion})`, key: 'condition', value: `${n.conditionText} (#${n.conditionCode})`, unit: '' },
          { category: `QWeather 实况 (${n.sourceVersion})`, key: 'wind', value: `${n.windDir} ${n.windScale} (${n.windSpeedKmh} km/h)`, unit: 'km/h' },
          { category: `QWeather 实况 (${n.sourceVersion})`, key: 'humidity / pressure / vis', value: `${n.humidity}% / ${n.pressureHpa} hPa / ${n.visibilityKm ?? '--'} km`, unit: '' }
        );
      }
      if (qweatherData.alerts) {
        list.push({
          category: 'QWeather 灾害预警',
          key: 'active_alerts',
          value: qweatherData.alerts.alerts.length
            ? qweatherData.alerts.alerts.map((a) => a.headline).join(' | ')
            : '当前无生效预警',
          unit: `${qweatherData.alerts.alerts.length} 条`,
        });
      }
      if (qweatherData.minutely) {
        list.push({
          category: 'QWeather 5分钟降水',
          key: 'summary',
          value: qweatherData.minutely.summary,
          unit: `${qweatherData.minutely.minutely.length} 点`,
        });
      }
      if (qweatherData.indices?.daily?.length) {
        for (const idx of qweatherData.indices.daily) {
          list.push({
            category: 'QWeather 生活指数',
            key: idx.name,
            value: `${idx.category} (Lv.${idx.level})`,
            unit: idx.date,
          });
        }
      }
      if (qweatherData.airQuality?.current?.indexes?.length) {
        for (const aqi of qweatherData.airQuality.current.indexes) {
          list.push({
            category: 'QWeather 空气质量',
            key: `${aqi.name} (${aqi.code})`,
            value: `${aqi.aqiDisplay} · ${aqi.category}`,
            unit: aqi.primaryPollutant?.name ?? '',
          });
        }
      }
      if (qweatherData.astronomy?.solarAngle) {
        const s = qweatherData.astronomy.solarAngle;
        list.push({
          category: 'QWeather 天文历算',
          key: 'solar_elevation / azimuth / solarHour',
          value: `${s.solarElevationAngle}° / ${s.solarAzimuthAngle}° / ${s.solarHour}`,
          unit: 'deg',
        });
      }
    }

    return list;
  }, [bundle, qweatherData]);

  const filtered = useMemo(() => {
    const q = filter.trim().toLowerCase();
    if (!q) return rows;
    return rows.filter(
      (r) =>
        r.key.toLowerCase().includes(q) ||
        r.category.toLowerCase().includes(q) ||
        r.value.toLowerCase().includes(q)
    );
  }, [rows, filter]);

  if (!open || !bundle) return null;

  const modelMeta = getForecastModelMeta(bundle.modelId);

  const handleDownloadJson = () => {
    const payload = qweatherData ? { ...bundle, qweather: qweatherData } : bundle;
    const blob = new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `aether-weather-${bundle.modelId}-${bundle.location.latitude.toFixed(3)}-${bundle.location.longitude.toFixed(3)}.json`;
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/75 p-4 backdrop-blur-md">
      <div className="flex max-h-[88dvh] w-full max-w-4xl flex-col overflow-hidden rounded-3xl bg-[#070d1b] ring-1 ring-white/14 shadow-[0_32px_90px_rgba(0,0,0,0.9)]">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-white/10 px-6 py-4">
          <div className="flex items-center gap-2.5">
            <Code size={20} className="text-sky-400" />
            <div>
              <h3 className="text-base font-semibold text-white">
                Open-Meteo 全量原始接口指标矩阵 ({rows.length} 项实时变量)
              </h3>
              <p className="font-mono text-[11px] text-slate-400">
                {bundle.location.name} · {bundle.location.latitude.toFixed(4)}, {bundle.location.longitude.toFixed(4)} · 模型: {modelMeta.name} ({bundle.modelId})
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={handleDownloadJson}
              className="inline-flex items-center gap-1.5 rounded-full bg-sky-400/18 px-3.5 py-1.5 text-xs font-medium text-sky-200 ring-1 ring-sky-400/40 hover:bg-sky-400/28"
            >
              <DownloadSimple size={14} />
              导出完整 JSON
            </button>
            <button
              type="button"
              onClick={onClose}
              aria-label="关闭全量指标矩阵"
              className="flex h-8 w-8 items-center justify-center rounded-full bg-white/6 text-slate-300 hover:bg-white/12 hover:text-white"
            >
              <X size={16} />
            </button>
          </div>
        </div>

        <div className="border-b border-white/8 px-6 py-3">
          <div className="relative">
            <MagnifyingGlass size={15} className="absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400" />
            <input
              type="text"
              value={filter}
              onChange={(e) => setFilter(e.target.value)}
              placeholder="按变量名、模块类别筛选 (如 cape, soil, radiation, pm2_5, wave)..."
              className="w-full rounded-xl bg-white/5 pl-9 pr-4 py-2 text-xs text-white placeholder:text-slate-500 ring-1 ring-white/10 focus:outline-none focus:ring-sky-400/50"
            />
          </div>
        </div>

        <div className="flex-1 overflow-y-auto px-6 py-3">
          <table className="w-full text-left font-mono text-xs tabular-nums">
            <thead className="sticky top-0 bg-[#070d1b] text-slate-400 border-b border-white/10">
              <tr>
                <th className="py-2 pr-3">模块类别</th>
                <th className="py-2 pr-3">Open-Meteo 参数键</th>
                <th className="py-2 pr-3">实时读数</th>
                <th className="py-2">单位</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-white/[0.04]">
              {filtered.map((r, i) => (
                <tr key={`${r.category}-${r.key}-${i}`} className="hover:bg-white/[0.03]">
                  <td className="py-2 pr-3 text-slate-400 whitespace-nowrap">{r.category}</td>
                  <td className="py-2 pr-3 text-sky-200">{r.key}</td>
                  <td className="py-2 pr-3 font-semibold text-white">{r.value}</td>
                  <td className="py-2 text-slate-400">{r.unit}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
};
