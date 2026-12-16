import Foundation

public struct WmoMeta: Sendable {
    public let code: Int
    public let zh: String
    public let en: String
    public let scene: SkySceneType
    public let severity: String // calm | moderate | advisory | severe
    public let accentHex: String
    public let sfSymbol: String
}

public enum WeatherMeta {
    // MARK: - Forecast Models Catalog (10 Models: QWeather + 9 Open-Meteo)

    public static let forecastModels: [ForecastModelOption] = [
        ForecastModelOption(
            id: .qweather,
            name: "和风气象 QWeather",
            shortName: "和风气象",
            agency: "和风天气官方免费引擎",
            resolution: "1–3 km 网格",
            horizonDays: 7,
            description: "全站切换为和风免费 API（实况/逐时/7日/5分降水/灾害预警/16项指数/多标AQI/天文/时光机）",
            hexColor: "#10b981",
            badge: "和风"
        ),
        ForecastModelOption(
            id: .bestMatch,
            name: "自动择优融合",
            shortName: "自动择优",
            agency: "Open-Meteo Best Match",
            resolution: "多源自适应",
            horizonDays: 16,
            description: "按经纬度自动匹配最高精度区域/全球模式，并无缝拼接至完整 16 天",
            hexColor: "#38bdf8",
            badge: "零Key"
        ),
        ForecastModelOption(
            id: .ecmwfIfs,
            name: "ECMWF IFS HRES",
            shortName: "ECMWF IFS",
            agency: "欧洲中期天气预报中心",
            resolution: "~9 km",
            horizonDays: 14,
            description: "全球公认综合精度领先的高分辨率物理数值预报模式",
            hexColor: "#0ea5e9",
            badge: "高精"
        ),
        ForecastModelOption(
            id: .ecmwfIfs025,
            name: "ECMWF IFS 0.25°",
            shortName: "IFS 0.25°",
            agency: "欧洲中期天气预报中心",
            resolution: "25 km",
            horizonDays: 15,
            description: "ECMWF 0.25° 全球开源确定性模式，覆盖 15 天中期演变",
            hexColor: "#0284c7",
            badge: nil
        ),
        ForecastModelOption(
            id: .ecmwfAifs,
            name: "ECMWF AIFS AI",
            shortName: "ECMWF AIFS",
            agency: "欧洲中心 AI 气象大模型",
            resolution: "25 km",
            horizonDays: 15,
            description: "基于深度学习驱动的新一代全球人工智能天气预报系统",
            hexColor: "#c084fc",
            badge: "AI"
        ),
        ForecastModelOption(
            id: .gfsSeamless,
            name: "NOAA GFS",
            shortName: "NOAA GFS",
            agency: "美国国家海洋和大气管理局",
            resolution: "13–25 km",
            horizonDays: 16,
            description: "美国全球预报系统，单一模式即可提供完整 16 天连续预报",
            hexColor: "#f59e0b",
            badge: "16天"
        ),
        ForecastModelOption(
            id: .cmaGrapes,
            name: "CMA GRAPES",
            shortName: "CMA GRAPES",
            agency: "中国气象局地球系统数值预报中心",
            resolution: "15 km",
            horizonDays: 5,
            description: "中国气象局自主研发全球同化与预报系统，东亚区域针对性强",
            hexColor: "#fb7185",
            badge: "中国"
        ),
        ForecastModelOption(
            id: .iconSeamless,
            name: "DWD ICON",
            shortName: "DWD ICON",
            agency: "德国气象局",
            resolution: "11 km",
            horizonDays: 7,
            description: "二十面体网格非静力大气模式，欧洲与短中期降水表现优异",
            hexColor: "#34d399",
            badge: nil
        ),
        ForecastModelOption(
            id: .jmaSeamless,
            name: "JMA GSM",
            shortName: "JMA GSM",
            agency: "日本气象厅",
            resolution: "5–20 km",
            horizonDays: 10,
            description: "日本气象厅无缝拼接模式，对东亚及西太平洋天气系统刻画细致",
            hexColor: "#f472b6",
            badge: nil
        ),
        ForecastModelOption(
            id: .gemSeamless,
            name: "CMC GEM",
            shortName: "CMC GEM",
            agency: "加拿大气象中心",
            resolution: "15 km",
            horizonDays: 10,
            description: "加拿大全球环境多尺度数值预报模式，北美与中高纬表现稳健",
            hexColor: "#a78bfa",
            badge: nil
        )
    ]

