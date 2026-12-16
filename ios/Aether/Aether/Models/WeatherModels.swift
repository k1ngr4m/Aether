import Foundation

// MARK: - Location & Preferences

public struct LocationPoint: Codable, Hashable, Identifiable, Sendable {
    public var id: String
    public var qweatherId: String?
    public var name: String
    public var sublabel: String
    public var country: String?
    public var countryCode: String?
    public var admin1: String?
    public var latitude: Double
    public var longitude: Double
    public var elevation: Double?
    public var timezone: String?
    public var population: Int?
    public var source: String? // "open-meteo" | "qweather-city" | "qweather-poi"

    public init(
        id: String? = nil,
        qweatherId: String? = nil,
        name: String,
        sublabel: String,
        country: String? = nil,
        countryCode: String? = nil,
        admin1: String? = nil,
        latitude: Double,
        longitude: Double,
        elevation: Double? = nil,
        timezone: String? = nil,
        population: Int? = nil,
        source: String? = nil
    ) {
        self.id = id ?? String(format: "%.4f,%.4f", latitude, longitude)
        self.qweatherId = qweatherId
        self.name = name
        self.sublabel = sublabel
        self.country = country
        self.countryCode = countryCode
        self.admin1 = admin1
        self.latitude = latitude
        self.longitude = longitude
        self.elevation = elevation
        self.timezone = timezone
        self.population = population
        self.source = source
    }

    public var isPlaceholder: Bool {
        name.hasPrefix("坐标 ") ||
        sublabel == "正在解析地名与高程..." ||
        sublabel == "自定义坐标观测点"
    }

    public func isSameCoords(as other: LocationPoint, tolerance: Double = 0.002) -> Bool {
        abs(latitude - other.latitude) < tolerance && abs(longitude - other.longitude) < tolerance
    }
}

public enum TempUnit: String, Codable, CaseIterable, Sendable {
    case celsius = "C"
    case fahrenheit = "F"
    public var symbol: String { self == .celsius ? "°C" : "°F" }
}

public enum WindUnit: String, Codable, CaseIterable, Sendable {
    case kmh = "kmh"
    case ms = "ms"
    case kt = "kt"
    public var label: String {
        switch self {
        case .kmh: return "km/h"
        case .ms: return "m/s"
        case .kt: return "kt"
        }
    }
}

public enum PressureUnit: String, Codable, CaseIterable, Sendable {
    case hPa = "hPa"
    case mmHg = "mmHg"
    public var label: String { rawValue }
}

public enum PrecipUnit: String, Codable, CaseIterable, Sendable {
    case mm = "mm"
    case inch = "in"
    public var label: String { rawValue }
}

public struct UnitSettings: Codable, Equatable, Sendable {
    public var temp: TempUnit = .celsius
    public var wind: WindUnit = .kmh
    public var pressure: PressureUnit = .hPa
    public var precip: PrecipUnit = .mm

    public init(temp: TempUnit = .celsius, wind: WindUnit = .kmh, pressure: PressureUnit = .hPa, precip: PrecipUnit = .mm) {
        self.temp = temp
        self.wind = wind
        self.pressure = pressure
        self.precip = precip
    }
}

public struct ExternalApiKeys: Codable, Equatable, Sendable {
    public var openWeatherMap: String = ""
    public var mapbox: String = ""
    public var qweather: String = ""
    public var qweatherHost: String = ""
    public var waqi: String = ""

    public init(
        openWeatherMap: String = "",
        mapbox: String = "",
        qweather: String = "",
        qweatherHost: String = "",
        waqi: String = ""
    ) {
        self.openWeatherMap = openWeatherMap
        self.mapbox = mapbox
        self.qweather = qweather
        self.qweatherHost = qweatherHost
        self.waqi = waqi
    }

    public var hasAnyKey: Bool {
        !openWeatherMap.trimmingCharacters(in: .whitespacesAndNewlines).isEmpty ||
        !mapbox.trimmingCharacters(in: .whitespacesAndNewlines).isEmpty ||
        !waqi.trimmingCharacters(in: .whitespacesAndNewlines).isEmpty ||
        QWeatherConfig(apiKey: qweather, apiHost: qweatherHost).isConfigured
    }
}

