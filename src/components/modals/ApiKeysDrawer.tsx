import React, { useEffect, useState } from 'react';
import {
  X,
  Key,
  CheckCircle,
  ArrowSquareOut,
  ShieldCheck,
  Sparkle,
  PlugsConnected,
  WarningCircle,
  Globe,
  SpinnerGap,
} from '@phosphor-icons/react';
import type { ExternalApiKeys } from '../../types/weather';
import {
  isJwtCredential,
  normalizeQWeatherHost,
  testQWeatherConnection,
} from '../../services/qweather';

interface ApiKeysDrawerProps {
  open: boolean;
  apiKeys: ExternalApiKeys;
  onSave: (next: ExternalApiKeys) => void;
  onClose: () => void;
}

const OTHER_PROVIDERS: {
  field: 'openWeatherMap' | 'mapbox' | 'waqi';
  name: string;
  badge: string;
  unlocks: string;
  guide: string;
  signupUrl: string;
  placeholder: string;
}[] = [
  {
    field: 'openWeatherMap',
    name: 'OpenWeatherMap (OWM)',
    badge: '全球扩展瓦片图层',
    unlocks: '解锁地图台中的 OWM 全球降水、云层与温度原生瓦片图层',
    guide: '注册免费账户 → 进入「My API keys」→ 复制默认 Key（免费版每分钟 60 次，新建 Key 约 10 分钟内生效）。',
    signupUrl: 'https://home.openweathermap.org/users/sign_up',
    placeholder: '粘贴 32 位 OpenWeatherMap API Key',
  },
  {
    field: 'mapbox',
    name: 'Mapbox Public Access Token',
    badge: '高精 3D 地形卫星',
    unlocks: '用于后续扩展 Mapbox 3D DEM 地形起伏与高清混合卫星底图',
    guide: '注册 Mapbox 账户 → Dashboard → 复制 Default public token (pk.eyJ1...)，每月含 50,000 次免费 Web 地图加载额度。',
    signupUrl: 'https://account.mapbox.com/auth/signup/',
    placeholder: 'pk.eyJ1Ijoi...',
  },
  {
    field: 'waqi',
    name: 'WAQI World Air Quality Token',
    badge: '地面环保国控站 AQI',
    unlocks: '补充全球 30,000+ 实体地面空气质量监测站的逐小时实测读数',
    guide: '访问 WAQI Token 申请页 → 填写邮箱并点击验证链接即可秒获永久免费 Token。',
    signupUrl: 'https://aqicn.org/data-platform/token/',
    placeholder: '粘贴 WAQI API Token',
  },
];

const QWEATHER_FREE_MODULES = [
  'GeoAPI（城市/热门/景区POI）',
  '城市天气（实况/逐时/逐日）',
  '5 分钟级降水预报',
  '官方灾害预警',
  '16 项生活指数',
  '多标准空气质量',
  '天文（日月/太阳高度角）',
  '10 日时光机历史',
];