    public static var qweatherModel: ForecastModelOption { forecastModels[0] }
    public static var openMeteoModels: [ForecastModelOption] { Array(forecastModels.dropFirst()) }

    public static func modelMeta(_ id: ForecastModelId) -> ForecastModelOption {
        forecastModels.first { $0.id == id } ?? forecastModels[1]
    }

    public static let nwpModels: [NWPModelMeta] = [
        NWPModelMeta(id: "ecmwf_ifs025", name: "ECMWF IFS", agency: "欧洲中期天气预报中心", hexColor: "#38bdf8"),
        NWPModelMeta(id: "gfs_seamless", name: "NOAA GFS", agency: "美国国家海洋和大气管理局", hexColor: "#f59e0b"),
        NWPModelMeta(id: "icon_seamless", name: "DWD ICON", agency: "德国气象局", hexColor: "#34d399"),
        NWPModelMeta(id: "jma_seamless", name: "JMA GSM", agency: "日本气象厅", hexColor: "#f472b6"),
        NWPModelMeta(id: "gem_seamless", name: "CMC GEM", agency: "加拿大气象中心", hexColor: "#a78bfa")
    ]

    // MARK: - Featured Stations & Coastal Presets

    public static let featuredLocations: [LocationPoint] = [
        LocationPoint(name: "北京", sublabel: "中国 · 北京市", country: "中国", countryCode: "CN", latitude: 39.9042, longitude: 116.4074, elevation: 47, timezone: "Asia/Shanghai"),
        LocationPoint(name: "上海 · 外滩", sublabel: "中国 · 上海市", country: "中国", countryCode: "CN", latitude: 31.2304, longitude: 121.4737, elevation: 4, timezone: "Asia/Shanghai"),
        LocationPoint(name: "三亚 · 亚龙湾海域", sublabel: "中国 · 海南（含完整海洋波浪）", country: "中国", countryCode: "CN", latitude: 18.185, longitude: 109.642, elevation: 0, timezone: "Asia/Shanghai"),
        LocationPoint(name: "东京", sublabel: "日本 · 东京都", country: "日本", countryCode: "JP", latitude: 35.6762, longitude: 139.6503, elevation: 40, timezone: "Asia/Tokyo"),
        LocationPoint(name: "雷克雅未克", sublabel: "冰岛 · 高纬极地气旋", country: "冰岛", countryCode: "IS", latitude: 64.1466, longitude: -21.9426, elevation: 14, timezone: "Atlantic/Reykjavik"),
        LocationPoint(name: "新加坡", sublabel: "新加坡 · 赤道对流带", country: "新加坡", countryCode: "SG", latitude: 1.3521, longitude: 103.8198, elevation: 15, timezone: "Asia/Singapore"),
        LocationPoint(name: "苏黎世", sublabel: "瑞士 · 阿尔卑斯山麓", country: "瑞士", countryCode: "CH", latitude: 47.3769, longitude: 8.5417, elevation: 408, timezone: "Europe/Zurich"),
        LocationPoint(name: "旧金山湾", sublabel: "美国 · 加利福尼亚（海雾与洋流）", country: "美国", countryCode: "US", latitude: 37.7749, longitude: -122.4194, elevation: 16, timezone: "America/Los_Angeles")
    ]

    public static let coastalPresets: [LocationPoint] = [
        LocationPoint(name: "三亚 · 亚龙湾海域", sublabel: "中国 · 南海沿岸", country: "中国", latitude: 18.185, longitude: 109.642),
        LocationPoint(name: "上海 · 长江口外海", sublabel: "中国 · 东海海域", country: "中国", latitude: 31.23, longitude: 122.35),
        LocationPoint(name: "东京湾海域", sublabel: "日本 · 太平洋沿岸", country: "日本", latitude: 35.35, longitude: 139.85)
    ]

    // MARK: - WMO Weather Codes