// MARK: - Scene & Map Enums

public enum SkySceneType: String, Codable, CaseIterable, Sendable, Identifiable {
    case clearDay = "clear-day"
    case goldenHour = "golden-hour"
    case cloudy = "cloudy"
    case rain = "rain"
    case thunderstorm = "thunderstorm"
    case snow = "snow"
    case fog = "fog"
    case clearNight = "clear-night"

    public var id: String { rawValue }
}

public enum SceneOverride: String, Codable, CaseIterable, Sendable, Identifiable {
    case auto = "auto"
    case clearDay = "clear-day"
    case goldenHour = "golden-hour"
    case cloudy = "cloudy"
    case rain = "rain"
    case thunderstorm = "thunderstorm"
    case snow = "snow"
    case fog = "fog"
    case clearNight = "clear-night"

    public var id: String { rawValue }

    public var labelZh: String {
        switch self {
        case .auto: return "跟随实况"
        case .clearDay: return "晴空"
        case .goldenHour: return "暮光"
        case .cloudy: return "厚云"
        case .rain: return "降雨"
        case .thunderstorm: return "雷暴"
        case .snow: return "降雪"
        case .fog: return "浓雾"
        case .clearNight: return "星夜"
        }
    }

    public var explicitScene: SkySceneType? {
        SkySceneType(rawValue: rawValue)
    }
}

public enum WeatherMapLayerId: String, Codable, CaseIterable, Sendable, Identifiable {
    case radar
    case wind
    case temperature
    case pressure
    case precipitation
    case clouds
    case humidity
    case aqi
    case uv
    case owmPrecip = "owm_precip"
    case owmClouds = "owm_clouds"
    case owmTemp = "owm_temp"

    public var id: String { rawValue }

    public var isOWMLayer: Bool {
        switch self {
        case .owmPrecip, .owmClouds, .owmTemp: return true
        default: return false
        }
    }

    public var shortLabel: String {
        switch self {
        case .radar: return "雷达"
        case .wind: return "风场"
        case .temperature: return "气温"
        case .pressure: return "等压线"
        case .precipitation: return "降水"
        case .clouds: return "云量"
        case .humidity: return "湿度"
        case .aqi: return "AQI"
        case .uv: return "紫外线"
        case .owmPrecip: return "OWM降水"
        case .owmClouds: return "OWM云图"
        case .owmTemp: return "OWM温度"
        }
    }

    public var sfSymbol: String {
        switch self {
        case .radar: return "dot.radiowaves.left.and.right"
        case .wind: return "wind"
        case .temperature: return "thermometer.medium"
        case .pressure: return "gauge.with.dots.needle.50percent"
        case .precipitation: return "cloud.rain.fill"
        case .clouds: return "cloud.fill"
        case .humidity: return "humidity.fill"
        case .aqi: return "aqi.medium"
        case .uv: return "sun.max.fill"
        case .owmPrecip: return "cloud.heavyrain.fill"
        case .owmClouds: return "smoke.fill"
        case .owmTemp: return "flame.fill"
        }
    }
}

public enum MapBaseStyleId: String, Codable, CaseIterable, Sendable, Identifiable {
    case dark
    case satellite
    case hybrid

    public var id: String { rawValue }
    public var label: String {
        switch self {
        case .dark: return "暗夜矢量"
        case .satellite: return "高清卫星"
        case .hybrid: return "混合地名"
        }
    }
}

public enum ForecastModelId: String, Codable, CaseIterable, Sendable, Identifiable {
    case qweather = "qweather"
    case bestMatch = "best_match"
    case ecmwfIfs = "ecmwf_ifs"
    case ecmwfIfs025 = "ecmwf_ifs025"
    case ecmwfAifs = "ecmwf_aifs025_single"
    case gfsSeamless = "gfs_seamless"
    case cmaGrapes = "cma_grapes_global"
    case iconSeamless = "icon_seamless"
    case jmaSeamless = "jma_seamless"
    case gemSeamless = "gem_seamless"

    public var id: String { rawValue }
}

