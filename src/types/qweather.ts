/**
 * QWeather (和风天气) Free-Tier API Types
 * Covers: GeoAPI, Weather (v1 + v7 fallback), Minutely Precipitation,
 * Weather Alert, Life Indices, Air Quality v1, Astronomy, Time Machine.
 * Explicitly excludes paid/unrequested APIs: Solar Radiation, Ocean, Tropical Cyclone.
 */

export interface QWeatherConfig {
  apiKey: string; // API Key (X-QW-Api-Key) or JWT token (Authorization: Bearer ...)
  apiHost: string; // Dedicated API Host, e.g. abcxyz.re.qweatherapi.com
}

// 1. GeoAPI
export interface QWeatherGeoLocation {
  name: string;
  id: string;
  lat: string;
  lon: string;
  adm2: string;
  adm1: string;
  country: string;
  tz: string;
  utcOffset: string;
  isDst: string;
  type: string;
  rank: string;
  fxLink?: string;
}

export interface QWeatherPoiItem {
  name: string;
  id: string;
  lat: string;
  lon: string;
  adm2: string;
  adm1: string;
  country: string;
  tz?: string;
  utcOffset?: string;
  type: string;
  rank?: string;
  fxLink?: string;
}

// 2. Weather (Normalized from Weather v1 with automatic v7 fallback)
export interface QWeatherNowData {
  sourceVersion: 'v1' | 'v7';
  obsTime: string;
  temp: number;
  feelsLike: number;
  conditionText: string;
  conditionCode: string;
  humidity: number; // 0-100 (%)
  windDegree: number;
  windDir: string;
  windSpeedKmh: number;
  windScale: string;
  windGustKmh: number | null;
  precipMm: number;
  pressureHpa: number;
  visibilityKm: number | null;
  cloudCover: number | null; // 0-100 (%)
  dewPoint: number | null;
  uvIndex: number | null;
}

export interface QWeatherHourlyPoint {
  fxTime: string;
  temp: number;
  feelsLike: number | null;
  conditionText: string;
  conditionCode: string;
  windDegree: number;
  windDir: string;
  windScale: string;
  windSpeedKmh: number;
  humidity: number; // 0-100 (%)
  pop: number | null; // 0-100 (%)
  precipMm: number;
  pressureHpa: number;
  cloudCover: number | null; // 0-100 (%)
  dewPoint: number | null;
  uvIndex: number | null;
}

export interface QWeatherDailyPoint {
  fxDate: string;
  tempMax: number;
  tempMin: number;
  textDay: string;
  iconDay: string;
  textNight: string;
  iconNight: string;
  windDirDay: string;
  windScaleDay: string;
  windSpeedDayKmh: number | null;
  humidity: number | null;
  precipMm: number | null;
  pop: number | null;
  pressureHpa: number | null;
  uvIndex: number | null;
  sunrise?: string;
  sunset?: string;
  moonrise?: string;
  moonset?: string;
  moonPhase?: string;
}

// 3. Minutely Precipitation (v7/minutely/5m)
export interface QWeatherMinutelyPoint {
  fxTime: string;
  precip: number; // mm per 5 min
  type: 'rain' | 'snow' | string;
}

export interface QWeatherMinutelyData {
  updateTime: string;
  summary: string;
  fxLink?: string;
  minutely: QWeatherMinutelyPoint[];
}

// 4. Weather Alert (weatheralert/v1/current/{lat}/{lon})
export interface QWeatherAlertColor {
  code: string; // white, blue, green, yellow, orange, red, black
  red: number;
  green: number;
  blue: number;
  alpha: number;
}

export interface QWeatherAlertItem {
  id: string;
  senderName: string;
  issuedTime: string;
  messageType?: {
    code: string;
    supersedes?: string[];
  };
  eventType: {
    name: string;
    code: string;
  };
  urgency?: string | null;
  severity?: string | null;
  certainty?: string | null;
  icon?: string;
  color?: QWeatherAlertColor;
  effectiveTime?: string;
  onsetTime?: string;
  expireTime?: string;
  headline: string;
  description: string;
  criteria?: string;
  instruction?: string;
}

export interface QWeatherAlertsData {
  zeroResult: boolean;
  alerts: QWeatherAlertItem[];
  attributions?: string[];
}