    public static let wmoTable: [Int: WmoMeta] = [
        0: WmoMeta(code: 0, zh: "晴朗无云", en: "Clear Sky", scene: .clearDay, severity: "calm", accentHex: "#38bdf8", sfSymbol: "sun.max.fill"),
        1: WmoMeta(code: 1, zh: "大部晴朗", en: "Mainly Clear", scene: .clearDay, severity: "calm", accentHex: "#38bdf8", sfSymbol: "cloud.sun.fill"),
        2: WmoMeta(code: 2, zh: "局部多云", en: "Partly Cloudy", scene: .cloudy, severity: "calm", accentHex: "#60a5fa", sfSymbol: "cloud.sun.fill"),
        3: WmoMeta(code: 3, zh: "阴天厚云", en: "Overcast", scene: .cloudy, severity: "calm", accentHex: "#94a3b8", sfSymbol: "cloud.fill"),
        45: WmoMeta(code: 45, zh: "浓雾弥漫", en: "Fog", scene: .fog, severity: "advisory", accentHex: "#cbd5e1", sfSymbol: "cloud.fog.fill"),
        48: WmoMeta(code: 48, zh: "冻雾雾凇", en: "Depositing Rime Fog", scene: .fog, severity: "advisory", accentHex: "#bae6fd", sfSymbol: "cloud.fog.fill"),
        51: WmoMeta(code: 51, zh: "毛毛细雨", en: "Light Drizzle", scene: .rain, severity: "moderate", accentHex: "#38bdf8", sfSymbol: "cloud.drizzle.fill"),
        53: WmoMeta(code: 53, zh: "中等毛雨", en: "Moderate Drizzle", scene: .rain, severity: "moderate", accentHex: "#0ea5e9", sfSymbol: "cloud.drizzle.fill"),
        55: WmoMeta(code: 55, zh: "密集毛雨", en: "Dense Drizzle", scene: .rain, severity: "moderate", accentHex: "#0284c7", sfSymbol: "cloud.drizzle.fill"),
        56: WmoMeta(code: 56, zh: "轻度冻毛雨", en: "Light Freezing Drizzle", scene: .snow, severity: "advisory", accentHex: "#7dd3fc", sfSymbol: "cloud.sleet.fill"),
        57: WmoMeta(code: 57, zh: "密集冻毛雨", en: "Dense Freezing Drizzle", scene: .snow, severity: "advisory", accentHex: "#38bdf8", sfSymbol: "cloud.sleet.fill"),
        61: WmoMeta(code: 61, zh: "小雨", en: "Slight Rain", scene: .rain, severity: "moderate", accentHex: "#38bdf8", sfSymbol: "cloud.rain.fill"),
        63: WmoMeta(code: 63, zh: "中雨", en: "Moderate Rain", scene: .rain, severity: "moderate", accentHex: "#0ea5e9", sfSymbol: "cloud.rain.fill"),
        65: WmoMeta(code: 65, zh: "大雨倾盆", en: "Heavy Rain", scene: .rain, severity: "advisory", accentHex: "#2563eb", sfSymbol: "cloud.heavyrain.fill"),
        66: WmoMeta(code: 66, zh: "轻度冻雨", en: "Light Freezing Rain", scene: .rain, severity: "advisory", accentHex: "#67e8f9", sfSymbol: "cloud.sleet.fill"),
        67: WmoMeta(code: 67, zh: "强冻雨", en: "Heavy Freezing Rain", scene: .rain, severity: "severe", accentHex: "#22d3ee", sfSymbol: "cloud.sleet.fill"),
        71: WmoMeta(code: 71, zh: "小雪飘落", en: "Slight Snowfall", scene: .snow, severity: "moderate", accentHex: "#e0f2fe", sfSymbol: "cloud.snow.fill"),
        73: WmoMeta(code: 73, zh: "中雪纷飞", en: "Moderate Snowfall", scene: .snow, severity: "advisory", accentHex: "#bae6fd", sfSymbol: "cloud.snow.fill"),
        75: WmoMeta(code: 75, zh: "大雪暴雪", en: "Heavy Snowfall", scene: .snow, severity: "severe", accentHex: "#7dd3fc", sfSymbol: "snowflake"),
        77: WmoMeta(code: 77, zh: "米雪冰粒", en: "Snow Grains", scene: .snow, severity: "moderate", accentHex: "#e0f2fe", sfSymbol: "cloud.hail.fill"),
        80: WmoMeta(code: 80, zh: "小阵雨", en: "Slight Rain Showers", scene: .rain, severity: "moderate", accentHex: "#38bdf8", sfSymbol: "cloud.sun.rain.fill"),
        81: WmoMeta(code: 81, zh: "中等阵雨", en: "Moderate Rain Showers", scene: .rain, severity: "moderate", accentHex: "#0284c7", sfSymbol: "cloud.rain.fill"),
        82: WmoMeta(code: 82, zh: "强暴阵雨", en: "Violent Rain Showers", scene: .thunderstorm, severity: "severe", accentHex: "#3b82f6", sfSymbol: "cloud.heavyrain.fill"),
        85: WmoMeta(code: 85, zh: "小阵雪", en: "Slight Snow Showers", scene: .snow, severity: "moderate", accentHex: "#bae6fd", sfSymbol: "cloud.snow.fill"),
        86: WmoMeta(code: 86, zh: "强阵雪", en: "Heavy Snow Showers", scene: .snow, severity: "severe", accentHex: "#7dd3fc", sfSymbol: "cloud.snow.fill"),
        95: WmoMeta(code: 95, zh: "雷暴交加", en: "Thunderstorm", scene: .thunderstorm, severity: "severe", accentHex: "#f59e0b", sfSymbol: "cloud.bolt.rain.fill"),
        96: WmoMeta(code: 96, zh: "雷暴伴小冰雹", en: "Thunderstorm + Slight Hail", scene: .thunderstorm, severity: "severe", accentHex: "#f97316", sfSymbol: "cloud.bolt.rain.fill"),
        99: WmoMeta(code: 99, zh: "强雷暴大冰雹", en: "Thunderstorm + Heavy Hail", scene: .thunderstorm, severity: "severe", accentHex: "#ef4444", sfSymbol: "cloud.bolt.rain.fill")
    ]