public struct ForecastModelOption: Identifiable, Hashable, Sendable {
    public let id: ForecastModelId
    public let name: String
    public let shortName: String
    public let agency: String
    public let resolution: String
    public let horizonDays: Int
    public let description: String
    public let hexColor: String
    public let badge: String?
}

// MARK: - Open-Meteo API Models

public struct CoreForecastResponse: Codable, Sendable {
    public let latitude: Double
    public let longitude: Double
    public let elevation: Double?
    public let timezone: String?
    public let timezoneAbbreviation: String?
    public let utcOffsetSeconds: Int?
    public let generationtimeMs: Double?
    public let currentUnits: [String: String]?
    public let current: CurrentBlock
    public let minutely15: Minutely15Block?
    public let hourlyUnits: [String: String]?
    public let hourly: HourlyBlock
    public let dailyUnits: [String: String]?
    public let daily: DailyBlock

    enum CodingKeys: String, CodingKey {
        case latitude, longitude, elevation, timezone, current, hourly, daily
        case timezoneAbbreviation = "timezone_abbreviation"
        case utcOffsetSeconds = "utc_offset_seconds"
        case generationtimeMs = "generationtime_ms"
        case currentUnits = "current_units"
        case minutely15 = "minutely_15"
        case hourlyUnits = "hourly_units"
        case dailyUnits = "daily_units"
    }

    public struct CurrentBlock: Codable, Sendable {
        public let time: String
        public let interval: Int?
        public let temperature2m: Double
        public let relativeHumidity2m: Double
        public let apparentTemperature: Double
        public let isDay: Int
        public let precipitation: Double
        public let rain: Double
        public let showers: Double
        public let snowfall: Double
        public let weatherCode: Int
        public let cloudCover: Double
        public let pressureMsl: Double
        public let surfacePressure: Double
        public let windSpeed10m: Double
        public let windDirection10m: Double
        public let windGusts10m: Double

        enum CodingKeys: String, CodingKey {
            case time, interval, precipitation, rain, showers, snowfall
            case temperature2m = "temperature_2m"
            case relativeHumidity2m = "relative_humidity_2m"
            case apparentTemperature = "apparent_temperature"
            case isDay = "is_day"
            case weatherCode = "weather_code"
            case cloudCover = "cloud_cover"
            case pressureMsl = "pressure_msl"
            case surfacePressure = "surface_pressure"
            case windSpeed10m = "wind_speed_10m"
            case windDirection10m = "wind_direction_10m"
            case windGusts10m = "wind_gusts_10m"
        }
    }

    public struct Minutely15Block: Codable, Sendable {
        public let time: [String]
        public let temperature2m: [Double?]?
        public let relativeHumidity2m: [Double?]?
        public let dewPoint2m: [Double?]?
        public let apparentTemperature: [Double?]?
        public let precipitation: [Double?]?
        public let rain: [Double?]?
        public let snowfall: [Double?]?
        public let visibility: [Double?]?
        public let windSpeed10m: [Double?]?
        public let windDirection10m: [Double?]?
        public let windGusts10m: [Double?]?
        public let sunshineDuration: [Double?]?
        public let shortwaveRadiation: [Double?]?
        public let directRadiation: [Double?]?
        public let diffuseRadiation: [Double?]?
        public let lightningPotential: [Double?]?
        public let cape: [Double?]?
        public let weatherCode: [Int?]?
        public let isDay: [Int?]?

        enum CodingKeys: String, CodingKey {
            case time, precipitation, rain, snowfall, visibility, cape
            case temperature2m = "temperature_2m"
            case relativeHumidity2m = "relative_humidity_2m"
            case dewPoint2m = "dew_point_2m"
            case apparentTemperature = "apparent_temperature"
            case windSpeed10m = "wind_speed_10m"
            case windDirection10m = "wind_direction_10m"
            case windGusts10m = "wind_gusts_10m"
            case sunshineDuration = "sunshine_duration"
            case shortwaveRadiation = "shortwave_radiation"
            case directRadiation = "direct_radiation"
            case diffuseRadiation = "diffuse_radiation"
            case lightningPotential = "lightning_potential"
            case weatherCode = "weather_code"
            case isDay = "is_day"
        }
    }

