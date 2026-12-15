import React from 'react';
import { AnimatePresence, motion } from 'motion/react';
import { CheckCircle } from '@phosphor-icons/react';
import type { StreamProgressState, WeatherModuleKey } from '../../services/openMeteo';

interface TransitionLoaderProps {
  progress: StreamProgressState;
}

const MODULE_LABELS: Record<WeatherModuleKey, string> = {
  forecast: '核心实况',
  airQuality: '空气质量',
  pressureLevels: '高空探空',
  multiModel: '五大模式',
  marine: '海洋波浪',
  flood: '河流径流',
  historical: '历史同期',
};

export const TransitionLoader: React.FC<TransitionLoaderProps> = ({ progress }) => {
  const isActive = progress.phase !== 'idle';
  const pct =
    progress.phase === 'core'
      ? 0.24
      : progress.phase === 'streaming'
        ? Math.min(0.96, 0.28 + (progress.completed / Math.max(1, progress.total)) * 0.68)
        : 1;

  const pendingNames = progress.pending
    .filter((k) => k !== 'forecast')
    .slice(0, 3)
    .map((k) => MODULE_LABELS[k])
    .join(' / ');

  return (
    <>
      {/* 1. Top Luminous Liquid Progress Hairline (GPU transform only) */}
      <AnimatePresence>
        {isActive && (
          <motion.div
            key="top-progress-beam"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0, transition: { duration: 0.35 } }}
            className="pointer-events-none fixed top-0 left-0 right-0 z-[60] h-[2.5px] bg-sky-500/10 overflow-hidden"
          >
            <motion.div
              className="h-full origin-left bg-gradient-to-r from-sky-500 via-cyan-300 to-sky-400 shadow-[0_0_18px_rgba(56,189,248,0.95)]"
              initial={{ scaleX: 0.08 }}
              animate={{ scaleX: pct }}
              transition={{ duration: 0.45, ease: [0.32, 0.72, 0, 1] }}
            />
          </motion.div>
        )}
      </AnimatePresence>

      {/* 2. Floating Atmospheric Sync Pill */}
      <AnimatePresence>
        {isActive && (
          <motion.div
            key="sync-pill"
            initial={{ opacity: 0, y: 22, scale: 0.94 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 14, scale: 0.96, transition: { duration: 0.28 } }}
            transition={{ type: 'spring', stiffness: 360, damping: 30 }}
            className="pointer-events-none fixed bottom-6 left-1/2 z-50 -translate-x-1/2"
          >
            <div className="fluid-island flex items-center gap-3 rounded-full px-4 py-2.5 text-xs shadow-[0_20px_50px_rgba(0,0,0,0.75)]">
              {progress.phase === 'core' ? (
                <>
                  {/* Dual-ring orbital radar spinner */}
                  <span className="relative flex h-4 w-4 shrink-0 items-center justify-center">
                    <span className="absolute inset-0 rounded-full border border-sky-400/35" />
                    <span className="h-4 w-4 animate-spin rounded-full border-[1.5px] border-transparent border-t-sky-300 border-r-cyan-400" />
                  </span>
                  <span className="font-medium text-white whitespace-nowrap">
                    正在切换至 <span className="text-sky-300">{progress.targetName}</span>
                  </span>
                  <span className="hidden sm:inline text-slate-400 whitespace-nowrap">
                    · 同步实况与 15 分钟临近预报
                  </span>
                </>
              ) : (
                <>
                  <CheckCircle size={15} weight="fill" className="text-emerald-400 shrink-0" />
                  <span className="font-medium text-emerald-200 whitespace-nowrap">实况已就绪</span>
                  <span className="h-3 w-px bg-white/15" />
                  <span className="text-slate-300 whitespace-nowrap">
                    后台流式补全 {pendingNames || '扩展维度'}
                  </span>
                  <span className="font-mono text-[11px] text-sky-300 tabular-nums">
                    {progress.completed}/{progress.total}
                  </span>
                </>
              )}
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </>
  );
};