    public static func wmoMeta(code: Int?, isDay: Int = 1) -> WmoMeta {
        let c = code ?? 0
        let base = wmoTable[c] ?? wmoTable[0]!
        if isDay == 0 && (c == 0 || c == 1) {
            return WmoMeta(
                code: base.code,
                zh: base.zh,
                en: base.en,
                scene: .clearNight,
                severity: base.severity,
                accentHex: base.accentHex,
                sfSymbol: c == 0 ? "moon.stars.fill" : "cloud.moon.fill"
            )
        }
        return base
    }

    public static func isQWeatherNightCode(_ codeStr: String?) -> Bool {
        let n = Int(codeStr ?? "100") ?? 100
        return (150...153).contains(n) || n == 350 || n == 351 || n == 456 || n == 457
    }

    public static func qweatherCodeToWmo(_ codeStr: String?) -> Int {
        guard let n = Int(codeStr ?? "100") else { return 0 }
        switch n {
        case 100, 150: return 0
        case 102, 152: return 1
        case 101, 103, 151, 153: return 2
        case 104: return 3
        case 302, 303: return 95
        case 304: return 96
        case 300, 350: return 80
        case 301, 351: return 81
        case 309: return 51
        case 305, 314, 399: return 61
        case 306, 315: return 63
        case 313: return 66
        case 307...318: return 65
        case 400, 408, 457, 499: return 71
        case 401, 404, 405, 406, 409, 456: return 73
        case 402, 403, 407, 410: return 75
        case 500...515: return 45
        default: return 2
        }
    }

    public static func parseLocalMinutes(_ iso: String) -> Int {
        if let range = iso.range(of: #"T(\d{2}):(\d{2})"#, options: .regularExpression) {
            let sub = String(iso[range]).dropFirst() // HH:MM
            let parts = sub.split(separator: ":")
            if parts.count == 2, let h = Int(parts[0]), let m = Int(parts[1]) {
                return h * 60 + m
            }
        }
        let parts = iso.split(separator: ":")
        if parts.count >= 2, let h = Int(parts[0].suffix(2)), let m = Int(parts[1].prefix(2)) {
            return h * 60 + m
        }
        return 720
    }

    public static func resolveEffectiveScene(
        override: SceneOverride,
        weatherCode: Int,
        isDay: Int,
        localTimeIso: String? = nil,
        sunriseIso: String? = nil,
        sunsetIso: String? = nil
    ) -> SkySceneType {
        if let explicit = override.explicitScene { return explicit }
        let meta = wmoMeta(code: weatherCode, isDay: isDay)
        if meta.scene == .clearDay, let lt = localTimeIso, let sr = sunriseIso, let ss = sunsetIso {
            let cur = parseLocalMinutes(lt)
            let srM = parseLocalMinutes(sr)
            let ssM = parseLocalMinutes(ss)
            if abs(cur - srM) <= 55 || abs(cur - ssM) <= 55 {
                return .goldenHour
            }
        }
        return meta.scene
    }

    // MARK: - Unit Conversion & Formatting

    public static func convertTemp(_ valC: Double?, unit: TempUnit) -> Double? {
        guard let v = valC, !v.isNaN else { return nil }
        let out = unit == .fahrenheit ? v * 1.8 + 32.0 : v
        return (out * 10).rounded() / 10
    }

