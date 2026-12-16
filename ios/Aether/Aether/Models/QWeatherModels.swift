import Foundation

// MARK: - QWeather Config

public struct QWeatherConfig: Codable, Equatable, Sendable {
    public var apiKey: String
    public var apiHost: String

    public init(apiKey: String = "", apiHost: String = "") {
        self.apiKey = apiKey
        self.apiHost = apiHost
    }

    public var normalizedHost: String {
        let trimmed = apiHost.trimmingCharacters(in: .whitespacesAndNewlines)
            .replacingOccurrences(of: "/+$", with: "", options: .regularExpression)
        guard !trimmed.isEmpty else { return "" }
        if trimmed.lowercased().hasPrefix("http://") || trimmed.lowercased().hasPrefix("https://") {
            return trimmed
        }
        return "https://\(trimmed)"
    }

    public var isConfigured: Bool {
        !apiKey.trimmingCharacters(in: .whitespacesAndNewlines).isEmpty && !normalizedHost.isEmpty
    }

    public var isJwt: Bool {
        let c = apiKey.trimmingCharacters(in: .whitespacesAndNewlines)
        if c.lowercased().hasPrefix("bearer ") { return true }
        let parts = c.split(separator: ".")
        return parts.count == 3 && parts.allSatisfy { !$0.isEmpty }
    }
}

// MARK: - 1. GeoAPI

public struct QWeatherGeoLocation: Codable, Identifiable, Hashable, Sendable {
    public let name: String
    public let id: String
    public let lat: String
    public let lon: String
    public let adm2: String?
    public let adm1: String?
    public let country: String?
    public let tz: String?
    public let utcOffset: String?
    public let isDst: String?
    public let type: String?
    public let rank: String?
    public let fxLink: String?
}

public struct QWeatherPoiItem: Codable, Identifiable, Hashable, Sendable {
    public let name: String
    public let id: String
    public let lat: String
    public let lon: String
    public let adm2: String?
    public let adm1: String?
    public let country: String?
    public let tz: String?
    public let utcOffset: String?
    public let type: String?
    public let rank: String?
    public let fxLink: String?
}

// MARK: - 2. Weather (Normalized v1 / v7)

public struct QWeatherNowData: Codable, Sendable {
    public let sourceVersion: String // "v1" | "v7"
    public let obsTime: String
    public let temp: Double
    public let feelsLike: Double
    public let conditionText: String
    public let conditionCode: String
    public let humidity: Double
    public let windDegree: Double
    public let windDir: String
    public let windSpeedKmh: Double
    public let windScale: String
    public let windGustKmh: Double?
    public let precipMm: Double
    public let pressureHpa: Double
    public let visibilityKm: Double?
    public let cloudCover: Double?
    public let dewPoint: Double?
    public let uvIndex: Double?
}

public struct QWeatherHourlyPoint: Codable, Identifiable, Sendable {
    public var id: String { fxTime }
    public let fxTime: String
    public let temp: Double
    public let feelsLike: Double?
    public let conditionText: String
    public let conditionCode: String
    public let windDegree: Double
    public let windDir: String
    public let windScale: String
    public let windSpeedKmh: Double
    public let humidity: Double
    public let pop: Double?
    public let precipMm: Double
    public let pressureHpa: Double
    public let cloudCover: Double?
    public let dewPoint: Double?
    public let uvIndex: Double?
}

public struct QWeatherDailyPoint: Codable, Identifiable, Sendable {
    public var id: String { fxDate }
    public let fxDate: String
    public let tempMax: Double
    public let tempMin: Double
    public let textDay: String
    public let iconDay: String
    public let textNight: String
    public let iconNight: String
    public let windDirDay: String
    public let windScaleDay: String
    public let windSpeedDayKmh: Double?
    public let humidity: Double?
    public let precipMm: Double?
    public let pop: Double?
    public let pressureHpa: Double?
    public let uvIndex: Double?
    public let sunrise: String?
    public let sunset: String?
    public let moonrise: String?
    public let moonset: String?
    public let moonPhase: String?
}

// MARK: - 3. Minutely Precipitation

public struct QWeatherMinutelyPoint: Codable, Identifiable, Sendable {
    public var id: String { fxTime }
    public let fxTime: String
    public let precip: Double
    public let type: String
}

public struct QWeatherMinutelyData: Codable, Sendable {
    public let updateTime: String
    public let summary: String
    public let fxLink: String?
    public let minutely: [QWeatherMinutelyPoint]
}

// MARK: - 4. Official Weather Alerts

public struct QWeatherAlertColor: Codable, Sendable {
    public let code: String?
    public let red: Double?
    public let green: Double?
    public let blue: Double?
    public let alpha: Double?
}

public struct QWeatherAlertEventType: Codable, Sendable {
    public let name: String?
    public let code: String?
}

public struct QWeatherAlertItem: Codable, Identifiable, Sendable {
    public let id: String
    public let senderName: String?
    public let issuedTime: String?
    public let eventType: QWeatherAlertEventType?
    public let urgency: String?
    public let severity: String?
    public let certainty: String?
    public let icon: String?
    public let color: QWeatherAlertColor?
    public let effectiveTime: String?
    public let onsetTime: String?
    public let expireTime: String?
    public let headline: String
    public let description: String
    public let criteria: String?
    public let instruction: String?
}

public struct QWeatherAlertsData: Codable, Sendable {
    public let zeroResult: Bool
    public let alerts: [QWeatherAlertItem]
    public let attributions: [String]?
}

// MARK: - 5. Lifestyle Indices (16 types)

