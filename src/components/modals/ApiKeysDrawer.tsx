import React, { useState } from 'react';
import {
  X,
  Key,
  CheckCircle,
  ArrowSquareOut,
  ShieldCheck,
  Sparkle,
} from '@phosphor-icons/react';
import type { ExternalApiKeys } from '../../types/weather';

interface ApiKeysDrawerProps {
  open: boolean;
  apiKeys: ExternalApiKeys;
  onSave: (next: ExternalApiKeys) => void;
  onClose: () => void;
}

const PROVIDERS: {
  field: keyof ExternalApiKeys;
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
    guide: '注册免费账户 → 进入「My API keys」→ 复制默认 Key（免费版每分钟 60 次，足够个人使用；新建 Key 约 10 分钟内生效）。',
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
    field: 'qweather',
    name: '和风天气 QWeather Key',
    badge: '中国官方预警与指数',
    unlocks: '适合国内用户补充中国气象局官方灾害预警、生活指数与实况分钟降水',
    guide: '登录和风天气控制台 → 项目管理 → 创建项目并选择「免费订阅 / Web API」→ 生成 API Key（每日 1,000 次免费请求）。',
    signupUrl: 'https://console.qweather.com/',
    placeholder: '粘贴和风天气 Web API Key',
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

export const ApiKeysDrawer: React.FC<ApiKeysDrawerProps> = ({
  open,
  apiKeys,
  onSave,
  onClose,
}) => {
  const [draft, setDraft] = useState<ExternalApiKeys>(apiKeys);
  const [savedNotice, setSavedNotice] = useState(false);

  if (!open) return null;

  const handleSave = (e: React.FormEvent) => {
    e.preventDefault();
    onSave({
      openWeatherMap: draft.openWeatherMap.trim(),
      mapbox: draft.mapbox.trim(),
      qweather: draft.qweather.trim(),
      waqi: draft.waqi.trim(),
    });
    setSavedNotice(true);
    window.setTimeout(() => setSavedNotice(false), 2200);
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
                <strong className="text-emerald-200">当前零 Key 即可 100% 完整运行：</strong>
                本站核心天气、15 分钟实况、16 日预报、高空探空、5 大模型集合、空气质量与花粉、海洋波浪、河流径流、历史归档、RainViewer 实时雷达、OpenFreeMap 暗夜矢量地图与 ESRI 卫星图均无需任何 Key。下方仅用于解锁额外商业级瓦片或国控预警扩展。
              </div>
            </div>
          </div>

          {PROVIDERS.map((p) => (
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
                <CheckCircle size={16} weight="fill" /> 已保存至本地浏览器
              </span>
            ) : (
              <span className="text-xs text-slate-400">保存后地图台将立即激活对应扩展图层</span>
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