    public static func formatTemp(_ valC: Double?, unit: TempUnit, decimals: Int = 1) -> String {
        guard let v = convertTemp(valC, unit: unit) else { return "--" }
        return String(format: "%.\(decimals)f°", v)
    }

    public static func convertWind(_ kmh: Double?, unit: WindUnit) -> Double? {
        guard let v = kmh, !v.isNaN else { return nil }
        let raw: Double
        switch unit {
        case .kmh: raw = v
        case .ms: raw = v / 3.6
        case .kt: raw = v * 0.539957
        }
        return (raw * 10).rounded() / 10
    }

    public static func formatWind(_ kmh: Double?, unit: WindUnit) -> String {
        guard let v = convertWind(kmh, unit: unit) else { return "--" }
        return String(format: "%.1f %@", v, unit.label)
    }

    public static func formatPressure(_ hpa: Double?, unit: PressureUnit) -> String {
        guard let v = hpa, !v.isNaN else { return "--" }
        if unit == .mmHg {
            return String(format: "%.1f mmHg", v * 0.750062)
        }
        return String(format: "%.1f hPa", v)
    }

    public static func formatPrecip(_ mm: Double?, unit: PrecipUnit) -> String {
        guard let v = mm, !v.isNaN else { return "--" }
        if unit == .inch {
            return String(format: "%.2f in", v / 25.4)
        }
        return String(format: "%.1f mm", v)
    }

    // MARK: - Meteorological Scales

    private static let compassZh = ["北", "北偏东", "东北", "东偏北", "东", "东偏南", "东南", "南偏东", "南", "南偏西", "西南", "西偏南", "西", "西偏北", "西北", "北偏西"]
    private static let compassEn = ["N", "NNE", "NE", "ENE", "E", "ESE", "SE", "SSE", "S", "SSW", "SW", "WSW", "W", "WNW", "NW", "NNW"]

    public static func degreesToCompass(_ deg: Double?) -> (zh: String, en: String) {
        guard let d = deg, !d.isNaN else { return ("--", "--") }
        let normalized = (d.truncatingRemainder(dividingBy: 360) + 360).truncatingRemainder(dividingBy: 360)
        let idx = Int((normalized / 22.5).rounded()) % 16
        return (compassZh[idx], compassEn[idx])
    }

    public static func beaufortScale(_ kmh: Double) -> (level: Int, label: String) {
        let limits: [Double] = [1, 5, 11, 19, 28, 38, 49, 61, 74, 88, 102, 117]
        let labels = ["无风", "软风", "轻风", "微风", "和风", "清风", "强风", "疾风", "大风", "烈风", "狂风", "暴风", "飓风"]
        let idx = limits.firstIndex(where: { kmh <= $0 }) ?? 12
        return (idx, "\(idx)级 \(labels[idx])")
    }

    public static func aqiMeta(_ usAqi: Double?) -> (label: String, advice: String, hexColor: String) {
        guard let v = usAqi else {
            return ("无数据", "暂无实时监测值", "#94a3b8")
        }
        switch v {
        case ...50: return ("优 · 极佳", "空气洁净，适宜户外有氧运动", "#34d399")
        case ...100: return ("良 · 舒适", "空气质量可接受，敏感人群适度防护", "#facc15")
        case ...150: return ("轻度污染", "敏感人群减少长时间高强度户外活动", "#fb923c")
        case ...200: return ("中度污染", "建议佩戴防护口罩，减少剧烈运动", "#f87171")
        case ...300: return ("重度污染", "尽量室内活动并开启空气净化设备", "#c084fc")
        default: return ("严重污染", "健康警示，避免一切非必要户外暴露", "#e11d48")
        }
    }

    public static func uvMeta(_ uv: Double?) -> (label: String, hexColor: String, advice: String) {
        guard let v = uv else { return ("--", "#94a3b8", "暂无紫外线数据") }
        switch v {
        case ..<3: return ("低", "#34d399", "无需特殊防晒")
        case ..<6: return ("中等", "#facc15", "建议遮阳帽与 SPF30+ 防晒")
        case ..<8: return ("强", "#fb923c", "正午前后尽量减少直射曝晒")
        case ..<11: return ("极强", "#f87171", "务必做好全面物理防晒措施")
        default: return ("极端", "#e879f9", "避免中午户外暴晒")
        }
    }

    public static func capeRisk(_ cape: Double?) -> (label: String, hexColor: String) {
        guard let v = cape else { return ("--", "#94a3b8") }
        switch v {
        case ..<300: return ("层结稳定", "#34d399")
        case ..<1000: return ("弱对流潜势", "#38bdf8")
        case ..<2000: return ("中等对流", "#facc15")
        case ..<3000: return ("强对流风险", "#fb923c")
        default: return ("极端雷暴潜势", "#f87171")
        }
    }

