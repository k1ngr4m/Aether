import Foundation

/// Shared snapshot contract serialized into App Group (`group.com.aether.weather`)
/// so both the main Aether iOS app and AetherWidgetExtension stay in lockstep.
public struct AetherWidgetSnapshot: Codable, Sendable {
    public struct HourlyChip: Codable, Identifiable, Sendable {
        public var id: String { timeLabel }
        public let timeLabel: String
        public let tempC: Double
        public let symbolName: String
        public let precipProb: Int?
    }

    public let cityName: String
    public let sublabel: String
    public let engineLabel: String      // "和风气象" or "Open-Meteo"
    public let isQWeather: Bool
    public let tempC: Double
    public let feelsLikeC: Double
    public let highC: Double?
    public let lowC: Double?
    public let conditionText: String
    public let symbolName: String
    public let sceneRaw: String
    public let aqiValue: Int?
    public let aqiLabel: String?
    public let windKmh: Double
    public let humidity: Int
    public let updatedAt: Date
    public let hourly: [HourlyChip]

    public static let placeholder = AetherWidgetSnapshot(
        cityName: "北京",
        sublabel: "中国 · 北京市",
        engineLabel: "Open-Meteo",
        isQWeather: false,
        tempC: 18.4,
        feelsLikeC: 17.2,
        highC: 22.0,
        lowC: 9.0,
        conditionText: "晴朗无云",
        symbolName: "sun.max.fill",
        sceneRaw: "clear-day",
        aqiValue: 38,
        aqiLabel: "优",
        windKmh: 11.2,
        humidity: 42,
        updatedAt: Date(),
        hourly: [
            HourlyChip(timeLabel: "14:00", tempC: 19.2, symbolName: "sun.max.fill", precipProb: 0),
            HourlyChip(timeLabel: "15:00", tempC: 20.4, symbolName: "sun.max.fill", precipProb: 5),
            HourlyChip(timeLabel: "16:00", tempC: 21.0, symbolName: "cloud.sun.fill", precipProb: 10),
            HourlyChip(timeLabel: "17:00", tempC: 19.5, symbolName: "cloud.sun.fill", precipProb: 10),
            HourlyChip(timeLabel: "18:00", tempC: 17.1, symbolName: "moon.stars.fill", precipProb: 5)
        ]
    )
}

public enum AetherSharedContainer {
    public static let appGroupId = "group.com.aether.weather"
    public static let snapshotKey = "aether_widget_snapshot_v1"

    public static func save(_ snapshot: AetherWidgetSnapshot) {
        guard let data = try? JSONEncoder().encode(snapshot) else { return }
        if let defaults = UserDefaults(suiteName: appGroupId) {
            defaults.set(data, forKey: snapshotKey)
        }
        UserDefaults.standard.set(data, forKey: snapshotKey)
    }

    public static func load() -> AetherWidgetSnapshot? {
        if let defaults = UserDefaults(suiteName: appGroupId),
           let data = defaults.data(forKey: snapshotKey),
           let decoded = try? JSONDecoder().decode(AetherWidgetSnapshot.self, from: data) {
            return decoded
        }
        if let data = UserDefaults.standard.data(forKey: snapshotKey),
           let decoded = try? JSONDecoder().decode(AetherWidgetSnapshot.self, from: data) {
            return decoded
        }
        return nil
    }
}