    public struct HourlyBlock: Codable, Sendable {
        public let time: [String]
        public let temperature2m: [Double?]
        public let relativeHumidity2m: [Double?]?
        public let dewPoint2m: [Double?]?
        public let apparentTemperature: [Double?]?
        public let wetBulbTemperature2m: [Double?]?
        public let vapourPressureDeficit: [Double?]?
        public let precipitationProbability: [Double?]?
        public let precipitation: [Double?]?
        public let rain: [Double?]?
        public let showers: [Double?]?
        public let snowfall: [Double?]?
        public let snowDepth: [Double?]?
        public let weatherCode: [Int?]?
        public let pressureMsl: [Double?]?
        public let surfacePressure: [Double?]?
        public let cloudCover: [Double?]?
        public let cloudCoverLow: [Double?]?
        public let cloudCoverMid: [Double?]?
        public let cloudCoverHigh: [Double?]?
        public let visibility: [Double?]?
        public let isDay: [Int?]?
        public let windSpeed10m: [Double?]?
        public let windSpeed80m: [Double?]?
        public let windSpeed120m: [Double?]?
        public let windSpeed180m: [Double?]?
        public let windDirection10m: [Double?]?
        public let windDirection80m: [Double?]?
        public let windDirection120m: [Double?]?
        public let windDirection180m: [Double?]?
        public let windGusts10m: [Double?]?
        public let temperature80m: [Double?]?
        public let temperature120m: [Double?]?
        public let temperature180m: [Double?]?
        public let soilTemperature0cm: [Double?]?
        public let soilTemperature6cm: [Double?]?
        public let soilTemperature18cm: [Double?]?
        public let soilTemperature54cm: [Double?]?
        public let soilMoisture0To1cm: [Double?]?
        public let soilMoisture1To3cm: [Double?]?
        public let soilMoisture3To9cm: [Double?]?
        public let soilMoisture9To27cm: [Double?]?
        public let soilMoisture27To81cm: [Double?]?
        public let uvIndex: [Double?]?
        public let uvIndexClearSky: [Double?]?
        public let sunshineDuration: [Double?]?
        public let shortwaveRadiation: [Double?]?
        public let directRadiation: [Double?]?
        public let diffuseRadiation: [Double?]?
        public let directNormalIrradiance: [Double?]?
        public let globalTiltedIrradiance: [Double?]?
        public let terrestrialRadiation: [Double?]?
        public let evapotranspiration: [Double?]?
        public let et0FaoEvapotranspiration: [Double?]?
        public let cape: [Double?]?
        public let liftedIndex: [Double?]?
        public let convectiveInhibition: [Double?]?
        public let freezingLevelHeight: [Double?]?
        public let boundaryLayerHeight: [Double?]?
        public let totalColumnIntegratedWaterVapour: [Double?]?