public struct QWeatherIndexItem: Codable, Identifiable, Sendable {
    public var id: String { "\(date)-\(type)" }
    public let date: String
    public let type: String
    public let name: String
    public let level: String
    public let category: String
    public let text: String
}

public struct QWeatherIndicesData: Codable, Sendable {
    public let updateTime: String
    public let days: String // "1d" | "3d"
    public let daily: [QWeatherIndexItem]
}

// MARK: - 6. Air Quality v1

public struct QWeatherAqiColor: Codable, Sendable {
    public let red: Double?
    public let green: Double?
    public let blue: Double?
    public let alpha: Double?
}

public struct QWeatherAqiPrimaryPollutant: Codable, Sendable {
    public let code: String?
    public let name: String?
    public let fullName: String?
}

public struct QWeatherAqiHealthAdvice: Codable, Sendable {
    public let generalPopulation: String?
    public let sensitivePopulation: String?
}

public struct QWeatherAqiHealth: Codable, Sendable {
    public let effect: String?
    public let advice: QWeatherAqiHealthAdvice?
}

public struct QWeatherAqiIndex: Codable, Identifiable, Sendable {
    public var id: String { code }
    public let code: String
    public let name: String
    public let aqi: Double
    public let aqiDisplay: String
    public let level: String?
    public let category: String
    public let color: QWeatherAqiColor?
    public let primaryPollutant: QWeatherAqiPrimaryPollutant?
    public let health: QWeatherAqiHealth?
}

public struct QWeatherAqiConcentration: Codable, Sendable {
    public let value: Double
    public let unit: String
}

public struct QWeatherAqiPollutant: Codable, Identifiable, Sendable {
    public var id: String { code }
    public let code: String
    public let name: String
    public let fullName: String?
    public let concentration: QWeatherAqiConcentration
}

public struct QWeatherAqiStation: Codable, Identifiable, Sendable {
    public let id: String
    public let name: String
}

public struct QWeatherAirCurrentData: Codable, Sendable {
    public let indexes: [QWeatherAqiIndex]
    public let pollutants: [QWeatherAqiPollutant]
    public let stations: [QWeatherAqiStation]
}

public struct QWeatherAirHourlyPoint: Codable, Identifiable, Sendable {
    public var id: String { forecastTime }
    public let forecastTime: String
    public let indexes: [QWeatherAqiIndex]?
    public let pollutants: [QWeatherAqiPollutant]?
}

public struct QWeatherAirDailyPoint: Codable, Identifiable, Sendable {
    public var id: String { forecastStartTime }
    public let forecastStartTime: String
    public let forecastEndTime: String?
    public let indexes: [QWeatherAqiIndex]?
    public let pollutants: [QWeatherAqiPollutant]?
}

public struct QWeatherAirQualityBundle: Codable, Sendable {
    public let current: QWeatherAirCurrentData?
    public let hourly: [QWeatherAirHourlyPoint]
    public let daily: [QWeatherAirDailyPoint]
}

// MARK: - 7. Astronomy

public struct QWeatherMoonPhasePoint: Codable, Identifiable, Sendable {
    public var id: String { fxTime }
    public let fxTime: String
    public let value: String?
    public let name: String
    public let illumination: String
    public let icon: String?
}

public struct QWeatherSolarAngleData: Codable, Sendable {
    public let solarElevationAngle: Double
    public let solarAzimuthAngle: Double
    public let solarHour: String
    public let hourAngle: Double
}

public struct QWeatherAstronomyData: Codable, Sendable {
    public let date: String
    public let sunrise: String?
    public let sunset: String?
    public let moonrise: String?
    public let moonset: String?
    public let moonPhase: [QWeatherMoonPhasePoint]
    public let solarAngle: QWeatherSolarAngleData?
}

// MARK: - 8. Time Machine (Past 1..10 Days)

public struct QWeatherHistoricalDaily: Codable, Sendable {
    public let date: String
    public let sunrise: String?
    public let sunset: String?
    public let moonrise: String?
    public let moonset: String?
    public let moonPhase: String?
    public let tempMax: String
    public let tempMin: String
    public let humidity: String
    public let precip: String
    public let pressure: String
}

public struct QWeatherHistoricalHourly: Codable, Identifiable, Sendable {
    public var id: String { time }
    public let time: String
    public let temp: String
    public let icon: String
    public let text: String
    public let precip: String
    public let wind360: String?
    public let windDir: String
    public let windScale: String
    public let windSpeed: String
    public let humidity: String
    public let pressure: String
}

public struct QWeatherTimeMachineData: Codable, Sendable {
    public let date: String
    public let locationId: String
    public let weatherDaily: QWeatherHistoricalDaily?
    public let weatherHourly: [QWeatherHistoricalHourly]
}

// MARK: - Aggregated QWeather Location State

public struct QWeatherLocationData: Codable, Sendable {
    public var coordKey: String
    public var geoLocation: QWeatherGeoLocation?
    public var now: QWeatherNowData?
    public var hourly: [QWeatherHourlyPoint]
    public var daily: [QWeatherDailyPoint]
    public var minutely: QWeatherMinutelyData?
    public var alerts: QWeatherAlertsData?
    public var indices: QWeatherIndicesData?
    public var airQuality: QWeatherAirQualityBundle?
    public var astronomy: QWeatherAstronomyData?
    public var nearbyPois: [QWeatherPoiItem]
    public var fetchedModules: FetchedFlags
    public var error: String?
    public var fetchedAt: Date

    public struct FetchedFlags: Codable, Sendable {
        public var core: Bool = false
        public var forecast: Bool = false
        public var airQuality: Bool = false
        public var astronomy: Bool = false
        public var poi: Bool = false
    }
}
