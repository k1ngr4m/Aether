export interface LocationPoint {
  id?: string;
  qweatherId?: string;
  name: string;
  sublabel: string;
  country?: string;
  countryCode?: string;
  admin1?: string;
  latitude: number;
  longitude: number;
  elevation?: number;
  timezone?: string;
  population?: number;
  source?: 'open-meteo' | 'qweather-city' | 'qweather-poi';
}

export interface UnitSettings {
  temp: 'C' | 'F';
  wind: 'kmh' | 'ms' | 'kt';
  pressure: 'hPa' | 'mmHg';
  precip: 'mm' | 'in';
}

export interface ExternalApiKeys {
  openWeatherMap: string;
  mapbox: string;
  qweather: string;
  qweatherHost: string;
  waqi: string;
}

export type SceneOverride =
  | 'auto'
  | 'clear-day'
  | 'golden-hour'
  | 'cloudy'
  | 'rain'
  | 'thunderstorm'
  | 'snow'
  | 'fog'
  | 'clear-night';

export type WeatherMapLayerId =
  | 'radar'
  | 'wind'
  | 'temperature'
  | 'pressure'
  | 'precipitation'
  | 'clouds'
  | 'humidity'
  | 'aqi'
  | 'uv'
  | 'owm_precip'
  | 'owm_clouds'
  | 'owm_temp';

export type MapBaseStyleId = 'dark' | 'satellite' | 'amap';

export type ForecastModelId =
  | 'qweather'
  | 'best_match'
  | 'ecmwf_ifs'
  | 'ecmwf_ifs025'
  | 'ecmwf_aifs025_single'
  | 'gfs_seamless'
  | 'cma_grapes_global'
  | 'icon_seamless'
  | 'jma_seamless'
  | 'gem_seamless';

export interface ForecastModelOption {
  id: ForecastModelId;
  name: string;
  shortName: string;
  agency: string;
  resolution: string;
  horizonDays: number;
  description: string;
  color: string;
  badge?: string;
}