        enum CodingKeys: String, CodingKey {
            case time, precipitation, rain, showers, snowfall, visibility, cape, evapotranspiration
            case temperature2m = "temperature_2m"
            case relativeHumidity2m = "relative_humidity_2m"
            case dewPoint2m = "dew_point_2m"
            case apparentTemperature = "apparent_temperature"
            case wetBulbTemperature2m = "wet_bulb_temperature_2m"
            case vapourPressureDeficit = "vapour_pressure_deficit"
            case precipitationProbability = "precipitation_probability"
            case snowDepth = "snow_depth"
            case weatherCode = "weather_code"
            case pressureMsl = "pressure_msl"
            case surfacePressure = "surface_pressure"
            case cloudCover = "cloud_cover"
            case cloudCoverLow = "cloud_cover_low"
            case cloudCoverMid = "cloud_cover_mid"
            case cloudCoverHigh = "cloud_cover_high"
            case isDay = "is_day"
            case windSpeed10m = "wind_speed_10m"
            case windSpeed80m = "wind_speed_80m"
            case windSpeed120m = "wind_speed_120m"
            case windSpeed180m = "wind_speed_180m"
            case windDirection10m = "wind_direction_10m"
            case windDirection80m = "wind_direction_80m"
            case windDirection120m = "wind_direction_120m"
            case windDirection180m = "wind_direction_180m"
            case windGusts10m = "wind_gusts_10m"
            case temperature80m = "temperature_80m"
            case temperature120m = "temperature_120m"
            case temperature180m = "temperature_180m"
            case soilTemperature0cm = "soil_temperature_0cm"
            case soilTemperature6cm = "soil_temperature_6cm"
            case soilTemperature18cm = "soil_temperature_18cm"
            case soilTemperature54cm = "soil_temperature_54cm"
            case soilMoisture0To1cm = "soil_moisture_0_to_1cm"
            case soilMoisture1To3cm = "soil_moisture_1_to_3cm"
            case soilMoisture3To9cm = "soil_moisture_3_to_9cm"
            case soilMoisture9To27cm = "soil_moisture_9_to_27cm"
            case soilMoisture27To81cm = "soil_moisture_27_to_81cm"
            case uvIndex = "uv_index"
            case uvIndexClearSky = "uv_index_clear_sky"
            case sunshineDuration = "sunshine_duration"
            case shortwaveRadiation = "shortwave_radiation"
            case directRadiation = "direct_radiation"
            case diffuseRadiation = "diffuse_radiation"
            case directNormalIrradiance = "direct_normal_irradiance"
            case globalTiltedIrradiance = "global_tilted_irradiance"
            case terrestrialRadiation = "terrestrial_radiation"
            case et0FaoEvapotranspiration = "et0_fao_evapotranspiration"
            case liftedIndex = "lifted_index"
            case convectiveInhibition = "convective_inhibition"
            case freezingLevelHeight = "freezing_level_height"
            case boundaryLayerHeight = "boundary_layer_height"
            case totalColumnIntegratedWaterVapour = "total_column_integrated_water_vapour"
        }
    }

    public struct DailyBlock: Codable, Sendable {
        public let time: [String]
        public let weatherCode: [Int?]?
        public let temperature2mMax: [Double?]?
        public let temperature2mMin: [Double?]?
        public let apparentTemperatureMax: [Double?]?
        public let apparentTemperatureMin: [Double?]?
        public let sunrise: [String]?
        public let sunset: [String]?
        public let daylightDuration: [Double?]?
        public let sunshineDuration: [Double?]?
        public let uvIndexMax: [Double?]?
        public let uvIndexClearSkyMax: [Double?]?
        public let rainSum: [Double?]?
        public let showersSum: [Double?]?
        public let snowfallSum: [Double?]?
        public let precipitationSum: [Double?]?
        public let precipitationHours: [Double?]?
        public let precipitationProbabilityMax: [Double?]?
        public let precipitationProbabilityMean: [Double?]?
        public let precipitationProbabilityMin: [Double?]?
        public let windSpeed10mMax: [Double?]?
        public let windGusts10mMax: [Double?]?
        public let windDirection10mDominant: [Double?]?
        public let shortwaveRadiationSum: [Double?]?
        public let et0FaoEvapotranspiration: [Double?]?

        enum CodingKeys: String, CodingKey {
            case time, sunrise, sunset
            case weatherCode = "weather_code"
            case temperature2mMax = "temperature_2m_max"
            case temperature2mMin = "temperature_2m_min"
            case apparentTemperatureMax = "apparent_temperature_max"
            case apparentTemperatureMin = "apparent_temperature_min"
            case daylightDuration = "daylight_duration"
            case sunshineDuration = "sunshine_duration"
            case uvIndexMax = "uv_index_max"
            case uvIndexClearSkyMax = "uv_index_clear_sky_max"
            case rainSum = "rain_sum"
            case showersSum = "showers_sum"
            case snowfallSum = "snowfall_sum"
            case precipitationSum = "precipitation_sum"
            case precipitationHours = "precipitation_hours"
            case precipitationProbabilityMax = "precipitation_probability_max"
            case precipitationProbabilityMean = "precipitation_probability_mean"
            case precipitationProbabilityMin = "precipitation_probability_min"
            case windSpeed10mMax = "wind_speed_10m_max"
            case windGusts10mMax = "wind_gusts_10m_max"
            case windDirection10mDominant = "wind_direction_10m_dominant"
            case shortwaveRadiationSum = "shortwave_radiation_sum"
            case et0FaoEvapotranspiration = "et0_fao_evapotranspiration"
        }
    }
}