// 5. Weather Life Indices (v7/indices/1d or 3d)
export interface QWeatherIndexItem {
  date: string;
  type: string;
  name: string;
  level: string;
  category: string;
  text: string;
}

export interface QWeatherIndicesData {
  updateTime: string;
  days: '1d' | '3d';
  daily: QWeatherIndexItem[];
}

// 6. Air Quality v1 (current, hourly, daily)
export interface QWeatherAqiColor {
  red: number;
  green: number;
  blue: number;
  alpha: number;
}

export interface QWeatherAqiIndex {
  code: string; // cn-mee, qaqi, us-epa, eu-eea, etc.
  name: string;
  aqi: number;
  aqiDisplay: string;
  level?: string;
  category: string;
  color?: QWeatherAqiColor;
  primaryPollutant?: {
    code: string;
    name: string;
    fullName?: string;
  } | null;
  health?: {
    effect?: string;
    advice?: {
      generalPopulation?: string;
      sensitivePopulation?: string;
    };
  };
}

export interface QWeatherAqiPollutant {
  code: string;
  name: string;
  fullName?: string;
  concentration: {
    value: number;
    unit: string;
  };
}

export interface QWeatherAqiStation {
  id: string;
  name: string;
}

export interface QWeatherAirCurrentData {
  indexes: QWeatherAqiIndex[];
  pollutants: QWeatherAqiPollutant[];
  stations: QWeatherAqiStation[];
}

export interface QWeatherAirHourlyPoint {
  forecastTime: string;
  indexes: QWeatherAqiIndex[];
  pollutants: QWeatherAqiPollutant[];
}

export interface QWeatherAirDailyPoint {
  forecastStartTime: string;
  forecastEndTime: string;
  indexes: QWeatherAqiIndex[];
  pollutants: QWeatherAqiPollutant[];
}

export interface QWeatherAirQualityBundle {
  current: QWeatherAirCurrentData | null;
  hourly: QWeatherAirHourlyPoint[];
  daily: QWeatherAirDailyPoint[];
}

// 7. Astronomy (sun, moon, solar-elevation-angle)
export interface QWeatherMoonPhasePoint {
  fxTime: string;
  value: string;
  name: string;
  illumination: string;
  icon: string;
}

export interface QWeatherSolarAngleData {
  solarElevationAngle: number;
  solarAzimuthAngle: number;
  solarHour: string;
  hourAngle: number;
}

export interface QWeatherAstronomyData {
  date: string;
  sunrise?: string;
  sunset?: string;
  moonrise?: string;
  moonset?: string;
  moonPhase: QWeatherMoonPhasePoint[];
  solarAngle: QWeatherSolarAngleData | null;
}

// 8. Time Machine (v7/historical/weather — past 1 to 10 days, requires LocationID)
export interface QWeatherHistoricalDaily {
  date: string;
  sunrise?: string;
  sunset?: string;
  moonrise?: string;
  moonset?: string;
  moonPhase?: string;
  tempMax: string;
  tempMin: string;
  humidity: string;
  precip: string;
  pressure: string;
}

export interface QWeatherHistoricalHourly {
  time: string;
  temp: string;
  icon: string;
  text: string;
  precip: string;
  wind360: string;
  windDir: string;
  windScale: string;
  windSpeed: string;
  humidity: string;
  pressure: string;
}

export interface QWeatherTimeMachineData {
  date: string;
  locationId: string;
  weatherDaily: QWeatherHistoricalDaily | null;
  weatherHourly: QWeatherHistoricalHourly[];
}

// Aggregated QWeather Data State for the active location
export interface QWeatherLocationData {
  coordKey: string;
  geoLocation: QWeatherGeoLocation | null;
  now: QWeatherNowData | null;
  hourly: QWeatherHourlyPoint[];
  daily: QWeatherDailyPoint[];
  minutely: QWeatherMinutelyData | null;
  alerts: QWeatherAlertsData | null;
  indices: QWeatherIndicesData | null;
  airQuality: QWeatherAirQualityBundle | null;
  astronomy: QWeatherAstronomyData | null;
  nearbyPois: QWeatherPoiItem[];
  fetchedModules: {
    core: boolean;
    forecast: boolean;
    airQuality: boolean;
    astronomy: boolean;
    poi: boolean;
  };
  error?: string | null;
  fetchedAt: number;
}