export interface CoreForecastResponse {
  latitude: number;
  longitude: number;
  elevation: number;
  timezone: string;
  timezone_abbreviation: string;
  utc_offset_seconds: number;
  generationtime_ms: number;
  current_units: Record<string, string>;
  current: {
    time: string;
    interval: number;
    temperature_2m: number;
    relative_humidity_2m: number;
    apparent_temperature: number;
    is_day: number;
    precipitation: number;
    rain: number;
    showers: number;
    snowfall: number;
    weather_code: number;
    cloud_cover: number;
    pressure_msl: number;
    surface_pressure: number;
    wind_speed_10m: number;
    wind_direction_10m: number;
    wind_gusts_10m: number;
  };
  minutely_15?: {
    time: string[];
    temperature_2m: (number | null)[];
    relative_humidity_2m: (number | null)[];
    dew_point_2m: (number | null)[];
    apparent_temperature: (number | null)[];
    precipitation: (number | null)[];
    rain: (number | null)[];
    snowfall: (number | null)[];
    visibility: (number | null)[];
    wind_speed_10m: (number | null)[];
    wind_direction_10m: (number | null)[];
    wind_gusts_10m: (number | null)[];
    sunshine_duration: (number | null)[];
    shortwave_radiation: (number | null)[];
    direct_radiation: (number | null)[];
    diffuse_radiation: (number | null)[];
    lightning_potential?: (number | null)[];
    cape?: (number | null)[];
    weather_code: (number | null)[];
    is_day: (number | null)[];
  };
  hourly_units: Record<string, string>;
  hourly: {
    time: string[];
    temperature_2m: (number | null)[];
    relative_humidity_2m: (number | null)[];
    dew_point_2m: (number | null)[];
    apparent_temperature: (number | null)[];
    wet_bulb_temperature_2m: (number | null)[];
    vapour_pressure_deficit: (number | null)[];
    precipitation_probability: (number | null)[];
    precipitation: (number | null)[];
    rain: (number | null)[];
    showers: (number | null)[];
    snowfall: (number | null)[];
    snow_depth: (number | null)[];
    weather_code: (number | null)[];
    pressure_msl: (number | null)[];
    surface_pressure: (number | null)[];
    cloud_cover: (number | null)[];
    cloud_cover_low: (number | null)[];
    cloud_cover_mid: (number | null)[];
    cloud_cover_high: (number | null)[];
    visibility: (number | null)[];
    is_day: (number | null)[];
    wind_speed_10m: (number | null)[];
    wind_speed_80m: (number | null)[];
    wind_speed_120m: (number | null)[];
    wind_speed_180m: (number | null)[];
    wind_direction_10m: (number | null)[];
    wind_direction_80m: (number | null)[];
    wind_direction_120m: (number | null)[];
    wind_direction_180m: (number | null)[];
    wind_gusts_10m: (number | null)[];
    temperature_80m: (number | null)[];
    temperature_120m: (number | null)[];
    temperature_180m: (number | null)[];
    soil_temperature_0cm: (number | null)[];
    soil_temperature_6cm: (number | null)[];
    soil_temperature_18cm: (number | null)[];
    soil_temperature_54cm: (number | null)[];
    soil_moisture_0_to_1cm: (number | null)[];
    soil_moisture_1_to_3cm: (number | null)[];
    soil_moisture_3_to_9cm: (number | null)[];
    soil_moisture_9_to_27cm: (number | null)[];
    soil_moisture_27_to_81cm: (number | null)[];
    uv_index: (number | null)[];
    uv_index_clear_sky: (number | null)[];
    sunshine_duration: (number | null)[];
    shortwave_radiation: (number | null)[];
    direct_radiation: (number | null)[];
    diffuse_radiation: (number | null)[];
    direct_normal_irradiance: (number | null)[];
    global_tilted_irradiance: (number | null)[];
    terrestrial_radiation: (number | null)[];
    evapotranspiration: (number | null)[];
    et0_fao_evapotranspiration: (number | null)[];
    cape: (number | null)[];
    lifted_index: (number | null)[];
    convective_inhibition: (number | null)[];
    freezing_level_height: (number | null)[];
    boundary_layer_height: (number | null)[];
    total_column_integrated_water_vapour: (number | null)[];
  };
  daily_units: Record<string, string>;
  daily: {
    time: string[];
    weather_code: (number | null)[];
    temperature_2m_max: (number | null)[];
    temperature_2m_min: (number | null)[];
    apparent_temperature_max: (number | null)[];
    apparent_temperature_min: (number | null)[];
    sunrise: string[];
    sunset: string[];
    daylight_duration: (number | null)[];
    sunshine_duration: (number | null)[];
    uv_index_max: (number | null)[];
    uv_index_clear_sky_max: (number | null)[];
    rain_sum: (number | null)[];
    showers_sum: (number | null)[];
    snowfall_sum: (number | null)[];
    precipitation_sum: (number | null)[];
    precipitation_hours: (number | null)[];
    precipitation_probability_max: (number | null)[];
    precipitation_probability_mean: (number | null)[];
    precipitation_probability_min: (number | null)[];
    wind_speed_10m_max: (number | null)[];
    wind_gusts_10m_max: (number | null)[];
    wind_direction_10m_dominant: (number | null)[];
    shortwave_radiation_sum: (number | null)[];
    et0_fao_evapotranspiration: (number | null)[];
  };
}

export interface PressureLevelPoint {
  levelHpa: number;
  altitudeM: number | null;
  temperature: number | null;
  relativeHumidity: number | null;
  cloudCover: number | null;
  windSpeed: number | null;
  windDirection: number | null;
}

export interface PressureLevelsResponse {
  time: string[];
  levels: number[];
  hourly: Record<string, (number | null)[]>;
  currentIndex: number;
  currentProfile: PressureLevelPoint[];
}