public struct PressureLevelPoint: Codable, Identifiable, Sendable {
    public var id: Int { levelHpa }
    public let levelHpa: Int
    public let altitudeM: Double?
    public let temperature: Double?
    public let relativeHumidity: Double?
    public let cloudCover: Double?
    public let windSpeed: Double?
    public let windDirection: Double?
}

public struct PressureLevelsResponse: Codable, Sendable {
    public let time: [String]
    public let levels: [Int]
    public let hourly: [String: [Double?]]
    public let currentIndex: Int
    public let currentProfile: [PressureLevelPoint]

    public func profile(offsetHours: Int) -> [PressureLevelPoint] {
        guard !time.isEmpty else { return currentProfile }
        let idx = min(max(0, currentIndex + offsetHours), time.count - 1)
        return levels.map { lvl in
            PressureLevelPoint(
                levelHpa: lvl,
                altitudeM: hourly["geopotential_height_\(lvl)hPa"]?[safe: idx] ?? nil,
                temperature: hourly["temperature_\(lvl)hPa"]?[safe: idx] ?? nil,
                relativeHumidity: hourly["relative_humidity_\(lvl)hPa"]?[safe: idx] ?? nil,
                cloudCover: hourly["cloud_cover_\(lvl)hPa"]?[safe: idx] ?? nil,
                windSpeed: hourly["wind_speed_\(lvl)hPa"]?[safe: idx] ?? nil,
                windDirection: hourly["wind_direction_\(lvl)hPa"]?[safe: idx] ?? nil
            )
        }
    }
}

public struct AirQualityResponse: Codable, Sendable {
    public let latitude: Double
    public let longitude: Double
    public let elevation: Double?
    public let timezone: String?
    public let current: CurrentAQ
    public let hourly: HourlyAQ

    public struct CurrentAQ: Codable, Sendable {
        public let time: String?
        public let usAqi: Double?
        public let europeanAqi: Double?
        public let pm10: Double?
        public let pm25: Double?
        public let carbonMonoxide: Double?
        public let carbonDioxide: Double?
        public let nitrogenDioxide: Double?
        public let sulphurDioxide: Double?
        public let ozone: Double?
        public let aerosolOpticalDepth: Double?
        public let dust: Double?
        public let uvIndex: Double?
        public let uvIndexClearSky: Double?
        public let ammonia: Double?
        public let methane: Double?
        public let alderPollen: Double?
        public let birchPollen: Double?
        public let grassPollen: Double?
        public let mugwortPollen: Double?
        public let olivePollen: Double?
        public let ragweedPollen: Double?

        enum CodingKeys: String, CodingKey {
            case time, pm10, ozone, dust, ammonia, methane
            case usAqi = "us_aqi"
            case europeanAqi = "european_aqi"
            case pm25 = "pm2_5"
            case carbonMonoxide = "carbon_monoxide"
            case carbonDioxide = "carbon_dioxide"
            case nitrogenDioxide = "nitrogen_dioxide"
            case sulphurDioxide = "sulphur_dioxide"
            case aerosolOpticalDepth = "aerosol_optical_depth"
            case uvIndex = "uv_index"
            case uvIndexClearSky = "uv_index_clear_sky"
            case alderPollen = "alder_pollen"
            case birchPollen = "birch_pollen"
            case grassPollen = "grass_pollen"
            case mugwortPollen = "mugwort_pollen"
            case olivePollen = "olive_pollen"
            case ragweedPollen = "ragweed_pollen"
        }
    }

    public struct HourlyAQ: Codable, Sendable {
        public let time: [String]
        public let usAqi: [Double?]?
        public let europeanAqi: [Double?]?
        public let pm25: [Double?]?
        public let pm10: [Double?]?
        public let ozone: [Double?]?
        public let nitrogenDioxide: [Double?]?
        public let sulphurDioxide: [Double?]?
        public let carbonMonoxide: [Double?]?
        public let dust: [Double?]?
        public let aerosolOpticalDepth: [Double?]?