export const ApiKeysDrawer: React.FC<ApiKeysDrawerProps> = ({
  open,
  apiKeys,
  onSave,
  onClose,
}) => {
  const [draft, setDraft] = useState<ExternalApiKeys>(apiKeys);
  const [savedNotice, setSavedNotice] = useState(false);
  const [testingQw, setTestingQw] = useState(false);
  const [qwTestResult, setQwTestResult] = useState<{
    ok: boolean;
    message: string;
  } | null>(null);

  useEffect(() => {
    if (open) {
      setDraft(apiKeys);
      setQwTestResult(null);
    }
  }, [open, apiKeys]);

  if (!open) return null;

  const detectedQwAuth = draft.qweather.trim()
    ? isJwtCredential(draft.qweather)
      ? 'JWT Bearer'
      : 'X-QW-Api-Key'
    : null;

  const handleTestQWeather = async () => {
    setTestingQw(true);
    setQwTestResult(null);
    const result = await testQWeatherConnection({
      apiKey: draft.qweather.trim(),
      apiHost: draft.qweatherHost.trim(),
    });
    setTestingQw(false);
    setQwTestResult({ ok: result.ok, message: result.message });
  };

  const handleSave = (e: React.FormEvent) => {
    e.preventDefault();
    const cleanedHost = draft.qweatherHost
      .trim()
      .replace(/^https?:\/\//i, '')
      .replace(/\/+$/, '');
    onSave({
      openWeatherMap: draft.openWeatherMap.trim(),
      mapbox: draft.mapbox.trim(),
      qweather: draft.qweather.trim(),
      qweatherHost: cleanedHost,
      waqi: draft.waqi.trim(),
    });
    setSavedNotice(true);
    window.setTimeout(() => setSavedNotice(false), 2400);
  };

  return (
    <div className="fixed inset-0 z-50 flex justify-end bg-slate-950/70 backdrop-blur-md">
      <div className="relative flex h-full w-full max-w-xl flex-col bg-[#070d1b] ring-1 ring-white/12 shadow-[0_0_80px_rgba(0,0,0,0.9)]">
        {/* Header */}
        <div className="flex items-center justify-between border-b border-white/10 px-6 py-5">
          <div className="flex items-center gap-3">
            <div className="flex h-10 w-10 items-center justify-center rounded-2xl bg-sky-400/15 text-sky-300 ring-1 ring-sky-400/35">
              <Key size={20} weight="duotone" />
            </div>
            <div>
              <h3 className="text-base font-semibold text-white">三方数据源与 API Key 扩展中心</h3>
              <p className="text-xs text-slate-400">仅保存在你的本地浏览器，绝不上传至任何服务器</p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="flex h-9 w-9 items-center justify-center rounded-full bg-white/6 text-slate-300 hover:bg-white/12 hover:text-white"
            aria-label="关闭抽屉"
          >
            <X size={18} />
          </button>
        </div>

        {/* Content */}
        <form onSubmit={handleSave} className="flex-1 overflow-y-auto px-6 py-5 space-y-5">
          {/* Zero-key status banner */}
          <div className="rounded-2xl bg-emerald-400/10 p-4 ring-1 ring-emerald-400/30">
            <div className="flex items-start gap-3">
              <ShieldCheck size={20} weight="duotone" className="text-emerald-300 shrink-0 mt-0.5" />
              <div className="text-xs leading-relaxed text-emerald-100/90">
                <strong className="text-emerald-200">零 Key 核心运行 + 和风天气免费版完整接入：</strong>
                Open-Meteo 全系接口无需任何 Key；配置下方<strong>和风天气专属 API Host + 凭据</strong>后，可立即激活和风 8 大免费基础服务（每月 50,000 次免费请求额度，不含辐照/海洋/热带气旋）。
              </div>
            </div>
          </div>

          {/* QWeather Featured Dedicated Card */}
          <div className="rounded-2xl bg-sky-400/[0.06] p-4 ring-1 ring-sky-400/30 space-y-3.5">
            <div className="flex items-start justify-between gap-2">
              <div>
                <div className="flex flex-wrap items-center gap-2">
                  <span className="text-sm font-semibold text-white">和风天气 QWeather 免费 API</span>
                  <span className="rounded-full bg-sky-400/20 px-2 py-0.5 text-[10px] font-mono text-sky-200 ring-1 ring-sky-400/30">
                    8 大免费模块 · 50k/月
                  </span>
                </div>
                <p className="mt-1 text-xs text-slate-300 leading-relaxed">
                  接入和风天气免费基础服务：精准国内区县/景区检索、官方灾害预警横幅、5 分钟降水、16 项生活指数、多标 AQI、天文历算与 10 日时光机。
                </p>
              </div>
              <a
                href="https://console.qweather.com/"
                target="_blank"
                rel="noreferrer"
                className="inline-flex shrink-0 items-center gap-1 rounded-full bg-sky-400/15 px-3 py-1.5 text-[11px] font-medium text-sky-200 ring-1 ring-sky-400/30 hover:bg-sky-400/25"
              >
                控制台
                <ArrowSquareOut size={13} />
              </a>
            </div>

            {/* Module Chips */}
            <div className="flex flex-wrap gap-1.5">
              {QWEATHER_FREE_MODULES.map((m) => (
                <span
                  key={m}
                  className="rounded-full bg-slate-950/70 px-2.5 py-0.5 text-[10px] text-slate-300 ring-1 ring-white/10"
                >
                  {m}
                </span>
              ))}
            </div>

            {/* Dedicated API Host */}
            <label className="block">
              <div className="mb-1 flex items-center justify-between">
                <span className="inline-flex items-center gap-1 text-[11px] font-medium text-slate-300">
                  <Globe size={12} className="text-sky-400" />
                  专属 API Host（必填）
                </span>
                {draft.qweatherHost.trim() && (
                  <span className="font-mono text-[10px] text-sky-300/80">
                    {normalizeQWeatherHost(draft.qweatherHost)}
                  </span>
                )}
              </div>
              <input
                type="text"
                value={draft.qweatherHost}
                onChange={(e) => {
                  setDraft({ ...draft, qweatherHost: e.target.value });
                  setQwTestResult(null);
                }}
                placeholder="例如：abcxyz.re.qweatherapi.com（和风控制台 → 设置 → API Host）"
                className="w-full rounded-xl bg-slate-950/85 px-3.5 py-2.5 font-mono text-xs text-white placeholder:text-slate-500 ring-1 ring-white/12 focus:outline-none focus:ring-sky-400/60"
              />
            </label>

            {/* API Key or JWT */}
            <label className="block">
              <div className="mb-1 flex items-center justify-between">
                <span className="text-[11px] font-medium text-slate-300">
                  API Key 或 JWT 凭据（自动识别鉴权头）
                </span>
                {detectedQwAuth && (
                  <span className="rounded-full bg-emerald-400/15 px-2 py-0.5 font-mono text-[10px] text-emerald-300">
                    {detectedQwAuth}
                  </span>
                )}
              </div>
              <input
                type="password"
                value={draft.qweather}
                onChange={(e) => {
                  setDraft({ ...draft, qweather: e.target.value });
                  setQwTestResult(null);
                }}
                placeholder="粘贴和风 API Key（推荐）或 Ed25519 JWT Token"
                className="w-full rounded-xl bg-slate-950/85 px-3.5 py-2.5 font-mono text-xs text-white placeholder:text-slate-500 ring-1 ring-white/12 focus:outline-none focus:ring-sky-400/60"
              />
            </label>

            {/* Live Connection Test */}
            <div className="flex flex-wrap items-center justify-between gap-2 pt-0.5">
              <button
                type="button"
                onClick={handleTestQWeather}
                disabled={testingQw || !draft.qweatherHost.trim() || !draft.qweather.trim()}
                className="inline-flex items-center gap-1.5 rounded-full bg-white/8 px-3.5 py-1.5 text-[11px] font-medium text-sky-200 ring-1 ring-white/12 transition hover:bg-sky-400/20 disabled:opacity-45"
              >
                {testingQw ? (
                  <SpinnerGap size={13} className="animate-spin" />
                ) : (
                  <PlugsConnected size={13} weight="duotone" />
                )}
                {testingQw ? '正在验证和风 GeoAPI...' : '测试和风连接'}
              </button>
              <a
                href="https://dev.qweather.com/docs/configuration/api-config/"
                target="_blank"
                rel="noreferrer"
                className="text-[11px] text-slate-400 hover:text-sky-300 underline decoration-white/20 underline-offset-2"
              >
                查看 API Host 与认证文档
              </a>
            </div>

            {qwTestResult && (
              <div
                className={`flex items-start gap-2 rounded-xl px-3 py-2 text-[11px] leading-relaxed ring-1 ${
                  qwTestResult.ok
                    ? 'bg-emerald-400/12 text-emerald-200 ring-emerald-400/30'
                    : 'bg-rose-400/12 text-rose-200 ring-rose-400/30'
                }`}
              >
                {qwTestResult.ok ? (
                  <CheckCircle size={15} weight="fill" className="shrink-0 mt-0.5 text-emerald-300" />
                ) : (
                  <WarningCircle size={15} weight="fill" className="shrink-0 mt-0.5 text-rose-300" />
                )}
                <span>{qwTestResult.message}</span>
              </div>
            )}

            <p className="text-[11px] leading-relaxed text-slate-400">
              <Sparkle size={12} className="inline text-sky-400 mr-1" />
              配置步骤：登录和风天气控制台 → 在「设置」中复制你的<strong>专属 API Host</strong> → 进入「项目管理」创建项目并添加<strong>API KEY</strong>（或 JWT 凭据）。系统自动通过 <code className="font-mono text-sky-300">X-QW-Api-Key</code> 或 <code className="font-mono text-sky-300">Authorization: Bearer</code> 请求，并自动将经纬度保留 2 位小数以符合官方规范。
            </p>
          </div>

          {/* Other Providers */}
          {OTHER_PROVIDERS.map((p) => (
            <div
              key={p.field}
              className="rounded-2xl bg-white/[0.03] p-4 ring-1 ring-white/10 space-y-2.5"
            >
              <div className="flex items-center justify-between gap-2">
                <div>
                  <div className="flex items-center gap-2">
                    <span className="text-sm font-semibold text-white">{p.name}</span>
                    <span className="rounded-full bg-sky-400/15 px-2 py-0.5 text-[10px] font-mono text-sky-300">
                      {p.badge}
                    </span>
                  </div>
                  <p className="mt-0.5 text-xs text-slate-300">{p.unlocks}</p>
                </div>
                <a
                  href={p.signupUrl}
                  target="_blank"
                  rel="noreferrer"
                  className="inline-flex shrink-0 items-center gap-1 rounded-full bg-white/6 px-3 py-1.5 text-[11px] font-medium text-sky-300 ring-1 ring-white/10 hover:bg-sky-400/16"
                >
                  免费申请
                  <ArrowSquareOut size={13} />
                </a>
              </div>

              <label className="block">
                <span className="mb-1 block text-[11px] font-medium text-slate-400">
                  API Key / Token
                </span>
                <input
                  type="password"
                  value={draft[p.field]}
                  onChange={(e) => setDraft({ ...draft, [p.field]: e.target.value })}
                  placeholder={p.placeholder}
                  className="w-full rounded-xl bg-slate-950/80 px-3.5 py-2.5 font-mono text-xs text-white placeholder:text-slate-500 ring-1 ring-white/12 focus:outline-none focus:ring-sky-400/60"
                />
              </label>

              <p className="text-[11px] leading-relaxed text-slate-400">
                <Sparkle size={12} className="inline text-sky-400 mr-1" />
                申请方式：{p.guide}
              </p>
            </div>
          ))}

          {/* Footer Submit */}
          <div className="sticky bottom-0 flex items-center justify-between gap-3 bg-[#070d1b] pt-4 pb-2 border-t border-white/10">
            {savedNotice ? (
              <span className="inline-flex items-center gap-1.5 text-xs text-emerald-300">
                <CheckCircle size={16} weight="fill" /> 已保存至本地浏览器，正在同步数据
              </span>
            ) : (
              <span className="text-xs text-slate-400">配置和风 Host 与 Key 后将自动默认切换为和风气象模式</span>
            )}
            <button
              type="submit"
              className="rounded-full bg-sky-400 px-5 py-2.5 text-xs font-semibold text-slate-950 transition hover:bg-sky-300 active:scale-[0.98]"
            >
              保存配置
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