    // MARK: - Coordinate Parsing & Formatting

    public static func formatCoordinatePair(lat: Double, lon: Double) -> String {
        let ns = lat >= 0 ? "N" : "S"
        let ew = lon >= 0 ? "E" : "W"
        return String(format: "%.4f°%@, %.4f°%@", abs(lat), ns, abs(lon), ew)
    }

    /// Parses "39.9042, 116.4074", "39.9042 116.4074", "18.185°N, 109.642°E", "-33.8688，151.2093"
    public static func parseCoordinatesInput(_ raw: String) -> (lat: Double, lon: Double)? {
        let cleaned = raw.trimmingCharacters(in: .whitespacesAndNewlines)
            .replacingOccurrences(of: "，", with: ",")
        let pattern = #"^([+-]?\d+(?:\.\d+)?)\s*°?\s*([NnSs])?\s*[,\s]\s*([+-]?\d+(?:\.\d+)?)\s*°?\s*([EeWw])?$"#
        guard let regex = try? NSRegularExpression(pattern: pattern),
              let match = regex.firstMatch(in: cleaned, range: NSRange(cleaned.startIndex..., in: cleaned)),
              let latRange = Range(match.range(at: 1), in: cleaned),
              let lonRange = Range(match.range(at: 3), in: cleaned),
              var lat = Double(cleaned[latRange]),
              var lon = Double(cleaned[lonRange]) else {
            return nil
        }

        if let nsRange = Range(match.range(at: 2), in: cleaned),
           cleaned[nsRange].lowercased() == "s" {
            lat = -abs(lat)
        }
        if let ewRange = Range(match.range(at: 4), in: cleaned),
           cleaned[ewRange].lowercased() == "w" {
            lon = -abs(lon)
        }
        guard (-90.0...90.0).contains(lat), (-180.0...180.0).contains(lon) else {
            return nil
        }
        return ((lat * 100000).rounded() / 100000, (lon * 100000).rounded() / 100000)
    }

    private static let gregorianCalendar = Calendar(identifier: .gregorian)
    private static let weekdayZhNames = ["周日", "周一", "周二", "周三", "周四", "周五", "周六"]

    public static func formatWeekdayZh(dateStr: String, index: Int) -> String {
        if index == 0 { return "今天" }
        if index == 1 { return "明天" }
        let parts = dateStr.prefix(10).split(separator: "-")
        guard parts.count == 3,
              let y = Int(parts[0]),
              let m = Int(parts[1]),
              let d = Int(parts[2]),
              let date = gregorianCalendar.date(from: DateComponents(year: y, month: m, day: d)) else {
            return ""
        }
        let wd = gregorianCalendar.component(.weekday, from: date)
        return weekdayZhNames[(wd - 1) % 7]
    }

    public static func buildWeatherBriefing(
        tempC: Double,
        apparentC: Double,
        weatherZh: String,
        windKmh: Double,
        windDir: Double,
        humidity: Double,
        aqi: Double?,
        precipProbMax: Double?,
        tMaxC: Double?,
        tMinC: Double?,
        units: UnitSettings
    ) -> String {
        let compass = degreesToCompass(windDir).zh
        let beaufort = beaufortScale(windKmh).label
        var parts: [String] = []
        parts.append("当前\(weatherZh)，实况气温 \(formatTemp(tempC, unit: units.temp))\(units.temp.rawValue)（体感 \(formatTemp(apparentC, unit: units.temp))\(units.temp.rawValue)），\(compass)风 \(beaufort)，相对湿度 \(Int(humidity.rounded()))%。")
        if let mx = tMaxC, let mn = tMinC {
            parts.append("今日气温区间 \(formatTemp(mn, unit: units.temp, decimals: 0)) ~ \(formatTemp(mx, unit: units.temp, decimals: 0))，")
            if (precipProbMax ?? 0) >= 40 {
                parts.append("降水概率高达 \(Int((precipProbMax ?? 0).rounded()))%，出行建议携带雨具。")
            } else {
                parts.append("降水概率较低，大气能见度整体平稳。")
            }
        }
        if let aqiVal = aqi {
            let meta = aqiMeta(aqiVal)
            parts.append("美国标准 AQI \(Int(aqiVal.rounded()))（\(meta.label)）。")
        }
        return parts.joined()
    }
}