        enum CodingKeys: String, CodingKey {
            case time, pm10, ozone, dust
            case usAqi = "us_aqi"
            case europeanAqi = "european_aqi"
            case pm25 = "pm2_5"
            case nitrogenDioxide = "nitrogen_dioxide"
            case sulphurDioxide = "sulphur_dioxide"
            case carbonMonoxide = "carbon_monoxide"
            case aerosolOpticalDepth = "aerosol_optical_depth"
        }
    }
}

public struct MarineResponse: Codable, Sendable {
    public let available: Bool
    public let latitude: Double
    public let longitude: Double
    public let current: CurrentMarine?
    public let hourly: HourlyMarine?
    public let daily: DailyMarine?

    public struct CurrentMarine: Codable, Sendable {
        public let time: String?
        public let waveHeight: Double?
        public let waveDirection: Double?
        public let wavePeriod: Double?
        public let windWaveHeight: Double?
        public let windWaveDirection: Double?
        public let windWavePeriod: Double?
        public let swellWaveHeight: Double?
        public let swellWaveDirection: Double?
        public let swellWavePeriod: Double?
        public let secondarySwellWaveHeight: Double?
        public let oceanCurrentVelocity: Double?
        public let oceanCurrentDirection: Double?
        public let seaSurfaceTemperature: Double?
        public let seaLevelHeightMsl: Double?

        enum CodingKeys: String, CodingKey {
            case time
            case waveHeight = "wave_height"
            case waveDirection = "wave_direction"
            case wavePeriod = "wave_period"
            case windWaveHeight = "wind_wave_height"
            case windWaveDirection = "wind_wave_direction"
            case windWavePeriod = "wind_wave_period"
            case swellWaveHeight = "swell_wave_height"
            case swellWaveDirection = "swell_wave_direction"
            case swellWavePeriod = "swell_wave_period"
            case secondarySwellWaveHeight = "secondary_swell_wave_height"
            case oceanCurrentVelocity = "ocean_current_velocity"
            case oceanCurrentDirection = "ocean_current_direction"
            case seaSurfaceTemperature = "sea_surface_temperature"
            case seaLevelHeightMsl = "sea_level_height_msl"
        }
    }

    public struct HourlyMarine: Codable, Sendable {
        public let time: [String]
        public let waveHeight: [Double?]?
        public let windWaveHeight: [Double?]?
        public let swellWaveHeight: [Double?]?
        public let wavePeriod: [Double?]?
        public let waveDirection: [Double?]?
        public let seaSurfaceTemperature: [Double?]?
        public let seaLevelHeightMsl: [Double?]?
        public let oceanCurrentVelocity: [Double?]?

        enum CodingKeys: String, CodingKey {
            case time
            case waveHeight = "wave_height"
            case windWaveHeight = "wind_wave_height"
            case swellWaveHeight = "swell_wave_height"
            case wavePeriod = "wave_period"
            case waveDirection = "wave_direction"
            case seaSurfaceTemperature = "sea_surface_temperature"
            case seaLevelHeightMsl = "sea_level_height_msl"
            case oceanCurrentVelocity = "ocean_current_velocity"
        }
    }

    public struct DailyMarine: Codable, Sendable {
        public let time: [String]
        public let waveHeightMax: [Double?]?
        public let waveDirectionDominant: [Double?]?
        public let wavePeriodMax: [Double?]?
        public let windWaveHeightMax: [Double?]?
        public let swellWaveHeightMax: [Double?]?

        enum CodingKeys: String, CodingKey {
            case time
            case waveHeightMax = "wave_height_max"
            case waveDirectionDominant = "wave_direction_dominant"
            case wavePeriodMax = "wave_period_max"
            case windWaveHeightMax = "wind_wave_height_max"
            case swellWaveHeightMax = "swell_wave_height_max"
        }
    }
}

public struct FloodResponse: Codable, Sendable {
    public let available: Bool
    public let daily: DailyFlood?

