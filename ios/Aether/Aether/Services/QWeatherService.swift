import Foundation

public struct QWeatherError: LocalizedError, Sendable {
    public let message: String
    public let status: Int
    public let code: String?

    public var errorDescription: String? { message }
}

public actor QWeatherService {
    public static let shared = QWeatherService()

    private let cacheTTL: TimeInterval = 10 * 60
    private var rawCache: [String: (data: Data, ts: Date)] = [:]
    private let session: URLSession
    private let decoder = JSONDecoder()

    private static let errorCodes: [String: String] = [
        "204": "当前位置暂无该类气象数据",
        "400": "请求参数错误（请检查坐标格式或日期范围）",
        "401": "身份认证失败（API Key / JWT 无效或已过期）",
        "402": "免费或订阅请求次数已达上限",
        "403": "无访问权限（请检查控制台项目订阅权限或专属 API Host）",
        "404": "查询的数据或地区不存在",
        "429": "请求过于频繁，超过 QPM 限制",
        "500": "和风气象服务端临时异常"
    ]

    private static let compassZhMap: [String: String] = [
        "n": "北风", "nne": "北偏东风", "ne": "东北风", "ene": "东偏北风",
        "e": "东风", "ese": "东偏南风", "se": "东南风", "sse": "南偏东风",
        "s": "南风", "ssw": "南偏西风", "sw": "西南风", "wsw": "西偏南风",
        "w": "西风", "wnw": "西偏北风", "nw": "西北风", "nnw": "北偏西风"
    ]

    private static let moonPhaseZh: [String: String] = [
        "new-moon": "新月", "waxing-crescent": "峨眉月", "first-quarter": "上弦月",
        "waxing-gibbous": "盈凸月", "full-moon": "满月", "waning-gibbous": "亏凸月",
        "last-quarter": "下弦月", "waning-crescent": "残月"
    ]

    public init() {
        let cfg = URLSessionConfiguration.default
        cfg.timeoutIntervalForRequest = 10
        cfg.timeoutIntervalForResource = 20
        self.session = URLSession(configuration: cfg)
    }

    public func clearCache() {
        rawCache.removeAll()
    }

    public nonisolated static func fmtCoord(_ val: Double) -> String {
        let rounded = (val * 100.0).rounded() / 100.0
        var s = String(format: "%.2f", rounded)
        while s.contains(".") && (s.hasSuffix("0") || s.hasSuffix(".")) {
            s.removeLast()
        }
        return s == "-0" ? "0" : s
    }

    public nonisolated static func fmtLonLat(lon: Double, lat: Double) -> String {
        "\(fmtCoord(lon)),\(fmtCoord(lat))"
    }

    public nonisolated static func authHeader(for config: QWeatherConfig) -> (field: String, value: String) {
        let trimmed = config.apiKey.trimmingCharacters(in: .whitespacesAndNewlines)
        if config.isJwt {
            let token = trimmed.replacingOccurrences(of: "(?i)^Bearer\\s+", with: "", options: .regularExpression)
            return ("Authorization", "Bearer \(token)")
        }
        return ("X-QW-Api-Key", trimmed)
    }

    private func compassToZh(_ compass: String?, degree: Double?) -> String {
        if let c = compass?.lowercased(), let mapped = Self.compassZhMap[c] {
            return mapped
        }
        if let d = degree, !d.isNaN {
            let dirs = ["北风", "东北风", "东风", "东南风", "南风", "西南风", "西风", "西北风"]
            let norm = (d.truncatingRemainder(dividingBy: 360) + 360).truncatingRemainder(dividingBy: 360)
            return dirs[Int((norm / 45.0).rounded()) % 8]
        }
        return "微风"
    }

    private func speedToKmh(_ val: Double?, unit: String?) -> Double {
        guard let v = val, !v.isNaN else { return 0 }
        let out = (unit?.lowercased() == "m/s") ? v * 3.6 : v
        return (out * 10).rounded() / 10
    }

    private func ratioToPercent(_ val: Double?) -> Double? {
        guard let v = val, !v.isNaN else { return nil }
        return v <= 1.0 ? (v * 100.0).rounded() : v.rounded()
    }

    // MARK: - Core Network Fetcher

    private func fetchData(config: QWeatherConfig, pathWithQuery: String, cacheKey: String? = nil) async throws -> Data {
        if let ck = cacheKey, let hit = rawCache[ck] {
            if Date().timeIntervalSince(hit.ts) < cacheTTL {
                return hit.data
            } else {
                rawCache.removeValue(forKey: ck)
            }
        }

        let base = config.normalizedHost
        guard !base.isEmpty, !config.apiKey.trimmingCharacters(in: .whitespacesAndNewlines).isEmpty else {
            throw QWeatherError(message: "请先配置和风天气专属 API Host 与 API Key / JWT", status: 401, code: "401")
        }

        let path = pathWithQuery.hasPrefix("/") ? pathWithQuery : "/\(pathWithQuery)"
        guard let url = URL(string: "\(base)\(path)") else {
            throw QWeatherError(message: "和风 API Host 格式无效", status: 400, code: "400")
        }

        var req = URLRequest(url: url)
        req.httpMethod = "GET"
        let header = Self.authHeader(for: config)
        req.setValue(header.value, forHTTPHeaderField: header.field)

        let (data, resp): (Data, URLResponse)
        do {
            (data, resp) = try await session.data(for: req)
        } catch {
            if (error as NSError).code == NSURLErrorCancelled { throw CancellationError() }
            throw QWeatherError(message: "网络请求失败，请确认 API Host 域名正确且网络可访问", status: 0, code: "NETWORK")
        }

        let jsonObj = (try? JSONSerialization.jsonObject(with: data)) as? [String: Any]

        if let http = resp as? HTTPURLResponse, !(200...299).contains(http.statusCode) {
            let errObj = jsonObj?["error"] as? [String: Any]
            let statusStr = String(http.statusCode)
            let msg = (errObj?["detail"] as? String)
                ?? (errObj?["title"] as? String)
                ?? Self.errorCodes[statusStr]
                ?? "HTTP \(http.statusCode) 请求失败"
            throw QWeatherError(message: msg, status: http.statusCode, code: statusStr)
        }

        if let codeStr = jsonObj?["code"] as? String, codeStr != "200", codeStr != "204" {
            let msg = Self.errorCodes[codeStr] ?? "和风接口返回状态码 \(codeStr)"
            throw QWeatherError(message: msg, status: Int(codeStr) ?? 400, code: codeStr)
        }

        if let ck = cacheKey {
            rawCache[ck] = (data, Date())
        }
        return data
    }

    // MARK: - 1. GeoAPI (City Lookup, Top City, Scenic POI Lookup & Range)

    public func cityLookup(config: QWeatherConfig, locationQuery: String, number: Int = 10) async throws -> [QWeatherGeoLocation] {
        struct Resp: Codable { let code: String?; let location: [QWeatherGeoLocation]? }
        let encoded = locationQuery.addingPercentEncoding(withAllowedCharacters: .urlQueryAllowed) ?? locationQuery
        let ck = "\(config.normalizedHost):geo:city:\(locationQuery):\(number)"
        let data = try await fetchData(config: config, pathWithQuery: "/geo/v2/city/lookup?location=\(encoded)&lang=zh&number=\(number)", cacheKey: ck)
        let decoded = try decoder.decode(Resp.self, from: data)
        return decoded.location ?? []
    }

    public func topCities(config: QWeatherConfig, range: String = "cn", number: Int = 12) async throws -> [QWeatherGeoLocation] {
        struct Resp: Codable { let code: String?; let topCityList: [QWeatherGeoLocation]? }
        let ck = "\(config.normalizedHost):geo:top:\(range):\(number)"
        let data = try await fetchData(config: config, pathWithQuery: "/geo/v2/city/top?range=\(range)&number=\(number)&lang=zh", cacheKey: ck)
        let decoded = try decoder.decode(Resp.self, from: data)
        return decoded.topCityList ?? []
    }

    public func poiLookup(config: QWeatherConfig, keyword: String, number: Int = 6) async throws -> [QWeatherPoiItem] {
        struct Resp: Codable { let code: String?; let poi: [QWeatherPoiItem]? }
        let encoded = keyword.addingPercentEncoding(withAllowedCharacters: .urlQueryAllowed) ?? keyword
        let ck = "\(config.normalizedHost):geo:poilookup:\(keyword):\(number)"
        let data = try await fetchData(config: config, pathWithQuery: "/geo/v2/poi/lookup?location=\(encoded)&type=scenic&number=\(number)&lang=zh", cacheKey: ck)
        let decoded = try decoder.decode(Resp.self, from: data)
        return decoded.poi ?? []
    }

    public func poiRange(config: QWeatherConfig, lat: Double, lon: Double, radiusKm: Int = 30, number: Int = 12) async throws -> [QWeatherPoiItem] {
        struct Resp: Codable { let code: String?; let poi: [QWeatherPoiItem]? }
        let loc = Self.fmtLonLat(lon: lon, lat: lat)
        let r = min(50, max(1, radiusKm))
        let ck = "\(config.normalizedHost):geo:poirange:\(loc):\(r)"
        let data = try await fetchData(config: config, pathWithQuery: "/geo/v2/poi/range?location=\(loc)&type=scenic&radius=\(r)&number=\(number)&lang=zh", cacheKey: ck)
        let decoded = try decoder.decode(Resp.self, from: data)
        return decoded.poi ?? []
    }

    public nonisolated static func mapGeoToLocation(_ item: QWeatherGeoLocation) -> LocationPoint {
        var parts: [String] = []
        for p in [item.country, item.adm1, item.adm2].compactMap({ $0 }) {
            if !p.isEmpty && p != item.name && !parts.contains(p) { parts.append(p) }
        }
        return LocationPoint(
            id: "qw-\(item.id)",
            qweatherId: item.id,
            name: item.name,
            sublabel: parts.isEmpty ? "和风城市站点" : parts.joined(separator: " · "),
            country: item.country,
            admin1: item.adm1,
            latitude: Double(item.lat) ?? 0,
            longitude: Double(item.lon) ?? 0,
            timezone: item.tz,
            source: "qweather-city"
        )
    }

    public nonisolated static func mapPoiToLocation(_ item: QWeatherPoiItem) -> LocationPoint {
        var parts: [String] = []
        for p in [item.country, item.adm1, item.adm2].compactMap({ $0 }) {
            if !p.isEmpty && p != item.name && !parts.contains(p) { parts.append(p) }
        }
        let base = parts.joined(separator: " · ")
        return LocationPoint(
            id: "qw-poi-\(item.id)",
            qweatherId: item.id,
            name: item.name,
            sublabel: base.isEmpty ? "景区 POI" : "\(base) · 景区 POI",
            country: item.country,
            admin1: item.adm1,
            latitude: Double(item.lat) ?? 0,
            longitude: Double(item.lon) ?? 0,
            timezone: item.tz,
            source: "qweather-poi"
        )
    }

    public func searchLocations(config: QWeatherConfig, query: String) async -> [LocationPoint] {
        let q = query.trimmingCharacters(in: .whitespacesAndNewlines)
        guard config.isConfigured, !q.isEmpty else { return [] }
        async let cities = (try? cityLookup(config: config, locationQuery: q, number: 8)) ?? []
        async let pois = (try? poiLookup(config: config, keyword: q, number: 4)) ?? []
        let (c, p) = await (cities, pois)
        return c.map(Self.mapGeoToLocation) + p.map(Self.mapPoiToLocation)
    }

    public func reverseGeocode(config: QWeatherConfig, lat: Double, lon: Double) async -> LocationPoint {
        if let first = try? await cityLookup(config: config, locationQuery: Self.fmtLonLat(lon: lon, lat: lat), number: 1).first {
            var pt = Self.mapGeoToLocation(first)
            pt.latitude = lat
            pt.longitude = lon
            return pt
        }
        return LocationPoint(
            name: String(format: "坐标 %.2f°, %.2f°", lat, lon),
            sublabel: "和风坐标观测点",
            latitude: lat,
            longitude: lon,
            source: "qweather-city"
        )
    }

    // MARK: - 2. Weather Now / Hourly / Daily (v1 Primary + Automatic v7 Fallback)

    public func fetchNow(config: QWeatherConfig, lat: Double, lon: Double) async throws -> QWeatherNowData {
        let lat2 = Self.fmtCoord(lat)
        let lon2 = Self.fmtCoord(lon)
        let ckV1 = "\(config.normalizedHost):weather:now:v1:\(lat2),\(lon2)"

        struct V1Now: Codable {
            struct Val: Codable { let value: Double?; let unit: String? }
            struct Cond: Codable { let text: String?; let code: String? }
            struct Dir: Codable { let degree: Double?; let compass: String? }
            struct Wind: Codable { let direction: Dir?; let speed: Val?; let scale: StringOrInt? }
            struct Precip: Codable { let amount: Val? }
            let validTime: String?
            let condition: Cond?
            let temperature: Val?
            let feelsLike: Val?
            let humidity: Double?
            let wind: Wind?
            let windGust: Val?
            let precipitation: Precip?
            let pressure: Val?
            let visibility: Val?
            let dewPoint: Val?
            let cloudCover: Double?
            let uvIndex: Double?
        }

        do {
            let data = try await fetchData(config: config, pathWithQuery: "/weather/v1/current/\(lat2)/\(lon2)?localTime=true&lang=zh", cacheKey: ckV1)
            if let v1 = try? decoder.decode(V1Now.self, from: data), let tempVal = v1.temperature?.value {
                let visKm: Double? = {
                    guard let rv = v1.visibility?.value else { return nil }
                    if v1.visibility?.unit == "km" { return rv }
                    return ((rv / 1000.0) * 10).rounded() / 10
                }()
                let gust = v1.windGust?.value != nil ? speedToKmh(v1.windGust?.value, unit: v1.windGust?.unit) : nil
                return QWeatherNowData(
                    sourceVersion: "v1",
                    obsTime: v1.validTime ?? "",
                    temp: (tempVal * 10).rounded() / 10,
                    feelsLike: (((v1.feelsLike?.value ?? tempVal) * 10).rounded()) / 10,
                    conditionText: v1.condition?.text ?? "--",
                    conditionCode: v1.condition?.code ?? "100",
                    humidity: ratioToPercent(v1.humidity) ?? 0,
                    windDegree: v1.wind?.direction?.degree ?? 0,
                    windDir: compassToZh(v1.wind?.direction?.compass, degree: v1.wind?.direction?.degree),
                    windSpeedKmh: speedToKmh(v1.wind?.speed?.value, unit: v1.wind?.speed?.unit),
                    windScale: v1.wind?.scale.map { "\($0.stringValue)级" } ?? "--",
                    windGustKmh: gust,
                    precipMm: v1.precipitation?.amount?.value ?? 0,
                    pressureHpa: v1.pressure?.value ?? 1013,
                    visibilityKm: visKm,
                    cloudCover: ratioToPercent(v1.cloudCover),
                    dewPoint: v1.dewPoint?.value.map { ($0 * 10).rounded() / 10 },
                    uvIndex: v1.uvIndex
                )
            }
        } catch let err as QWeatherError where err.status == 401 || err.status == 402 {
            throw err
        } catch is CancellationError {
            throw CancellationError()
        } catch {
            // Fall through to v7
        }

        struct V7NowResp: Codable {
            struct Now: Codable {
                let obsTime, temp, feelsLike, icon, text, wind360, windDir, windScale, windSpeed, humidity, precip, pressure, vis: String
                let cloud: String?
                let dew: String?
            }
            let now: Now?
        }
        let ckV7 = "\(config.normalizedHost):weather:now:v7:\(lat2),\(lon2)"
        let data = try await fetchData(config: config, pathWithQuery: "/v7/weather/now?location=\(lon2),\(lat2)&lang=zh", cacheKey: ckV7)
        let decoded = try decoder.decode(V7NowResp.self, from: data)
        guard let n = decoded.now else {
            throw QWeatherError(message: "和风实时天气返回为空", status: 204, code: "204")
        }
        return QWeatherNowData(
            sourceVersion: "v7",
            obsTime: n.obsTime,
            temp: Double(n.temp) ?? 0,
            feelsLike: Double(n.feelsLike) ?? 0,
            conditionText: n.text,
            conditionCode: n.icon,
            humidity: Double(n.humidity) ?? 0,
            windDegree: Double(n.wind360) ?? 0,
            windDir: n.windDir,
            windSpeedKmh: Double(n.windSpeed) ?? 0,
            windScale: n.windScale.isEmpty ? "--" : "\(n.windScale)级",
            windGustKmh: nil,
            precipMm: Double(n.precip) ?? 0,
            pressureHpa: Double(n.pressure) ?? 1013,
            visibilityKm: Double(n.vis),
            cloudCover: n.cloud.flatMap(Double.init),
            dewPoint: n.dew.flatMap(Double.init),
            uvIndex: nil
        )
    }

    public func fetchHourly(config: QWeatherConfig, lat: Double, lon: Double, hours: Int = 48) async throws -> [QWeatherHourlyPoint] {
        let lat2 = Self.fmtCoord(lat)
        let lon2 = Self.fmtCoord(lon)
        let ckV1 = "\(config.normalizedHost):weather:hourly:v1:\(lat2),\(lon2):\(hours)"

        struct V1Hourly: Codable {
            struct Val: Codable { let value: Double?; let unit: String? }
            struct Cond: Codable { let text: String?; let code: String? }
            struct Dir: Codable { let degree: Double?; let compass: String? }
            struct Wind: Codable { let direction: Dir?; let speed: Val?; let scale: StringOrInt? }
            struct Precip: Codable { let amount: Val?; let probability: Double? }
            struct Hour: Codable {
                let forecastTime: String
                let condition: Cond?
                let temperature: Val?
                let feelsLike: Val?
                let humidity: Double?
                let wind: Wind?
                let precipitation: Precip?
                let pressure: Val?
                let dewPoint: Val?
                let cloudCover: Double?
                let uvIndex: Double?
            }
            let hours: [Hour]?
        }

        do {
            let data = try await fetchData(config: config, pathWithQuery: "/weather/v1/hourly/\(lat2)/\(lon2)?hours=\(hours)&localTime=true&lang=zh", cacheKey: ckV1)
            if let v1 = try? decoder.decode(V1Hourly.self, from: data), let list = v1.hours, !list.isEmpty {
                return list.map { h in
                    QWeatherHourlyPoint(
                        fxTime: h.forecastTime,
                        temp: ((h.temperature?.value ?? 0) * 10).rounded() / 10,
                        feelsLike: h.feelsLike?.value.map { ($0 * 10).rounded() / 10 },
                        conditionText: h.condition?.text ?? "--",
                        conditionCode: h.condition?.code ?? "100",
                        windDegree: h.wind?.direction?.degree ?? 0,
                        windDir: compassToZh(h.wind?.direction?.compass, degree: h.wind?.direction?.degree),
                        windScale: h.wind?.scale.map { "\($0.stringValue)级" } ?? "--",
                        windSpeedKmh: speedToKmh(h.wind?.speed?.value, unit: h.wind?.speed?.unit),
                        humidity: ratioToPercent(h.humidity) ?? 0,
                        pop: ratioToPercent(h.precipitation?.probability),
                        precipMm: h.precipitation?.amount?.value ?? 0,
                        pressureHpa: h.pressure?.value ?? 1013,
                        cloudCover: ratioToPercent(h.cloudCover),
                        dewPoint: h.dewPoint?.value.map { ($0 * 10).rounded() / 10 },
                        uvIndex: h.uvIndex
                    )
                }
            }
        } catch let err as QWeatherError where err.status == 401 || err.status == 402 {
            throw err
        } catch is CancellationError {
            throw CancellationError()
        } catch {}

        struct V7Hourly: Codable {
            struct Item: Codable {
                let fxTime, temp, icon, text, wind360, windDir, windScale, windSpeed, humidity, precip, pressure: String
                let pop: String?
                let cloud: String?
                let dew: String?
            }
            let hourly: [Item]?
        }
        let ckV7 = "\(config.normalizedHost):weather:hourly:v7:\(lat2),\(lon2)"
        let data = try await fetchData(config: config, pathWithQuery: "/v7/weather/24h?location=\(lon2),\(lat2)&lang=zh", cacheKey: ckV7)
        let decoded = try decoder.decode(V7Hourly.self, from: data)
        return (decoded.hourly ?? []).map { h in
            QWeatherHourlyPoint(
                fxTime: h.fxTime,
                temp: Double(h.temp) ?? 0,
                feelsLike: nil,
                conditionText: h.text,
                conditionCode: h.icon,
                windDegree: Double(h.wind360) ?? 0,
                windDir: h.windDir,
                windScale: h.windScale.isEmpty ? "--" : "\(h.windScale)级",
                windSpeedKmh: Double(h.windSpeed) ?? 0,
                humidity: Double(h.humidity) ?? 0,
                pop: h.pop.flatMap(Double.init),
                precipMm: Double(h.precip) ?? 0,
                pressureHpa: Double(h.pressure) ?? 1013,
                cloudCover: h.cloud.flatMap(Double.init),
                dewPoint: h.dew.flatMap(Double.init),
                uvIndex: nil
            )
        }
    }

    public func fetchDaily(config: QWeatherConfig, lat: Double, lon: Double, days: Int = 7) async throws -> [QWeatherDailyPoint] {
        let lat2 = Self.fmtCoord(lat)
        let lon2 = Self.fmtCoord(lon)
        let ckV1 = "\(config.normalizedHost):weather:daily:v1:\(lat2),\(lon2):\(days)"

        struct V1Daily: Codable {
            struct Val: Codable { let value: Double?; let unit: String? }
            struct Cond: Codable { let text: String?; let code: String? }
            struct Dir: Codable { let degree: Double?; let compass: String? }
            struct Wind: Codable { let direction: Dir?; let speed: Val?; let scale: StringOrInt? }
            struct Precip: Codable { let amount: Val?; let probability: Double? }
            struct Astro: Codable { let sunrise, sunset, moonrise, moonset, moonPhase: String? }
            struct Phase: Codable {
                let condition: Cond?
                let wind: Wind?
                let precipitation: Precip?
                let humidity: Double?
            }
            struct Day: Codable {
                let forecastStartTime: String
                let astro: Astro?
                let temperatureMax: Val?
                let temperatureMin: Val?
                let uvIndexMax: Double?
                let daytime: Phase?
                let nighttime: Phase?
            }
            let days: [Day]?
        }

        do {
            let data = try await fetchData(config: config, pathWithQuery: "/weather/v1/daily/\(lat2)/\(lon2)?days=\(days)&localTime=true&lang=zh", cacheKey: ckV1)
            if let v1 = try? decoder.decode(V1Daily.self, from: data), let list = v1.days, !list.isEmpty {
                return list.map { d in
                    let mpRaw = d.astro?.moonPhase
                    let mpZh = mpRaw.map { Self.moonPhaseZh[$0.lowercased()] ?? $0 }
                    return QWeatherDailyPoint(
                        fxDate: String(d.forecastStartTime.prefix(10)),
                        tempMax: ((d.temperatureMax?.value ?? 0) * 10).rounded() / 10,
                        tempMin: ((d.temperatureMin?.value ?? 0) * 10).rounded() / 10,
                        textDay: d.daytime?.condition?.text ?? "--",
                        iconDay: d.daytime?.condition?.code ?? "100",
                        textNight: d.nighttime?.condition?.text ?? d.daytime?.condition?.text ?? "--",
                        iconNight: d.nighttime?.condition?.code ?? d.daytime?.condition?.code ?? "150",
                        windDirDay: compassToZh(d.daytime?.wind?.direction?.compass, degree: d.daytime?.wind?.direction?.degree),
                        windScaleDay: d.daytime?.wind?.scale.map { "\($0.stringValue)级" } ?? "--",
                        windSpeedDayKmh: d.daytime?.wind?.speed?.value.map { speedToKmh($0, unit: d.daytime?.wind?.speed?.unit) },
                        humidity: ratioToPercent(d.daytime?.humidity),
                        precipMm: d.daytime?.precipitation?.amount?.value,
                        pop: ratioToPercent(d.daytime?.precipitation?.probability),
                        pressureHpa: nil,
                        uvIndex: d.uvIndexMax,
                        sunrise: d.astro?.sunrise.map { extractHHMM($0) },
                        sunset: d.astro?.sunset.map { extractHHMM($0) },
                        moonrise: d.astro?.moonrise.map { extractHHMM($0) },
                        moonset: d.astro?.moonset.map { extractHHMM($0) },
                        moonPhase: mpZh
                    )
                }
            }
        } catch let err as QWeatherError where err.status == 401 || err.status == 402 {
            throw err
        } catch is CancellationError {
            throw CancellationError()
        } catch {}

        struct V7Daily: Codable {
            struct Item: Codable {
                let fxDate, tempMax, tempMin, iconDay, textDay, iconNight, textNight, windDirDay, windScaleDay, windSpeedDay, humidity, precip, pressure, uvIndex: String
                let sunrise, sunset, moonrise, moonset, moonPhase: String?
            }
            let daily: [Item]?
        }
        let ckV7 = "\(config.normalizedHost):weather:daily:v7:\(lat2),\(lon2)"
        let data = try await fetchData(config: config, pathWithQuery: "/v7/weather/7d?location=\(lon2),\(lat2)&lang=zh", cacheKey: ckV7)
        let decoded = try decoder.decode(V7Daily.self, from: data)
        return (decoded.daily ?? []).map { d in
            QWeatherDailyPoint(
                fxDate: d.fxDate,
                tempMax: Double(d.tempMax) ?? 0,
                tempMin: Double(d.tempMin) ?? 0,
                textDay: d.textDay,
                iconDay: d.iconDay,
                textNight: d.textNight,
                iconNight: d.iconNight,
                windDirDay: d.windDirDay,
                windScaleDay: d.windScaleDay.isEmpty ? "--" : "\(d.windScaleDay)级",
                windSpeedDayKmh: Double(d.windSpeedDay),
                humidity: Double(d.humidity),
                precipMm: Double(d.precip) ?? 0,
                pop: nil,
                pressureHpa: Double(d.pressure),
                uvIndex: Double(d.uvIndex),
                sunrise: d.sunrise,
                sunset: d.sunset,
                moonrise: d.moonrise,
                moonset: d.moonset,
                moonPhase: d.moonPhase
            )
        }
    }

    private func extractHHMM(_ iso: String) -> String {
        if iso.count >= 16, let idxT = iso.firstIndex(of: "T") {
            let start = iso.index(after: idxT)
            let end = iso.index(start, offsetBy: min(5, iso.distance(from: start, to: iso.endIndex)))
            return String(iso[start..<end])
        }
        return iso
    }

    // MARK: - 3. Minutely 5m Precipitation

    public func fetchMinutely(config: QWeatherConfig, lat: Double, lon: Double) async throws -> QWeatherMinutelyData? {
        struct Resp: Codable {
            struct Pt: Codable { let fxTime, precip, type: String }
            let code: String?
            let updateTime: String?
            let summary: String?
            let fxLink: String?
            let minutely: [Pt]?
        }
        let loc = Self.fmtLonLat(lon: lon, lat: lat)
        let ck = "\(config.normalizedHost):minutely:\(loc)"
        let data = try await fetchData(config: config, pathWithQuery: "/v7/minutely/5m?location=\(loc)&lang=zh", cacheKey: ck)
        let decoded = try decoder.decode(Resp.self, from: data)
        guard decoded.code != "204", let list = decoded.minutely, !list.isEmpty else { return nil }
        return QWeatherMinutelyData(
            updateTime: decoded.updateTime ?? "",
            summary: decoded.summary ?? "未来 2 小时分钟级降水预报",
            fxLink: decoded.fxLink,
            minutely: list.map { QWeatherMinutelyPoint(fxTime: $0.fxTime, precip: Double($0.precip) ?? 0, type: $0.type) }
        )
    }

    // MARK: - 4. Weather Alerts v1

    public func fetchAlerts(config: QWeatherConfig, lat: Double, lon: Double) async throws -> QWeatherAlertsData {
        struct Resp: Codable {
            struct Meta: Codable { let zeroResult: Bool?; let attributions: [String]? }
            let metadata: Meta?
            let alerts: [QWeatherAlertItem]?
        }
        let lat2 = Self.fmtCoord(lat)
        let lon2 = Self.fmtCoord(lon)
        let ck = "\(config.normalizedHost):alerts:\(lat2),\(lon2)"
        let data = try await fetchData(config: config, pathWithQuery: "/weatheralert/v1/current/\(lat2)/\(lon2)?localTime=true&lang=zh", cacheKey: ck)
        let decoded = try decoder.decode(Resp.self, from: data)
        let alerts = decoded.alerts ?? []
        return QWeatherAlertsData(
            zeroResult: (decoded.metadata?.zeroResult ?? false) || alerts.isEmpty,
            alerts: alerts,
            attributions: decoded.metadata?.attributions
        )
    }

    // MARK: - 5. Lifestyle Indices (1d / 3d)

    public func fetchIndices(config: QWeatherConfig, lat: Double, lon: Double, days: String = "1d") async throws -> QWeatherIndicesData {
        struct Resp: Codable {
            let updateTime: String?
            let daily: [QWeatherIndexItem]?
        }
        let loc = Self.fmtLonLat(lon: lon, lat: lat)
        let ck = "\(config.normalizedHost):indices:\(days):\(loc)"
        let data = try await fetchData(config: config, pathWithQuery: "/v7/indices/\(days)?type=0&location=\(loc)&lang=zh", cacheKey: ck)
        let decoded = try decoder.decode(Resp.self, from: data)
        return QWeatherIndicesData(updateTime: decoded.updateTime ?? "", days: days, daily: decoded.daily ?? [])
    }

    // MARK: - 6. Air Quality v1 (Current + Hourly + Daily)

    public func fetchAirQuality(config: QWeatherConfig, lat: Double, lon: Double) async -> QWeatherAirQualityBundle {
        struct CurResp: Codable {
            let indexes: [QWeatherAqiIndex]?
            let pollutants: [QWeatherAqiPollutant]?
            let stations: [QWeatherAqiStation]?
        }
        struct HourResp: Codable { let hours: [QWeatherAirHourlyPoint]? }
        struct DayResp: Codable { let days: [QWeatherAirDailyPoint]? }

        let lat2 = Self.fmtCoord(lat)
        let lon2 = Self.fmtCoord(lon)

        async let curTask: QWeatherAirCurrentData? = {
            guard let d = try? await self.fetchData(config: config, pathWithQuery: "/airquality/v1/current/\(lat2)/\(lon2)?lang=zh", cacheKey: "\(config.normalizedHost):aq:cur:\(lat2),\(lon2)"),
                  let dec = try? self.decoder.decode(CurResp.self, from: d) else { return nil }
            return QWeatherAirCurrentData(indexes: dec.indexes ?? [], pollutants: dec.pollutants ?? [], stations: dec.stations ?? [])
        }()
        async let hourTask: [QWeatherAirHourlyPoint] = {
            guard let d = try? await self.fetchData(config: config, pathWithQuery: "/airquality/v1/hourly/\(lat2)/\(lon2)?localTime=true&lang=zh", cacheKey: "\(config.normalizedHost):aq:hr:\(lat2),\(lon2)"),
                  let dec = try? self.decoder.decode(HourResp.self, from: d) else { return [] }
            return dec.hours ?? []
        }()
        async let dayTask: [QWeatherAirDailyPoint] = {
            guard let d = try? await self.fetchData(config: config, pathWithQuery: "/airquality/v1/daily/\(lat2)/\(lon2)?localTime=true&lang=zh", cacheKey: "\(config.normalizedHost):aq:dy:\(lat2),\(lon2)"),
                  let dec = try? self.decoder.decode(DayResp.self, from: d) else { return [] }
            return dec.days ?? []
        }()

        let (c, h, d) = await (curTask, hourTask, dayTask)
        return QWeatherAirQualityBundle(current: c, hourly: h, daily: d)
    }

    // MARK: - 7. Astronomy (Sun, Moon & Solar Elevation Angle)

    public func fetchAstronomy(config: QWeatherConfig, lat: Double, lon: Double, elevationM: Double? = nil) async -> QWeatherAstronomyData {
        struct SunResp: Codable { let sunrise: String?; let sunset: String? }
        struct MoonResp: Codable { let moonrise: String?; let moonset: String?; let moonPhase: [QWeatherMoonPhasePoint]? }
        struct AngleResp: Codable { let solarElevationAngle, solarAzimuthAngle, solarHour, hourAngle: String? }

        let loc = Self.fmtLonLat(lon: lon, lat: lat)
        let now = Date()
        let dfDate = DateFormatter(); dfDate.dateFormat = "yyyyMMdd"
        let dfTime = DateFormatter(); dfTime.dateFormat = "HHmm"
        let dateStr = dfDate.string(from: now)
        let timeStr = dfTime.string(from: now)
        let offsetSec = TimeZone.current.secondsFromGMT()
        let sign = offsetSec >= 0 ? "" : "-"
        let absMin = abs(offsetSec) / 60
        let tzParam = String(format: "%@%02d%02d", sign, absMin / 60, absMin % 60)
        let alt = max(0, Int((elevationM ?? 0).rounded()))

        async let sunRes: SunResp? = {
            guard let d = try? await self.fetchData(config: config, pathWithQuery: "/v7/astronomy/sun?location=\(loc)&date=\(dateStr)", cacheKey: "\(config.normalizedHost):astro:sun:\(loc):\(dateStr)") else { return nil }
            return try? self.decoder.decode(SunResp.self, from: d)
        }()
        async let moonRes: MoonResp? = {
            guard let d = try? await self.fetchData(config: config, pathWithQuery: "/v7/astronomy/moon?location=\(loc)&date=\(dateStr)&lang=zh", cacheKey: "\(config.normalizedHost):astro:moon:\(loc):\(dateStr)") else { return nil }
            return try? self.decoder.decode(MoonResp.self, from: d)
        }()
        async let angleRes: AngleResp? = {
            guard let d = try? await self.fetchData(config: config, pathWithQuery: "/v7/astronomy/solar-elevation-angle?location=\(loc)&date=\(dateStr)&time=\(timeStr)&tz=\(tzParam)&alt=\(alt)", cacheKey: "\(config.normalizedHost):astro:ang:\(loc):\(dateStr):\(timeStr.prefix(3))") else { return nil }
            return try? self.decoder.decode(AngleResp.self, from: d)
        }()

        let (sun, moon, angle) = await (sunRes, moonRes, angleRes)
        let solarAngle: QWeatherSolarAngleData? = angle?.solarElevationAngle.flatMap { elevStr in
            guard let elevVal = Double(elevStr) else { return nil }
            return QWeatherSolarAngleData(
                solarElevationAngle: elevVal,
                solarAzimuthAngle: Double(angle?.solarAzimuthAngle ?? "0") ?? 0,
                solarHour: angle?.solarHour ?? "",
                hourAngle: Double(angle?.hourAngle ?? "0") ?? 0
            )
        }

        let isoDate = "\(dateStr.prefix(4))-\(dateStr.dropFirst(4).prefix(2))-\(dateStr.suffix(2))"
        return QWeatherAstronomyData(
            date: isoDate,
            sunrise: sun?.sunrise,
            sunset: sun?.sunset,
            moonrise: moon?.moonrise,
            moonset: moon?.moonset,
            moonPhase: moon?.moonPhase ?? [],
            solarAngle: solarAngle
        )
    }

    // MARK: - 8. Time Machine (Past 1..10 Days Historical Weather)

    public nonisolated static func timeMachineDateOptions(count: Int = 10) -> [(ymd: String, label: String, iso: String)] {
        let dfYmd = DateFormatter(); dfYmd.dateFormat = "yyyyMMdd"
        let dfIso = DateFormatter(); dfIso.dateFormat = "yyyy-MM-dd"
        let cal = Calendar.current
        let now = Date()
        return (1...count).compactMap { i in
            guard let d = cal.date(byAdding: .day, value: -i, to: now) else { return nil }
            let ymd = dfYmd.string(from: d)
            let iso = dfIso.string(from: d)
            let mmdd = String(iso.dropFirst(5))
            let label = i == 1 ? "昨天 (\(mmdd))" : (i == 2 ? "前天 (\(mmdd))" : mmdd)
            return (ymd, label, iso)
        }
    }

    public func fetchTimeMachine(config: QWeatherConfig, locationId: String, dateYmd: String) async throws -> QWeatherTimeMachineData {
        struct Resp: Codable {
            let weatherDaily: QWeatherHistoricalDaily?
            let weatherHourly: [QWeatherHistoricalHourly]?
        }
        let ck = "\(config.normalizedHost):tm:\(locationId):\(dateYmd)"
        let data = try await fetchData(config: config, pathWithQuery: "/v7/historical/weather?location=\(locationId)&date=\(dateYmd)&lang=zh", cacheKey: ck)
        let decoded = try decoder.decode(Resp.self, from: data)
        let iso = "\(dateYmd.prefix(4))-\(dateYmd.dropFirst(4).prefix(2))-\(dateYmd.suffix(2))"
        return QWeatherTimeMachineData(
            date: iso,
            locationId: locationId,
            weatherDaily: decoded.weatherDaily,
            weatherHourly: decoded.weatherHourly ?? []
        )
    }

    // MARK: - 9. Connection Self-Test

    public func testConnection(config: QWeatherConfig) async -> (ok: Bool, message: String, authMode: String) {
        let authMode = config.isJwt ? "JWT" : "API Key"
        if config.normalizedHost.isEmpty {
            return (false, "请填写和风控制台分配的专属 API Host（如 xxx.re.qweatherapi.com）", authMode)
        }
        if config.apiKey.trimmingCharacters(in: .whitespacesAndNewlines).isEmpty {
            return (false, "请填写 API Key 或 Ed25519 JWT 凭据", authMode)
        }
        clearCache()
        do {
            let list = try await cityLookup(config: config, locationQuery: "116.41,39.92", number: 1)
            if let first = list.first {
                return (true, "连接成功（\(authMode) 鉴权）· GeoAPI 验证通过：\(first.country ?? "") \(first.adm1 ?? "") \(first.name) #\(first.id)", authMode)
            }
            return (true, "连接成功（\(authMode) 鉴权）", authMode)
        } catch {
            return (false, error.localizedDescription, authMode)
        }
    }
}

// Helper for decoding QWeather v1 scale which may be Int or String
private enum StringOrInt: Codable {
    case string(String)
    case int(Int)

    var stringValue: String {
        switch self {
        case .string(let s): return s
        case .int(let i): return String(i)
        }
    }

    init(from decoder: Decoder) throws {
        let container = try decoder.singleValueContainer()
        if let i = try? container.decode(Int.self) {
            self = .int(i)
        } else if let s = try? container.decode(String.self) {
            self = .string(s)
        } else {
            self = .string("--")
        }
    }
}
