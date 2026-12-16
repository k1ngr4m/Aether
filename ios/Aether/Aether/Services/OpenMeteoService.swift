import Foundation

public enum OpenMeteoError: LocalizedError {
    case invalidURL
    case httpError(Int, String)
    case decodingError(String)

    public var errorDescription: String? {
        switch self {
        case .invalidURL: return "气象接口 URL 无效"
        case .httpError(let code, let body): return "气象接口请求失败 (HTTP \(code)): \(body)"
        case .decodingError(let msg): return "气象数据解析异常: \(msg)"
        }
    }
}

public actor OpenMeteoService {
    public static let shared = OpenMeteoService()

    private let pressureLevels = [1000, 925, 850, 700, 500, 300, 200]
    private let cacheTTL: TimeInterval = 10 * 60

    private var bundleCache: [String: (bundle: FullWeatherBundle, cachedAt: Date)] = [:]
    private var geocodeCache: [String: [LocationPoint]] = [:]
    private var reverseCache: [String: LocationPoint] = [:]

    private let session: URLSession
    private let decoder = JSONDecoder()

    public init() {
        let cfg = URLSessionConfiguration.default
        cfg.timeoutIntervalForRequest = 14
        cfg.timeoutIntervalForResource = 25
        cfg.requestCachePolicy = .reloadIgnoringLocalCacheData
        self.session = URLSession(configuration: cfg)
    }

    private func coordCacheKey(lat: Double, lon: Double, modelId: ForecastModelId) -> String {
        String(format: "%.2f,%.2f:%@", lat, lon, modelId.rawValue)
    }

    public func getCachedBundle(lat: Double, lon: Double, modelId: ForecastModelId) -> (bundle: FullWeatherBundle, isFresh: Bool)? {
        let key = coordCacheKey(lat: lat, lon: lon, modelId: modelId)
        guard let hit = bundleCache[key] else { return nil }
        return (hit.bundle, Date().timeIntervalSince(hit.cachedAt) < cacheTTL)
    }

    public func setCachedBundle(_ bundle: FullWeatherBundle) {
        let key = coordCacheKey(lat: bundle.location.latitude, lon: bundle.location.longitude, modelId: bundle.modelId)
        bundleCache[key] = (bundle, Date())
    }

    private func fetchData(urlString: String, timeout: TimeInterval = 12) async throws -> Data {
        guard let url = URL(string: urlString) else { throw OpenMeteoError.invalidURL }
        var req = URLRequest(url: url)
        req.timeoutInterval = timeout
        let (data, resp) = try await session.data(for: req)
        if let http = resp as? HTTPURLResponse, !(200...299).contains(http.statusCode) {
            let txt = String(data: data.prefix(180), encoding: .utf8) ?? ""
            throw OpenMeteoError.httpError(http.statusCode, txt)
        }
        return data
    }

    private func fetchJSON<T: Decodable>(_ type: T.Type, urlString: String, timeout: TimeInterval = 12) async throws -> T {
        let data = try await fetchData(urlString: urlString, timeout: timeout)
        do {
            return try decoder.decode(T.self, from: data)
        } catch {
            throw OpenMeteoError.decodingError(error.localizedDescription)
        }
    }

    // MARK: - 1. Core Forecast (140+ vars across current / minutely_15 / hourly / daily)

    public func fetchCoreForecast(lat: Double, lon: Double, modelId: ForecastModelId = .bestMatch) async throws -> CoreForecastResponse {
        let currentVars = [
            "temperature_2m", "relative_humidity_2m", "apparent_temperature", "is_day",
            "precipitation", "rain", "showers", "snowfall", "weather_code", "cloud_cover",
            "pressure_msl", "surface_pressure", "wind_speed_10m", "wind_direction_10m", "wind_gusts_10m"
        ].joined(separator: ",")

        let minutely15Vars = [
            "temperature_2m", "relative_humidity_2m", "dew_point_2m", "apparent_temperature",
            "precipitation", "rain", "snowfall", "visibility", "wind_speed_10m", "wind_direction_10m",
            "wind_gusts_10m", "sunshine_duration", "shortwave_radiation", "direct_radiation",
            "diffuse_radiation", "lightning_potential", "cape", "weather_code", "is_day"
        ].joined(separator: ",")

        let hourlyVars = [
            "temperature_2m", "relative_humidity_2m", "dew_point_2m", "apparent_temperature",
            "wet_bulb_temperature_2m", "vapour_pressure_deficit", "precipitation_probability",
            "precipitation", "rain", "showers", "snowfall", "snow_depth", "weather_code",
            "pressure_msl", "surface_pressure", "cloud_cover", "cloud_cover_low", "cloud_cover_mid",
            "cloud_cover_high", "visibility", "is_day", "wind_speed_10m", "wind_speed_80m",
            "wind_speed_120m", "wind_speed_180m", "wind_direction_10m", "wind_direction_80m",
            "wind_direction_120m", "wind_direction_180m", "wind_gusts_10m", "temperature_80m",
            "temperature_120m", "temperature_180m", "soil_temperature_0cm", "soil_temperature_6cm",
            "soil_temperature_18cm", "soil_temperature_54cm", "soil_moisture_0_to_1cm",
            "soil_moisture_1_to_3cm", "soil_moisture_3_to_9cm", "soil_moisture_9_to_27cm",
            "soil_moisture_27_to_81cm", "uv_index", "uv_index_clear_sky", "sunshine_duration",
            "shortwave_radiation", "direct_radiation", "diffuse_radiation", "direct_normal_irradiance",
            "global_tilted_irradiance", "terrestrial_radiation", "evapotranspiration",
            "et0_fao_evapotranspiration", "cape", "lifted_index", "convective_inhibition",
            "freezing_level_height", "boundary_layer_height", "total_column_integrated_water_vapour"
        ].joined(separator: ",")

        let dailyVars = [
            "weather_code", "temperature_2m_max", "temperature_2m_min",
            "apparent_temperature_max", "apparent_temperature_min", "sunrise", "sunset",
            "daylight_duration", "sunshine_duration", "uv_index_max", "uv_index_clear_sky_max",
            "rain_sum", "showers_sum", "snowfall_sum", "precipitation_sum", "precipitation_hours",
            "precipitation_probability_max", "precipitation_probability_mean", "precipitation_probability_min",
            "wind_speed_10m_max", "wind_gusts_10m_max", "wind_direction_10m_dominant",
            "shortwave_radiation_sum", "et0_fao_evapotranspiration"
        ].joined(separator: ",")

        let modelParam = (modelId != .bestMatch && modelId != .qweather) ? "&models=\(modelId.rawValue)" : ""
        let url = String(
            format: "https://api.open-meteo.com/v1/forecast?latitude=%.5f&longitude=%.5f&current=%@&minutely_15=%@&hourly=%@&daily=%@&timezone=auto&forecast_days=16&forecast_minutely_15=96%@",
            lat, lon, currentVars, minutely15Vars, hourlyVars, dailyVars, modelParam
        )
        return try await fetchJSON(CoreForecastResponse.self, urlString: url, timeout: 14)
    }

    // MARK: - 2. Pressure Levels (1000..200 hPa Upper Air Radiosonde)

    public func fetchPressureLevels(lat: Double, lon: Double) async -> PressureLevelsResponse? {
        var vars: [String] = []
        for lvl in pressureLevels {
            vars.append(contentsOf: [
                "temperature_\(lvl)hPa",
                "relative_humidity_\(lvl)hPa",
                "cloud_cover_\(lvl)hPa",
                "wind_speed_\(lvl)hPa",
                "wind_direction_\(lvl)hPa",
                "geopotential_height_\(lvl)hPa"
            ])
        }
        let url = String(
            format: "https://api.open-meteo.com/v1/forecast?latitude=%.5f&longitude=%.5f&hourly=%@&timezone=auto&forecast_days=3",
            lat, lon, vars.joined(separator: ",")
        )
        guard let data = try? await fetchData(urlString: url, timeout: 12),
              let root = try? JSONSerialization.jsonObject(with: data) as? [String: Any],
              let hourlyObj = root["hourly"] as? [String: Any],
              let times = hourlyObj["time"] as? [String] else {
            return nil
        }

        let utcOffset = root["utc_offset_seconds"] as? Int ?? 0
        var hourlyMap: [String: [Double?]] = [:]
        for (k, v) in hourlyObj where k != "time" {
            if let arr = v as? [Any] {
                hourlyMap[k] = arr.map { elem in
                    if let d = elem as? Double { return d }
                    if let i = elem as? Int { return Double(i) }
                    return nil
                }
            }
        }

        let localDate = Date().addingTimeInterval(TimeInterval(utcOffset))
        let df = DateFormatter()
        df.timeZone = TimeZone(secondsFromGMT: 0)
        df.dateFormat = "yyyy-MM-dd'T'HH"
        let prefix = df.string(from: localDate)
        let currentIdx = times.firstIndex(where: { $0.hasPrefix(prefix) }) ?? 0

        let profile: [PressureLevelPoint] = pressureLevels.map { lvl in
            PressureLevelPoint(
                levelHpa: lvl,
                altitudeM: hourlyMap["geopotential_height_\(lvl)hPa"]?[safe: currentIdx] ?? nil,
                temperature: hourlyMap["temperature_\(lvl)hPa"]?[safe: currentIdx] ?? nil,
                relativeHumidity: hourlyMap["relative_humidity_\(lvl)hPa"]?[safe: currentIdx] ?? nil,
                cloudCover: hourlyMap["cloud_cover_\(lvl)hPa"]?[safe: currentIdx] ?? nil,
                windSpeed: hourlyMap["wind_speed_\(lvl)hPa"]?[safe: currentIdx] ?? nil,
                windDirection: hourlyMap["wind_direction_\(lvl)hPa"]?[safe: currentIdx] ?? nil
            )
        }
        return PressureLevelsResponse(
            time: times,
            levels: pressureLevels,
            hourly: hourlyMap,
            currentIndex: currentIdx,
            currentProfile: profile
        )
    }

    // MARK: - 3. Air Quality & Pollen

    public func fetchAirQuality(lat: Double, lon: Double) async -> AirQualityResponse? {
        let currentVars = [
            "us_aqi", "european_aqi", "pm10", "pm2_5", "carbon_monoxide", "carbon_dioxide",
            "nitrogen_dioxide", "sulphur_dioxide", "ozone", "aerosol_optical_depth", "dust",
            "uv_index", "uv_index_clear_sky", "ammonia", "methane", "alder_pollen",
            "birch_pollen", "grass_pollen", "mugwort_pollen", "olive_pollen", "ragweed_pollen"
        ].joined(separator: ",")
        let hourlyVars = [
            "us_aqi", "european_aqi", "pm2_5", "pm10", "ozone",
            "nitrogen_dioxide", "sulphur_dioxide", "carbon_monoxide", "dust", "aerosol_optical_depth"
        ].joined(separator: ",")
        let url = String(
            format: "https://air-quality-api.open-meteo.com/v1/air-quality?latitude=%.5f&longitude=%.5f&current=%@&hourly=%@&timezone=auto&forecast_days=5",
            lat, lon, currentVars, hourlyVars
        )
        return try? await fetchJSON(AirQualityResponse.self, urlString: url, timeout: 12)
    }

    // MARK: - 4. Marine Waves, Currents & Tides

    public func fetchMarineWeather(lat: Double, lon: Double) async -> MarineResponse {
        struct RawMarine: Codable {
            let latitude: Double?
            let longitude: Double?
            let current: MarineResponse.CurrentMarine?
            let hourly: MarineResponse.HourlyMarine?
            let daily: MarineResponse.DailyMarine?
        }
        let currentVars = [
            "wave_height", "wave_direction", "wave_period", "wind_wave_height",
            "wind_wave_direction", "wind_wave_period", "swell_wave_height", "swell_wave_direction",
            "swell_wave_period", "secondary_swell_wave_height", "ocean_current_velocity",
            "ocean_current_direction", "sea_surface_temperature", "sea_level_height_msl"
        ].joined(separator: ",")
        let hourlyVars = [
            "wave_height", "wind_wave_height", "swell_wave_height", "wave_period",
            "wave_direction", "sea_surface_temperature", "sea_level_height_msl", "ocean_current_velocity"
        ].joined(separator: ",")
        let dailyVars = [
            "wave_height_max", "wave_direction_dominant", "wave_period_max",
            "wind_wave_height_max", "swell_wave_height_max"
        ].joined(separator: ",")
        let url = String(
            format: "https://marine-api.open-meteo.com/v1/marine?latitude=%.5f&longitude=%.5f&current=%@&hourly=%@&daily=%@&timezone=auto&forecast_days=5",
            lat, lon, currentVars, hourlyVars, dailyVars
        )
        guard let raw = try? await fetchJSON(RawMarine.self, urlString: url, timeout: 10) else {
            return MarineResponse(available: false, latitude: lat, longitude: lon, current: nil, hourly: nil, daily: nil)
        }
        let hasData = (raw.current?.waveHeight != nil) || (raw.current?.seaSurfaceTemperature != nil)
        return MarineResponse(
            available: hasData,
            latitude: raw.latitude ?? lat,
            longitude: raw.longitude ?? lon,
            current: raw.current,
            hourly: raw.hourly,
            daily: raw.daily
        )
    }

    // MARK: - 5. GloFAS River Flood

    public func fetchFloodData(lat: Double, lon: Double) async -> FloodResponse {
        struct RawFlood: Codable { let daily: FloodResponse.DailyFlood? }
        let url = String(
            format: "https://flood-api.open-meteo.com/v1/flood?latitude=%.5f&longitude=%.5f&daily=river_discharge,river_discharge_mean,river_discharge_median,river_discharge_max,river_discharge_min,river_discharge_p25,river_discharge_p75&past_days=7&forecast_days=30",
            lat, lon
        )
        guard let raw = try? await fetchJSON(RawFlood.self, urlString: url, timeout: 10) else {
            return FloodResponse(available: false, daily: nil)
        }
        let hasValues = raw.daily?.riverDischarge?.contains(where: { $0 != nil }) ?? false
        return FloodResponse(available: hasValues, daily: raw.daily)
    }

    // MARK: - 6. Multi-Model NWP Comparison (5 Global Models)

    public func fetchMultiModel(lat: Double, lon: Double) async -> MultiModelResponse? {
        let modelIds = WeatherMeta.nwpModels.map(\.id).joined(separator: ",")
        let url = String(
            format: "https://api.open-meteo.com/v1/forecast?latitude=%.5f&longitude=%.5f&hourly=temperature_2m,precipitation,wind_speed_10m,pressure_msl&models=%@&timezone=auto&forecast_days=5",
            lat, lon, modelIds
        )
        guard let data = try? await fetchData(urlString: url, timeout: 12),
              let root = try? JSONSerialization.jsonObject(with: data) as? [String: Any],
              let hourlyObj = root["hourly"] as? [String: Any],
              let times = hourlyObj["time"] as? [String] else {
            return nil
        }
        var hourlyMap: [String: [Double?]] = [:]
        for (k, v) in hourlyObj where k != "time" {
            if let arr = v as? [Any] {
                hourlyMap[k] = arr.map { elem in
                    if let d = elem as? Double { return d }
                    if let i = elem as? Int { return Double(i) }
                    return nil
                }
            }
        }
        return MultiModelResponse(time: times, models: WeatherMeta.nwpModels, hourly: hourlyMap)
    }

    // MARK: - 7. ERA5 Historical Year-Ago Archive

    public func fetchHistoricalComparison(lat: Double, lon: Double) async -> HistoricalComparisonResponse {
        struct RawHist: Codable { let daily: HistoricalComparisonResponse.DailyHistory? }
        var cal = Calendar(identifier: .gregorian)
        cal.timeZone = TimeZone(secondsFromGMT: 0)!
        let start = cal.date(byAdding: .year, value: -1, to: Date()) ?? Date()
        let end = cal.date(byAdding: .day, value: 13, to: start) ?? start
        let df = DateFormatter()
        df.dateFormat = "yyyy-MM-dd"
        df.timeZone = TimeZone(secondsFromGMT: 0)
        let startStr = df.string(from: start)
        let endStr = df.string(from: end)

        let url = String(
            format: "https://archive-api.open-meteo.com/v1/archive?latitude=%.5f&longitude=%.5f&start_date=%@&end_date=%@&daily=temperature_2m_max,temperature_2m_min,precipitation_sum,wind_speed_10m_max&timezone=auto",
            lat, lon, startStr, endStr
        )
        guard let raw = try? await fetchJSON(RawHist.self, urlString: url, timeout: 10),
              let daily = raw.daily, !daily.time.isEmpty else {
            return HistoricalComparisonResponse(available: false, yearAgoDates: [], daily: nil)
        }
        return HistoricalComparisonResponse(available: true, yearAgoDates: daily.time, daily: daily)
    }

    // MARK: - 8. RainViewer Live Doppler Radar Frames

    public func fetchRainViewerFrames() async -> RainViewerData? {
        struct RawRV: Codable {
            struct Frame: Codable { let time: Int; let path: String }
            struct Radar: Codable { let past: [Frame]?; let nowcast: [Frame]? }
            struct Sat: Codable { let infrared: [Frame]? }
            let host: String?
            let radar: Radar?
            let satellite: Sat?
        }
        guard let raw = try? await fetchJSON(RawRV.self, urlString: "https://api.rainviewer.com/public/weather-maps.json", timeout: 8) else {
            return nil
        }
        let past = (raw.radar?.past ?? []).map { RainViewerFrame(time: $0.time, path: $0.path, isNowcast: false) }
        let nowcast = (raw.radar?.nowcast ?? []).map { RainViewerFrame(time: $0.time, path: $0.path, isNowcast: true) }
        let sat = (raw.satellite?.infrared ?? []).map { RainViewerFrame(time: $0.time, path: $0.path, isNowcast: false) }
        return RainViewerData(
            host: raw.host ?? "https://tilecache.rainviewer.com",
            radarFrames: past + nowcast,
            satelliteFrames: sat
        )
    }

    // MARK: - 9. Spatial Weather Grid (7x7 Batch Sampling for Heatmap / Isobars / Wind Particles)

    public func fetchSpatialWeatherGrid(
        minLat rawMinLat: Double,
        maxLat rawMaxLat: Double,
        minLon rawMinLon: Double,
        maxLon rawMaxLon: Double,
        includeAqi: Bool = false,
        gridSize: Int = 7
    ) async -> SpatialGridData? {
        let minLat = max(-80.0, min(80.0, rawMinLat))
        let maxLat = max(-80.0, min(80.0, rawMaxLat))
        let minLon = max(-179.5, min(179.5, rawMinLon))
        let maxLon = max(-179.5, min(179.5, rawMaxLon))
        guard maxLat - minLat >= 0.05, maxLon - minLon >= 0.05 else { return nil }

        var lats: [String] = []
        var lons: [String] = []
        var metas: [(row: Int, col: Int, lat: Double, lon: Double)] = []
        for r in 0..<gridSize {
            let lat = minLat + (maxLat - minLat) * Double(r) / Double(gridSize - 1)
            for c in 0..<gridSize {
                let lon = minLon + (maxLon - minLon) * Double(c) / Double(gridSize - 1)
                lats.append(String(format: "%.3f", lat))
                lons.append(String(format: "%.3f", lon))
                metas.append((r, c, lat, lon))
            }
        }

        let latStr = lats.joined(separator: ",")
        let lonStr = lons.joined(separator: ",")
        let weatherUrl = "https://api.open-meteo.com/v1/forecast?latitude=\(latStr)&longitude=\(lonStr)&current=temperature_2m,relative_humidity_2m,precipitation,weather_code,cloud_cover,pressure_msl,wind_speed_10m,wind_direction_10m&hourly=uv_index&forecast_days=1"
        let aqiUrl = includeAqi ? "https://air-quality-api.open-meteo.com/v1/air-quality?latitude=\(latStr)&longitude=\(lonStr)&current=us_aqi" : nil

        struct GridWeatherItem: Codable {
            struct Cur: Codable {
                let temperature_2m: Double?
                let relative_humidity_2m: Double?
                let precipitation: Double?
                let weather_code: Int?
                let cloud_cover: Double?
                let pressure_msl: Double?
                let wind_speed_10m: Double?
                let wind_direction_10m: Double?
            }
            struct Hourly: Codable { let uv_index: [Double?]? }
            let current: Cur?
            let hourly: Hourly?
        }
        struct GridAqiItem: Codable {
            struct Cur: Codable { let us_aqi: Double? }
            let current: Cur?
        }

        async let wDataTask = fetchData(urlString: weatherUrl, timeout: 12)
        async let aDataTask: Data? = {
            guard let u = aqiUrl else { return nil }
            return try? await self.fetchData(urlString: u, timeout: 10)
        }()

        guard let wData = try? await wDataTask else { return nil }
        let aData = await aDataTask

        let weatherItems: [GridWeatherItem]
        if let arr = try? decoder.decode([GridWeatherItem].self, from: wData) {
            weatherItems = arr
        } else if let single = try? decoder.decode(GridWeatherItem.self, from: wData) {
            weatherItems = [single]
        } else {
            return nil
        }

        var aqiItems: [GridAqiItem]? = nil
        if let ad = aData {
            if let arr = try? decoder.decode([GridAqiItem].self, from: ad) {
                aqiItems = arr
            } else if let single = try? decoder.decode(GridAqiItem.self, from: ad) {
                aqiItems = [single]
            }
        }

        var cal = Calendar(identifier: .gregorian)
        cal.timeZone = TimeZone(secondsFromGMT: 0)!
        let utcHour = cal.component(.hour, from: Date())

        let points: [SpatialGridPoint] = metas.enumerated().map { idx, meta in
            let cur = weatherItems[safe: idx]?.current
            let ws = cur?.wind_speed_10m ?? 0
            let wd = cur?.wind_direction_10m ?? 0
            let rad = (wd + 180.0) * .pi / 180.0
            let u = ws * sin(rad)
            let v = ws * cos(rad)
            let uvArr = weatherItems[safe: idx]?.hourly?.uv_index
            let uvVal: Double
            if let arr = uvArr, !arr.isEmpty {
                uvVal = arr[min(utcHour, arr.count - 1)] ?? 0
            } else {
                uvVal = 0
            }
            let aqiVal = aqiItems?[safe: idx]?.current?.us_aqi
            return SpatialGridPoint(
                lat: meta.lat,
                lon: meta.lon,
                row: meta.row,
                col: meta.col,
                temperature: cur?.temperature_2m ?? 0,
                windSpeed: ws,
                windDir: wd,
                u: u,
                v: v,
                pressure: cur?.pressure_msl ?? 1013.25,
                precipitation: cur?.precipitation ?? 0,
                clouds: cur?.cloud_cover ?? 0,
                humidity: cur?.relative_humidity_2m ?? 50,
                uv: uvVal,
                aqi: aqiVal,
                weatherCode: cur?.weather_code ?? 0
            )
        }

        return SpatialGridData(
            rows: gridSize,
            cols: gridSize,
            minLat: minLat,
            maxLat: maxLat,
            minLon: minLon,
            maxLon: maxLon,
            points: points,
            fetchedAt: Date()
        )
    }

    // MARK: - 10. Global Geocoding & Reverse Geocoding

    public func searchLocations(query: String) async -> [LocationPoint] {
        let q = query.trimmingCharacters(in: .whitespacesAndNewlines)
        guard !q.isEmpty else { return [] }
        let key = q.lowercased()
        if let hit = geocodeCache[key] { return hit }

        guard let encoded = q.addingPercentEncoding(withAllowedCharacters: .urlQueryAllowed) else { return [] }
        let url = "https://geocoding-api.open-meteo.com/v1/search?name=\(encoded)&count=8&language=zh&format=json"

        struct RawSearch: Codable {
            struct Item: Codable {
                let id: Int
                let name: String
                let latitude: Double
                let longitude: Double
                let elevation: Double?
                let country: String?
                let country_code: String?
                let admin1: String?
                let admin2: String?
                let timezone: String?
                let population: Int?
            }
            let results: [Item]?
        }

        guard let raw = try? await fetchJSON(RawSearch.self, urlString: url, timeout: 6) else { return [] }
        let mapped = (raw.results ?? []).map { r -> LocationPoint in
            let parts = [r.country, r.admin1, r.admin2].compactMap { $0 }.filter { !$0.isEmpty && $0 != r.name }
            return LocationPoint(
                id: String(r.id),
                name: r.name,
                sublabel: parts.isEmpty ? String(format: "%.3f, %.3f", r.latitude, r.longitude) : parts.joined(separator: " · "),
                country: r.country,
                countryCode: r.country_code,
                admin1: r.admin1,
                latitude: r.latitude,
                longitude: r.longitude,
                elevation: r.elevation,
                timezone: r.timezone,
                population: r.population,
                source: "open-meteo"
            )
        }
        geocodeCache[key] = mapped
        return mapped
    }

    public func reverseGeocode(lat: Double, lon: Double) async -> LocationPoint {
        let key = String(format: "%.3f,%.3f", lat, lon)
        if let hit = reverseCache[key] { return hit }

        struct BDCResp: Codable {
            struct Info: Codable { let informative: [Item]? }
            struct Item: Codable { let name: String? }
            let countryName: String?
            let countryCode: String?
            let principalSubdivision: String?
            let city: String?
            let locality: String?
            let localityInfo: Info?
        }
        struct PhotonResp: Codable {
            struct Feat: Codable {
                struct Props: Codable {
                    let name: String?
                    let city: String?
                    let district: String?
                    let county: String?
                    let state: String?
                    let country: String?
                    let countrycode: String?
                }
                let properties: Props?
            }
            let features: [Feat]?
        }
        struct ElevResp: Codable { let elevation: [Double]? }

        async let bdc: BDCResp? = try? fetchJSON(
            BDCResp.self,
            urlString: String(format: "https://api.bigdatacloud.net/data/reverse-geocode-client?latitude=%.5f&longitude=%.5f&localityLanguage=zh-Hans", lat, lon),
            timeout: 4
        )
        async let photon: PhotonResp? = try? fetchJSON(
            PhotonResp.self,
            urlString: String(format: "https://photon.komoot.io/reverse?lon=%.5f&lat=%.5f", lon, lat),
            timeout: 4
        )
        async let elev: ElevResp? = try? fetchJSON(
            ElevResp.self,
            urlString: String(format: "https://api.open-meteo.com/v1/elevation?latitude=%.5f&longitude=%.5f", lat, lon),
            timeout: 4
        )

        let (bdcRes, photonRes, elevRes) = await (bdc, photon, elev)
        let elevation = elevRes?.elevation?.first

        if let b = bdcRes {
            let country = b.countryName == "中华人民共和国" ? "中国" : b.countryName
            let primary = [b.locality, b.city, b.principalSubdivision, b.localityInfo?.informative?.first(where: { !($0.name ?? "").isEmpty })?.name]
                .compactMap { $0 }
                .first(where: { !$0.isEmpty })
            if let p = primary {
                var sec: [String] = []
                for item in [country, b.principalSubdivision, b.city].compactMap({ $0 }) {
                    if !item.isEmpty && item != p && !sec.contains(item) { sec.append(item) }
                }
                let result = LocationPoint(
                    name: p,
                    sublabel: sec.isEmpty ? "自定义坐标点" : sec.joined(separator: " · "),
                    country: country,
                    countryCode: b.countryCode,
                    admin1: b.principalSubdivision,
                    latitude: lat,
                    longitude: lon,
                    elevation: elevation,
                    source: "open-meteo"
                )
                reverseCache[key] = result
                return result
            }
        }

        if let props = photonRes?.features?.first?.properties {
            let primary = [props.district, props.city, props.county, props.name, props.state]
                .compactMap { $0 }
                .first(where: { !$0.isEmpty })
            if let p = primary {
                var sec: [String] = []
                for item in [props.country, props.state, props.city].compactMap({ $0 }) {
                    if !item.isEmpty && item != p && !sec.contains(item) { sec.append(item) }
                }
                let result = LocationPoint(
                    name: p,
                    sublabel: sec.isEmpty ? "自定义坐标点" : sec.joined(separator: " · "),
                    country: props.country,
                    countryCode: props.countrycode,
                    admin1: props.state,
                    latitude: lat,
                    longitude: lon,
                    elevation: elevation,
                    source: "open-meteo"
                )
                reverseCache[key] = result
                return result
            }
        }

        let fallback = LocationPoint(
            name: String(format: "观测点 %.3f°, %.3f°", lat, lon),
            sublabel: "海洋或无人区精确经纬度坐标",
            latitude: lat,
            longitude: lon,
            elevation: elevation,
            source: "open-meteo"
        )
        reverseCache[key] = fallback
        return fallback
    }
}
