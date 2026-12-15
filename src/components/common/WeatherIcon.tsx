import React from 'react';
import {
  Sun,
  MoonStars,
  CloudSun,
  Cloud,
  CloudFog,
  CloudRain,
  CloudSnow,
  CloudLightning,
  Drop,
} from '@phosphor-icons/react';
import { getWmoMeta } from '../../utils/weatherMeta';

interface WeatherIconProps {
  code: number | null | undefined;
  isDay?: number | null;
  size?: number;
  className?: string;
}

export const WeatherIcon: React.FC<WeatherIconProps> = ({
  code,
  isDay = 1,
  size = 24,
  className = '',
}) => {
  const meta = getWmoMeta(code, isDay ?? 1);
  const props = { size, weight: 'duotone' as const, className };

  switch (meta.iconKey) {
    case 'sun':
      return <Sun {...props} className={`text-amber-300 ${className}`} />;
    case 'moon':
      return <MoonStars {...props} className={`text-sky-200 ${className}`} />;
    case 'cloud-sun':
      return <CloudSun {...props} className={`text-sky-300 ${className}`} />;
    case 'cloud':
      return <Cloud {...props} className={`text-slate-300 ${className}`} />;
    case 'fog':
      return <CloudFog {...props} className={`text-slate-300 ${className}`} />;
    case 'drizzle':
      return <Drop {...props} className={`text-sky-300 ${className}`} />;
    case 'rain':
    case 'heavy-rain':
      return <CloudRain {...props} className={`text-sky-400 ${className}`} />;
    case 'snow':
    case 'sleet':
      return <CloudSnow {...props} className={`text-cyan-200 ${className}`} />;
    case 'thunder':
      return <CloudLightning {...props} className={`text-amber-400 ${className}`} />;
    default:
      return <Sun {...props} className={`text-amber-300 ${className}`} />;
  }
};