export interface AirQualityResponse {
  latitude: number;
  longitude: number;
  elevation: number;
  timezone: string;
  current_units?: Record<string, string>;
  current: {
    time: string;
    us_aqi: number | null;
    european_aqi: number | null;
    pm10: number | null;
    pm2_5: number | null;
    carbon_monoxide: number | null;
    carbon_dioxide: number | null;
    nitrogen_dioxide: number | null;
    sulphur_dioxide: number | null;
    ozone: number | null;
    aerosol_optical_depth: number | null;
    dust: number | null;
    uv_index: number | null;
    uv_index_clear_sky: number | null;
    ammonia: number | null;
    methane: number | null;
    alder_pollen: number | null;
    birch_pollen: number | null;
    grass_pollen: number | null;
    mugwort_pollen: number | null;
    olive_pollen: number | null;
    ragweed_pollen: number | null;
  };
  hourly: {
    time: string[];
    us_aqi: (number | null)[];
    european_aqi: (number | null)[];
    pm2_5: (number | null)[];
    pm10: (number | null)[];
    ozone: (number | null)[];
    nitrogen_dioxide: (number | null)[];
    sulphur_dioxide: (number | null)[];
    carbon_monoxide: (number | null)[];
    dust: (number | null)[];
    aerosol_optical_depth: (number | null)[];
  };
}

export interface MarineResponse {
  available: boolean;
  latitude: number;
  longitude: number;
  current?: {
    time: string;
    wave_height: number | null;
    wave_direction: number | null;
    wave_period: number | null;
    wind_wave_height: number | null;
    wind_wave_direction: number | null;
    wind_wave_period: number | null;
    swell_wave_height: number | null;
    swell_wave_direction: number | null;
    swell_wave_period: number | null;
    secondary_swell_wave_height: number | null;
    ocean_current_velocity: number | null;
    ocean_current_direction: number | null;
    sea_surface_temperature: number | null;
    sea_level_height_msl: number | null;
  };
  hourly?: {
    time: string[];
    wave_height: (number | null)[];
    wind_wave_height: (number | null)[];
    swell_wave_height: (number | null)[];
    wave_period: (number | null)[];
    wave_direction: (number | null)[];
    sea_surface_temperature: (number | null)[];
    sea_level_height_msl: (number | null)[];
    ocean_current_velocity: (number | null)[];
  };
  daily?: {
    time: string[];
    wave_height_max: (number | null)[];
    wave_direction_dominant: (number | null)[];
    wave_period_max: (number | null)[];
    wind_wave_height_max: (number | null)[];
    swell_wave_height_max: (number | null)[];
  };
}

export interface FloodResponse {
  available: boolean;
  daily?: {
    time: string[];
    river_discharge: (number | null)[];
    river_discharge_mean: (number | null)[];
    river_discharge_median: (number | null)[];
    river_discharge_max: (number | null)[];
    river_discharge_min: (number | null)[];
    river_discharge_p25: (number | null)[];
    river_discharge_p75: (number | null)[];
  };
}

export interface MultiModelResponse {
  time: string[];
  models: {
    id: string;
    name: string;
    agency: string;
    color: string;
  }[];
  hourly: Record<string, (number | null)[]>;
}

export interface HistoricalComparisonResponse {
  available: boolean;
  yearAgoDates: string[];
  daily?: {
    time: string[];
    temperature_2m_max: (number | null)[];
    temperature_2m_min: (number | null)[];
    precipitation_sum: (number | null)[];
    wind_speed_10m_max: (number | null)[];
  };
}

export interface SpatialGridPoint {
  lat: number;
  lon: number;
  row: number;
  col: number;
  temperature: number;
  windSpeed: number;
  windDir: number;
  u: number;
  v: number;
  pressure: number;
  precipitation: number;
  clouds: number;
  humidity: number;
  uv: number;
  aqi: number | null;
  weatherCode: number;
}

export interface SpatialGridData {
  rows: number;
  cols: number;
  minLat: number;
  maxLat: number;
  minLon: number;
  maxLon: number;
  points: SpatialGridPoint[];
  fetchedAt: number;
}

export interface RainViewerFrame {
  time: number;
  path: string;
  isNowcast?: boolean;
}

export interface RainViewerData {
  host: string;
  radarFrames: RainViewerFrame[];
  satelliteFrames: RainViewerFrame[];
}

export interface FullWeatherBundle {
  location: LocationPoint;
  modelId: ForecastModelId;
  forecast: CoreForecastResponse;
  pressureLevels: PressureLevelsResponse | null;
  airQuality: AirQualityResponse | null;
  marine: MarineResponse | null;
  flood: FloodResponse | null;
  multiModel: MultiModelResponse | null;
  historical: HistoricalComparisonResponse | null;
  fetchedAt: number;
}