    public struct DailyFlood: Codable, Sendable {
        public let time: [String]
        public let riverDischarge: [Double?]?
        public let riverDischargeMean: [Double?]?
        public let riverDischargeMedian: [Double?]?
        public let riverDischargeMax: [Double?]?
        public let riverDischargeMin: [Double?]?
        public let riverDischargeP25: [Double?]?
        public let riverDischargeP75: [Double?]?

        enum CodingKeys: String, CodingKey {
            case time
            case riverDischarge = "river_discharge"
            case riverDischargeMean = "river_discharge_mean"
            case riverDischargeMedian = "river_discharge_median"
            case riverDischargeMax = "river_discharge_max"
            case riverDischargeMin = "river_discharge_min"
            case riverDischargeP25 = "river_discharge_p25"
            case riverDischargeP75 = "river_discharge_p75"
        }
    }
}

public struct NWPModelMeta: Codable, Identifiable, Hashable, Sendable {
    public let id: String
    public let name: String
    public let agency: String
    public let hexColor: String
}

public struct MultiModelResponse: Codable, Sendable {
    public let time: [String]
    public let models: [NWPModelMeta]
    public let hourly: [String: [Double?]]
}

public struct HistoricalComparisonResponse: Codable, Sendable {
    public let available: Bool
    public let yearAgoDates: [String]
    public let daily: DailyHistory?

    public struct DailyHistory: Codable, Sendable {
        public let time: [String]
        public let temperature2mMax: [Double?]?
        public let temperature2mMin: [Double?]?
        public let precipitationSum: [Double?]?
        public let windSpeed10mMax: [Double?]?

        enum CodingKeys: String, CodingKey {
            case time
            case temperature2mMax = "temperature_2m_max"
            case temperature2mMin = "temperature_2m_min"
            case precipitationSum = "precipitation_sum"
            case windSpeed10mMax = "wind_speed_10m_max"
        }
    }
}

// MARK: - Spatial Grid & Radar

public struct SpatialGridPoint: Codable, Sendable {
    public let lat: Double
    public let lon: Double
    public let row: Int
    public let col: Int
    public let temperature: Double
    public let windSpeed: Double
    public let windDir: Double
    public let u: Double
    public let v: Double
    public let pressure: Double
    public let precipitation: Double
    public let clouds: Double
    public let humidity: Double
    public let uv: Double
    public let aqi: Double?
    public let weatherCode: Int
}

public struct SpatialGridData: Codable, Sendable {
    public let rows: Int
    public let cols: Int
    public let minLat: Double
    public let maxLat: Double
    public let minLon: Double
    public let maxLon: Double
    public let points: [SpatialGridPoint]
    public let fetchedAt: Date
}

public struct RainViewerFrame: Codable, Identifiable, Hashable, Sendable {
    public var id: Int { time }
    public let time: Int
    public let path: String
    public let isNowcast: Bool
}

public struct RainViewerData: Codable, Sendable {
    public let host: String
    public let radarFrames: [RainViewerFrame]
    public let satelliteFrames: [RainViewerFrame]
}

// MARK: - Aggregated Open-Meteo Bundle

public enum WeatherModuleKey: String, CaseIterable, Hashable, Sendable {
    case forecast
    case airQuality
    case pressureLevels
    case multiModel
    case marine
    case flood
    case historical
}

public struct StreamProgressState: Equatable, Sendable {
    public enum Phase: Equatable, Sendable {
        case idle, core, streaming
    }
    public var phase: Phase = .idle
    public var completed: Int = 0
    public var total: Int = 7
    public var pending: Set<WeatherModuleKey> = []
    public var targetName: String = ""

    public static let idle = StreamProgressState()
}

public struct FullWeatherBundle: Codable, Sendable {
    public var location: LocationPoint
    public var modelId: ForecastModelId
    public var forecast: CoreForecastResponse
    public var pressureLevels: PressureLevelsResponse?
    public var airQuality: AirQualityResponse?
    public var marine: MarineResponse?
    public var flood: FloodResponse?
    public var multiModel: MultiModelResponse?
    public var historical: HistoricalComparisonResponse?
    public var fetchedAt: Date
}

// MARK: - Safe Array Subscript

public extension Collection {
    subscript(safe index: Index) -> Element? {
        indices.contains(index) ? self[index] : nil
    }
}
