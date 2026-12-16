import Foundation
import SwiftUI
import Observation
import WidgetKit

// MARK: - Adaptive Bottom Tabs per Engine

public enum OpenMeteoTab: String, CaseIterable, Identifiable {
    case hero = "实况"
    case map = "图层地球"
    case forecast = "预报"
    case deep = "深度观测"

    public var id: String { rawValue }
    public var sfSymbol: String {
        switch self {
        case .hero: return "sparkles"
        case .map: return "globe.asia.australia.fill"
        case .forecast: return "chart.xyaxis.line"
        case .deep: return "waveform.path.ecg.rectangle"
        }
    }
}

public enum QWeatherTab: String, CaseIterable, Identifiable {
    case hero = "实况"
    case forecast = "预报"
    case indicesAir = "预警空气"
    case astroGeo = "天文景区"

    public var id: String { rawValue }
    public var sfSymbol: String {
        switch self {
        case .hero: return "sparkles"
        case .forecast: return "chart.xyaxis.line"
        case .indicesAir: return "shield.lefthalf.filled"
        case .astroGeo: return "moon.stars.fill"
        }
    }
}

public struct StationMiniPreview: Codable, Sendable {
    public let tempC: Double
    public let conditionText: String
    public let symbolName: String
    public let updatedAt: Date
}

// MARK: - ObservatoryStore

@MainActor
@Observable
public final class ObservatoryStore {
    private enum StorageKey {
        static let favorites = "aether_ios_favorites_v1"
        static let history = "aether_ios_history_v1"
        static let units = "aether_ios_units_v1"
        static let lastLocation = "aether_ios_last_loc_v1"
        static let forecastModel = "aether_ios_model_v1"
        static let miniPreviews = "aether_ios_mini_previews_v1"
    }

    // Core State
    public var location: LocationPoint
    public var forecastModel: ForecastModelId
    public var units: UnitSettings
    public var apiKeys: ExternalApiKeys
    public var favorites: [LocationPoint]
    public var searchHistory: [LocationPoint]
    public var miniPreviews: [String: StationMiniPreview]
    public var sceneOverride: SceneOverride = .auto

    // Navigation & Sheets
    public var openMeteoTab: OpenMeteoTab = .hero
    public var qweatherTab: QWeatherTab = .hero
    public var isCityManagerPresented = false
    public var isSettingsPresented = false
    public var isRawTelemetryPresented = false

    // Open-Meteo Data State
    public var bundle: FullWeatherBundle?
    public var streamProgress: StreamProgressState = .idle
    public var errorMessage: String?

    // QWeather Data State
    public var qweatherData: QWeatherLocationData?
    public var qweatherLoadingModules: Set<String> = []

    // Toast
    public var toastMessage: String?
    private var toastTask: Task<Void, Never>?

    // Task Cancellation Handles (Strict Engine Isolation)
    private var openMeteoTask: Task<Void, Never>?
    private var qweatherTask: Task<Void, Never>?
    private var reverseGeocodeTask: Task<Void, Never>?
    private let locationManager = LocationManager()

    // Computed Engine Properties
    public var qweatherConfig: QWeatherConfig {
        QWeatherConfig(apiKey: apiKeys.qweather, apiHost: apiKeys.qweatherHost)
    }

    public var isQWeatherConfigured: Bool { qweatherConfig.isConfigured }
    public var isQWeatherMode: Bool { forecastModel == .qweather }
    public var defaultModelId: ForecastModelId { isQWeatherConfigured ? .qweather : .bestMatch }

    public var isAnyLoading: Bool {
        isQWeatherMode ? !qweatherLoadingModules.isEmpty : streamProgress.phase != .idle
    }

    public var activeModelOption: ForecastModelOption {
        WeatherMeta.modelMeta(forecastModel)
    }

    public var isFavorite: Bool {
        favorites.contains { $0.isSameCoords(as: location, tolerance: 0.02) }
    }

    // Sky Engine Drivers (Strictly driven by active engine)
    public var activeScene: SkySceneType {
        if isQWeatherMode {
            guard let now = qweatherData?.now else {
                return sceneOverride.explicitScene ?? .clearDay
            }
            let wmo = WeatherMeta.qweatherCodeToWmo(now.conditionCode)
            let isDay = WeatherMeta.isQWeatherNightCode(now.conditionCode) ? 0 : 1
            let sr = qweatherData?.astronomy?.sunrise ?? qweatherData?.daily.first?.sunrise
            let ss = qweatherData?.astronomy?.sunset ?? qweatherData?.daily.first?.sunset
            return WeatherMeta.resolveEffectiveScene(
                override: sceneOverride,
                weatherCode: wmo,
                isDay: isDay,
                localTimeIso: now.obsTime,
                sunriseIso: sr,
                sunsetIso: ss
            )
        } else {
            guard let b = bundle else {
                return sceneOverride.explicitScene ?? .clearDay
            }
            let c = b.forecast.current
            return WeatherMeta.resolveEffectiveScene(
                override: sceneOverride,
                weatherCode: c.weatherCode,
                isDay: c.isDay,
                localTimeIso: c.time,
                sunriseIso: b.forecast.daily.sunrise?.first,
                sunsetIso: b.forecast.daily.sunset?.first
            )
        }
    }

    public var skyCloudCover: Double {
        if isQWeatherMode { return qweatherData?.now?.cloudCover ?? 30 }
        return bundle?.forecast.current.cloudCover ?? 30
    }

    public var skyWindSpeedKmh: Double {
        if isQWeatherMode { return qweatherData?.now?.windSpeedKmh ?? 12 }
        return bundle?.forecast.current.windSpeed10m ?? 12
    }

    public init() {
        let loadedKeys = KeychainStore.loadApiKeys()
        self.apiKeys = loadedKeys
        self.units = Self.loadJSON(StorageKey.units) ?? UnitSettings()
        self.favorites = Self.loadJSON(StorageKey.favorites) ?? [
            WeatherMeta.featuredLocations[0],
            WeatherMeta.featuredLocations[1],
            WeatherMeta.featuredLocations[2]
        ]
        self.searchHistory = Self.loadJSON(StorageKey.history) ?? []
        self.miniPreviews = Self.loadJSON(StorageKey.miniPreviews) ?? [:]
        self.location = Self.loadJSON(StorageKey.lastLocation) ?? WeatherMeta.featuredLocations[0]

        let qwReady = QWeatherConfig(apiKey: loadedKeys.qweather, apiHost: loadedKeys.qweatherHost).isConfigured
        if qwReady {
            self.forecastModel = .qweather
        } else if let savedRaw = UserDefaults.standard.string(forKey: StorageKey.forecastModel),
                  let savedModel = ForecastModelId(rawValue: savedRaw),
                  savedModel != .qweather {
            self.forecastModel = savedModel
        } else {
            self.forecastModel = .bestMatch
        }
    }

    public func bootstrapIfNeeded() {
        if isQWeatherMode {
            if qweatherData == nil && isQWeatherConfigured {
                loadQWeather(for: location, forceRefresh: false)
            }
        } else if bundle == nil {
            loadOpenMeteo(for: location, modelId: forecastModel, forceRefresh: false)
        }
    }

    // MARK: - Toast

    public func showToast(_ message: String) {
        toastMessage = message
        toastTask?.cancel()
        toastTask = Task { [weak self] in
            try? await Task.sleep(nanoseconds: 2_800_000_000)
            guard !Task.isCancelled else { return }
            if self?.toastMessage == message {
                self?.toastMessage = nil
            }
        }
    }

    // MARK: - Persistence Helpers

    private static func loadJSON<T: Decodable>(_ key: String) -> T? {
        guard let data = UserDefaults.standard.data(forKey: key) else { return nil }
        return try? JSONDecoder().decode(T.self, from: data)
    }

    private static func saveJSON<T: Encodable>(_ value: T, key: String) {
        guard let data = try? JSONEncoder().encode(value) else { return }
        UserDefaults.standard.set(data, forKey: key)
    }

    private func persistLastLocation(_ loc: LocationPoint) {
        guard !loc.isPlaceholder else { return }
        Self.saveJSON(loc, key: StorageKey.lastLocation)
    }

    public func recordHistory(_ loc: LocationPoint) {
        guard !loc.isPlaceholder else { return }
        var next = searchHistory.filter { !$0.isSameCoords(as: loc, tolerance: 0.02) }
        next.insert(loc, at: 0)
        if next.count > 8 { next = Array(next.prefix(8)) }
        searchHistory = next
        Self.saveJSON(next, key: StorageKey.history)
    }

    public func removeHistoryItem(_ loc: LocationPoint) {
        searchHistory.removeAll { $0.isSameCoords(as: loc, tolerance: 0.02) }
        Self.saveJSON(searchHistory, key: StorageKey.history)
    }

    public func clearHistory() {
        searchHistory = []
        UserDefaults.standard.removeObject(forKey: StorageKey.history)
    }

    public func toggleFavorite() {
        HapticsEngine.impact(.light)
        if isFavorite {
            favorites.removeAll { $0.isSameCoords(as: location, tolerance: 0.02) }
            showToast("已取消收藏 \(location.name)")
        } else {
            favorites.insert(location, at: 0)
            if favorites.count > 12 { favorites = Array(favorites.prefix(12)) }
            HapticsEngine.notify(.success)
            showToast("已收藏站点：\(location.name)")
        }
        Self.saveJSON(favorites, key: StorageKey.favorites)
    }

    public func removeFavorite(at offsets: IndexSet) {
        favorites.remove(atOffsets: offsets)
        Self.saveJSON(favorites, key: StorageKey.favorites)
    }

    public func moveFavorite(from source: IndexSet, to destination: Int) {
        favorites.move(fromOffsets: source, toOffset: destination)
        Self.saveJSON(favorites, key: StorageKey.favorites)
    }

    public func updateUnits(_ next: UnitSettings) {
        units = next
        Self.saveJSON(next, key: StorageKey.units)
        HapticsEngine.selection()
    }

    // MARK: - Location Selection & GPS

    public func selectLocation(_ loc: LocationPoint) {
        HapticsEngine.impact(.medium)
        recordHistory(loc)
        location = loc
        persistLastLocation(loc)
        if isQWeatherMode {
            loadQWeather(for: loc, forceRefresh: false)
        } else {
            loadOpenMeteo(for: loc, modelId: forecastModel, forceRefresh: false)
        }
    }

    public func selectCoordinates(lat: Double, lon: Double) {
        HapticsEngine.impact(.rigid)
        let placeholder = LocationPoint(
            name: String(format: "坐标 %.3f°, %.3f°", lat, lon),
            sublabel: "正在解析地名与高程...",
            latitude: lat,
            longitude: lon
        )
        location = placeholder
        reverseGeocodeTask?.cancel()

        if isQWeatherMode {
            loadQWeather(for: placeholder, forceRefresh: false)
            if isQWeatherConfigured {
                let cfg = qweatherConfig
                reverseGeocodeTask = Task { [weak self] in
                    let resolved = await QWeatherService.shared.reverseGeocode(config: cfg, lat: lat, lon: lon)
                    guard !Task.isCancelled, let self else { return }
                    if self.location.isSameCoords(as: placeholder) {
                        self.location = resolved
                        self.recordHistory(resolved)
                        self.persistLastLocation(resolved)
                    }
                }
            }
        } else {
            loadOpenMeteo(for: placeholder, modelId: forecastModel, forceRefresh: false)
            reverseGeocodeTask = Task { [weak self] in
                let resolved = await OpenMeteoService.shared.reverseGeocode(lat: lat, lon: lon)
                guard !Task.isCancelled, let self else { return }
                if self.location.isSameCoords(as: placeholder) {
                    var enriched = resolved
                    enriched.elevation = self.location.elevation ?? resolved.elevation
                    enriched.timezone = self.location.timezone ?? resolved.timezone
                    self.location = enriched
                    self.recordHistory(enriched)
                    self.persistLastLocation(enriched)
                    if var b = self.bundle, b.location.isSameCoords(as: placeholder) {
                        b.location = enriched
                        self.bundle = b
                        self.syncWidgetFromOpenMeteo(b)
                    }
                }
            }
        }
    }

    public func locateCurrentDevice() {
        HapticsEngine.impact(.medium)
        showToast("正在获取设备 GPS 精确经纬度...")
        Task { [weak self] in
            guard let self else { return }
            do {
                let coord = try await self.locationManager.requestCurrentCoordinate()
                let lat = (coord.latitude * 100000).rounded() / 100000
                let lon = (coord.longitude * 100000).rounded() / 100000
                self.selectCoordinates(lat: lat, lon: lon)
                HapticsEngine.notify(.success)
            } catch {
                HapticsEngine.notify(.warning)
                self.showToast(error.localizedDescription)
            }
        }
    }

    public func refreshActiveEngine() {
        HapticsEngine.impact(.light)
        if isQWeatherMode {
            Task {
                await QWeatherService.shared.clearCache()
                await MainActor.run {
                    self.loadQWeather(for: self.location, forceRefresh: true)
                }
            }
        } else {
            loadOpenMeteo(for: location, modelId: forecastModel, forceRefresh: true)
        }
    }

    // MARK: - Strict Dual-Engine & Model Switching

    public func changeModel(_ nextModel: ForecastModelId) {
        guard nextModel != forecastModel else { return }
        HapticsEngine.impact(.medium)

        if nextModel == .qweather {
            // Strictly abort any running Open-Meteo requests
            openMeteoTask?.cancel()
            streamProgress = .idle
            errorMessage = nil
            forecastModel = .qweather
            UserDefaults.standard.set(ForecastModelId.qweather.rawValue, forKey: StorageKey.forecastModel)

            if !isQWeatherConfigured {
                isSettingsPresented = true
                showToast("请先配置和风专属 API Host 与 Key / JWT 以启用和风全站模式")
            } else {
                showToast("已切换至和风气象 QWeather 全站模式")
                loadQWeather(for: location, forceRefresh: false)
            }
            return
        }

        // Switching TO an Open-Meteo model — strictly abort QWeather requests
        qweatherTask?.cancel()
        qweatherLoadingModules = []
        forecastModel = nextModel
        UserDefaults.standard.set(nextModel.rawValue, forKey: StorageKey.forecastModel)

        let meta = WeatherMeta.modelMeta(nextModel)

        // Fast path: if secondary modules for same coordinate are already present, only refetch core forecast
        if let existing = bundle, existing.location.isSameCoords(as: location), streamProgress.phase == .idle {
            openMeteoTask?.cancel()
            openMeteoTask = Task { [weak self] in
                guard let self else { return }
                if let cached = await OpenMeteoService.shared.getCachedBundle(lat: location.latitude, lon: location.longitude, modelId: nextModel),
                   cached.isFresh {
                    var b = cached.bundle
                    b.location = self.location
                    self.bundle = b
                    self.errorMessage = nil
                    self.streamProgress = .idle
                    self.syncWidgetFromOpenMeteo(b)
                    self.showToast("已切换气象模型：\(meta.name)")
                    return
                }
                self.errorMessage = nil
                self.streamProgress = StreamProgressState(phase: .core, completed: 0, total: 1, pending: [.forecast], targetName: "\(location.name) · \(meta.shortName)")
                do {
                    let core = try await OpenMeteoService.shared.fetchCoreForecast(lat: location.latitude, lon: location.longitude, modelId: nextModel)
                    guard !Task.isCancelled else { return }
                    var updated = existing
                    updated.modelId = nextModel
                    updated.forecast = core
                    updated.fetchedAt = Date()
                    self.bundle = updated
                    await OpenMeteoService.shared.setCachedBundle(updated)
                    self.streamProgress = .idle
                    self.syncWidgetFromOpenMeteo(updated)
                    self.showToast("已切换气象模型：\(meta.name)")
                } catch {
                    guard !Task.isCancelled else { return }
                    self.streamProgress = .idle
                    self.errorMessage = error.localizedDescription
                }
            }
            return
        }

        loadOpenMeteo(for: location, modelId: nextModel, forceRefresh: false)
        showToast("正在切换气象模型：\(meta.name)")
    }

    public func saveApiKeys(_ next: ExternalApiKeys) {
        let wasConfigured = isQWeatherConfigured
        let nowConfigured = QWeatherConfig(apiKey: next.qweather, apiHost: next.qweatherHost).isConfigured

        apiKeys = next
        KeychainStore.saveApiKeys(next)
        Task { await QWeatherService.shared.clearCache() }

        if nowConfigured && (!wasConfigured || forecastModel != .qweather) {
            openMeteoTask?.cancel()
            streamProgress = .idle
            errorMessage = nil
            forecastModel = .qweather
            UserDefaults.standard.set(ForecastModelId.qweather.rawValue, forKey: StorageKey.forecastModel)
            showToast("和风配置已生效，已默认切换为和风气象全站模式")
            loadQWeather(for: location, forceRefresh: true)
        } else if nowConfigured && forecastModel == .qweather {
            loadQWeather(for: location, forceRefresh: true)
            showToast("和风凭据已更新并刷新实况")
        } else if !nowConfigured && forecastModel == .qweather {
            forecastModel = .bestMatch
            UserDefaults.standard.set(ForecastModelId.bestMatch.rawValue, forKey: StorageKey.forecastModel)
            loadOpenMeteo(for: location, modelId: .bestMatch, forceRefresh: false)
            showToast("已清除和风配置，自动切回零 Key Open-Meteo 模式")
        } else {
            showToast("API Key 配置已加密存入 Keychain")
        }
    }

    // MARK: - Open-Meteo 7-Endpoint Concurrent Streaming Loader

    private func loadOpenMeteo(for loc: LocationPoint, modelId: ForecastModelId, forceRefresh: Bool) {
        guard modelId != .qweather else { return }
        openMeteoTask?.cancel()
        errorMessage = nil

        openMeteoTask = Task { [weak self] in
            guard let self else { return }

            if !forceRefresh,
               let cached = await OpenMeteoService.shared.getCachedBundle(lat: loc.latitude, lon: loc.longitude, modelId: modelId) {
                var mergedLoc = loc
                if loc.isPlaceholder && !cached.bundle.location.isPlaceholder {
                    mergedLoc = cached.bundle.location
                }
                var b = cached.bundle
                b.location = mergedLoc
                self.bundle = b
                self.location = mergedLoc
                self.syncWidgetFromOpenMeteo(b)
                if cached.isFresh {
                    self.streamProgress = .idle
                    return
                }
            }

            var pending = Set(WeatherModuleKey.allCases)
            self.streamProgress = StreamProgressState(phase: .core, completed: 0, total: 7, pending: pending, targetName: loc.name)

            let lat = loc.latitude
            let lon = loc.longitude

            // Fire all 7 Open-Meteo endpoints simultaneously at t = 0ms!
            let coreTask = Task { try await OpenMeteoService.shared.fetchCoreForecast(lat: lat, lon: lon, modelId: modelId) }
            let aqTask = Task { await OpenMeteoService.shared.fetchAirQuality(lat: lat, lon: lon) }
            let plTask = Task { await OpenMeteoService.shared.fetchPressureLevels(lat: lat, lon: lon) }
            let mmTask = Task { await OpenMeteoService.shared.fetchMultiModel(lat: lat, lon: lon) }
            let marTask = Task { await OpenMeteoService.shared.fetchMarineWeather(lat: lat, lon: lon) }
            let fldTask = Task { await OpenMeteoService.shared.fetchFloodData(lat: lat, lon: lon) }
            let hisTask = Task { await OpenMeteoService.shared.fetchHistoricalComparison(lat: lat, lon: lon) }

            let cancelAll: @Sendable () -> Void = {
                coreTask.cancel(); aqTask.cancel(); plTask.cancel()
                mmTask.cancel(); marTask.cancel(); fldTask.cancel(); hisTask.cancel()
            }

            // Stage 1: Paint immediately once core forecast arrives
            let core: CoreForecastResponse
            do {
                core = try await withTaskCancellationHandler {
                    try await coreTask.value
                } onCancel: {
                    cancelAll()
                }
            } catch {
                cancelAll()
                guard !Task.isCancelled else { return }
                self.streamProgress = .idle
                self.errorMessage = error.localizedDescription
                return
            }
            guard !Task.isCancelled else { cancelAll(); return }

            pending.remove(.forecast)
            var currentLoc = self.location.isSameCoords(as: loc) ? self.location : loc
            currentLoc.elevation = core.elevation ?? currentLoc.elevation
            currentLoc.timezone = core.timezone ?? currentLoc.timezone

            var currentBundle = FullWeatherBundle(
                location: currentLoc,
                modelId: modelId,
                forecast: core,
                pressureLevels: nil,
                airQuality: nil,
                marine: nil,
                flood: nil,
                multiModel: nil,
                historical: nil,
                fetchedAt: Date()
            )
            self.location = currentLoc
            self.bundle = currentBundle
            self.persistLastLocation(currentLoc)
            self.streamProgress = StreamProgressState(phase: .streaming, completed: 7 - pending.count, total: 7, pending: pending, targetName: currentLoc.name)
            self.syncWidgetFromOpenMeteo(currentBundle)

            // Stage 2: Stream secondary modules independently as each resolves
            await withTaskCancellationHandler {
                await withTaskGroup(of: (WeatherModuleKey, AnySendableModule).self) { group in
                    group.addTask { (.airQuality, .airQuality(await aqTask.value)) }
                    group.addTask { (.pressureLevels, .pressureLevels(await plTask.value)) }
                    group.addTask { (.multiModel, .multiModel(await mmTask.value)) }
                    group.addTask { (.marine, .marine(await marTask.value)) }
                    group.addTask { (.flood, .flood(await fldTask.value)) }
                    group.addTask { (.historical, .historical(await hisTask.value)) }

                    for await (key, payload) in group {
                        guard !Task.isCancelled else { break }
                        pending.remove(key)
                        switch payload {
                        case .airQuality(let v): currentBundle.airQuality = v
                        case .pressureLevels(let v): currentBundle.pressureLevels = v
                        case .multiModel(let v): currentBundle.multiModel = v
                        case .marine(let v): currentBundle.marine = v
                        case .flood(let v): currentBundle.flood = v
                        case .historical(let v): currentBundle.historical = v
                        }
                        if self.location.isSameCoords(as: loc), !self.location.isPlaceholder {
                            currentBundle.location = self.location
                        }
                        currentBundle.fetchedAt = Date()
                        self.bundle = currentBundle
                        self.streamProgress = StreamProgressState(
                            phase: pending.isEmpty ? .idle : .streaming,
                            completed: 7 - pending.count,
                            total: 7,
                            pending: pending,
                            targetName: currentBundle.location.name
                        )
                        if key == .airQuality {
                            self.syncWidgetFromOpenMeteo(currentBundle)
                        }
                    }
                }
            } onCancel: {
                cancelAll()
            }

            if !Task.isCancelled {
                await OpenMeteoService.shared.setCachedBundle(currentBundle)
                self.streamProgress = .idle
            }
        }
    }

    // MARK: - Pure QWeather Streaming Loader (Zero Open-Meteo Requests)

    private func loadQWeather(for loc: LocationPoint, forceRefresh: Bool) {
        guard isQWeatherMode, isQWeatherConfigured else {
            qweatherTask?.cancel()
            qweatherLoadingModules = []
            return
        }

        qweatherTask?.cancel()
        let cfg = qweatherConfig
        let lat = loc.latitude
        let lon = loc.longitude
        let coordKey = "\(QWeatherService.fmtCoord(lat)),\(QWeatherService.fmtCoord(lon))"

        qweatherLoadingModules = ["core", "forecast", "airQuality", "astronomy", "poi"]
        if qweatherData?.coordKey != coordKey {
            qweatherData = QWeatherLocationData(
                coordKey: coordKey,
                geoLocation: nil,
                now: nil,
                hourly: [],
                daily: [],
                minutely: nil,
                alerts: nil,
                indices: nil,
                airQuality: nil,
                astronomy: nil,
                nearbyPois: [],
                fetchedModules: .init(),
                error: nil,
                fetchedAt: Date()
            )
        }

        qweatherTask = Task { [weak self] in
            guard let self else { return }

            // Stage 1: Core QWeather endpoints in parallel
            async let geoTask = try? QWeatherService.shared.cityLookup(config: cfg, locationQuery: QWeatherService.fmtLonLat(lon: lon, lat: lat), number: 1).first
            async let nowTask: Result<QWeatherNowData, Error> = {
                do { return .success(try await QWeatherService.shared.fetchNow(config: cfg, lat: lat, lon: lon)) }
                catch { return .failure(error) }
            }()
            async let alertTask = try? QWeatherService.shared.fetchAlerts(config: cfg, lat: lat, lon: lon)
            async let minTask = try? QWeatherService.shared.fetchMinutely(config: cfg, lat: lat, lon: lon)
            async let idxTask = try? QWeatherService.shared.fetchIndices(config: cfg, lat: lat, lon: lon, days: "1d")

            let (geo, nowResult, alerts, minutely, indices) = await (geoTask, nowTask, alertTask, minTask, idxTask)
            guard !Task.isCancelled else { return }

            var nowVal: QWeatherNowData? = nil
            var firstErr: String? = nil
            switch nowResult {
            case .success(let v): nowVal = v
            case .failure(let e):
                if geo == nil && alerts == nil {
                    firstErr = e.localizedDescription
                }
            }

            if var cur = self.qweatherData, cur.coordKey == coordKey {
                cur.geoLocation = geo
                cur.now = nowVal
                cur.alerts = alerts
                cur.minutely = minutely
                cur.indices = indices
                cur.fetchedModules.core = true
                cur.error = firstErr
                cur.fetchedAt = Date()
                self.qweatherData = cur
                self.syncWidgetFromQWeather(cur)
            }
            self.qweatherLoadingModules.remove("core")

            if firstErr != nil {
                self.qweatherLoadingModules = []
                return
            }

            // Stage 2: Stream Forecast, Air Quality, Astronomy, Scenic POI independently
            await withTaskGroup(of: Void.self) { group in
                group.addTask { @MainActor [weak self] in
                    async let h = (try? QWeatherService.shared.fetchHourly(config: cfg, lat: lat, lon: lon, hours: 48)) ?? []
                    async let d = (try? QWeatherService.shared.fetchDaily(config: cfg, lat: lat, lon: lon, days: 7)) ?? []
                    let (hourly, daily) = await (h, d)
                    guard !Task.isCancelled, let self else { return }
                    if var cur = self.qweatherData, cur.coordKey == coordKey {
                        cur.hourly = hourly
                        cur.daily = daily
                        cur.fetchedModules.forecast = true
                        self.qweatherData = cur
                        self.syncWidgetFromQWeather(cur)
                    }
                    self.qweatherLoadingModules.remove("forecast")
                }

                group.addTask { @MainActor [weak self] in
                    let aq = await QWeatherService.shared.fetchAirQuality(config: cfg, lat: lat, lon: lon)
                    guard !Task.isCancelled, let self else { return }
                    if var cur = self.qweatherData, cur.coordKey == coordKey {
                        cur.airQuality = aq
                        cur.fetchedModules.airQuality = true
                        self.qweatherData = cur
                        self.syncWidgetFromQWeather(cur)
                    }
                    self.qweatherLoadingModules.remove("airQuality")
                }

                group.addTask { @MainActor [weak self] in
                    let astro = await QWeatherService.shared.fetchAstronomy(config: cfg, lat: lat, lon: lon, elevationM: loc.elevation)
                    guard !Task.isCancelled, let self else { return }
                    if var cur = self.qweatherData, cur.coordKey == coordKey {
                        cur.astronomy = astro
                        cur.fetchedModules.astronomy = true
                        self.qweatherData = cur
                    }
                    self.qweatherLoadingModules.remove("astronomy")
                }

                group.addTask { @MainActor [weak self] in
                    let pois = (try? await QWeatherService.shared.poiRange(config: cfg, lat: lat, lon: lon, radiusKm: 30, number: 12)) ?? []
                    guard !Task.isCancelled, let self else { return }
                    if var cur = self.qweatherData, cur.coordKey == coordKey {
                        cur.nearbyPois = pois
                        cur.fetchedModules.poi = true
                        self.qweatherData = cur
                    }
                    self.qweatherLoadingModules.remove("poi")
                }
            }
        }
    }

    // MARK: - WidgetKit & Mini-Preview Sync

    private func recordMiniPreview(for loc: LocationPoint, tempC: Double, condition: String, symbol: String) {
        let key = String(format: "%.2f,%.2f", loc.latitude, loc.longitude)
        miniPreviews[key] = StationMiniPreview(tempC: tempC, conditionText: condition, symbolName: symbol, updatedAt: Date())
        Self.saveJSON(miniPreviews, key: StorageKey.miniPreviews)
    }

    public func preview(for loc: LocationPoint) -> StationMiniPreview? {
        let key = String(format: "%.2f,%.2f", loc.latitude, loc.longitude)
        return miniPreviews[key]
    }

    private func syncWidgetFromOpenMeteo(_ b: FullWeatherBundle) {
        let c = b.forecast.current
        let wmo = WeatherMeta.wmoMeta(code: c.weatherCode, isDay: c.isDay)
        recordMiniPreview(for: b.location, tempC: c.temperature2m, condition: wmo.zh, symbol: wmo.sfSymbol)

        let prefix = String(c.time.prefix(13))
        let startIdx = b.forecast.hourly.time.firstIndex(where: { $0.hasPrefix(prefix) }) ?? 0
        var chips: [AetherWidgetSnapshot.HourlyChip] = []
        for offset in 0..<5 {
            let idx = startIdx + offset
            guard let t = b.forecast.hourly.time[safe: idx],
                  let temp = b.forecast.hourly.temperature2m[safe: idx] ?? nil else { continue }
            let code = b.forecast.hourly.weatherCode?[safe: idx] ?? nil
            let isDay = b.forecast.hourly.isDay?[safe: idx] ?? 1
            let prob = b.forecast.hourly.precipitationProbability?[safe: idx] ?? nil
            let meta = WeatherMeta.wmoMeta(code: code, isDay: isDay ?? 1)
            let hhmm = t.count >= 16 ? String(t.dropFirst(11).prefix(5)) : t
            chips.append(.init(timeLabel: hhmm, tempC: temp, symbolName: meta.sfSymbol, precipProb: prob.map { Int($0.rounded()) }))
        }

        let aqiVal = b.airQuality?.current.usAqi.map { Int($0.rounded()) }
        let snap = AetherWidgetSnapshot(
            cityName: b.location.name,
            sublabel: b.location.sublabel,
            engineLabel: WeatherMeta.modelMeta(b.modelId).shortName,
            isQWeather: false,
            tempC: c.temperature2m,
            feelsLikeC: c.apparentTemperature,
            highC: b.forecast.daily.temperature2mMax?.first ?? nil,
            lowC: b.forecast.daily.temperature2mMin?.first ?? nil,
            conditionText: wmo.zh,
            symbolName: wmo.sfSymbol,
            sceneRaw: activeScene.rawValue,
            aqiValue: aqiVal,
            aqiLabel: aqiVal.map { WeatherMeta.aqiMeta(Double($0)).label },
            windKmh: c.windSpeed10m,
            humidity: Int(c.relativeHumidity2m.rounded()),
            updatedAt: Date(),
            hourly: chips
        )
        AetherSharedContainer.save(snap)
        WidgetCenter.shared.reloadAllTimelines()
    }

    private func syncWidgetFromQWeather(_ data: QWeatherLocationData) {
        guard let now = data.now else { return }
        let wmo = WeatherMeta.qweatherCodeToWmo(now.conditionCode)
        let isDay = WeatherMeta.isQWeatherNightCode(now.conditionCode) ? 0 : 1
        let meta = WeatherMeta.wmoMeta(code: wmo, isDay: isDay)
        recordMiniPreview(for: location, tempC: now.temp, condition: now.conditionText, symbol: meta.sfSymbol)

        let chips: [AetherWidgetSnapshot.HourlyChip] = data.hourly.prefix(5).map { h in
            let hw = WeatherMeta.qweatherCodeToWmo(h.conditionCode)
            let hd = WeatherMeta.isQWeatherNightCode(h.conditionCode) ? 0 : 1
            let hm = WeatherMeta.wmoMeta(code: hw, isDay: hd)
            let hhmm = h.fxTime.count >= 16 ? String(h.fxTime.dropFirst(11).prefix(5)) : h.fxTime
            return .init(timeLabel: hhmm, tempC: h.temp, symbolName: hm.sfSymbol, precipProb: h.pop.map { Int($0.rounded()) })
        }

        let primaryAqi = data.airQuality?.current?.indexes.first
        let snap = AetherWidgetSnapshot(
            cityName: data.geoLocation?.name ?? location.name,
            sublabel: location.sublabel,
            engineLabel: "和风气象",
            isQWeather: true,
            tempC: now.temp,
            feelsLikeC: now.feelsLike,
            highC: data.daily.first?.tempMax,
            lowC: data.daily.first?.tempMin,
            conditionText: now.conditionText,
            symbolName: meta.sfSymbol,
            sceneRaw: activeScene.rawValue,
            aqiValue: primaryAqi.map { Int($0.aqi.rounded()) },
            aqiLabel: primaryAqi?.category,
            windKmh: now.windSpeedKmh,
            humidity: Int(now.humidity.rounded()),
            updatedAt: Date(),
            hourly: chips
        )
        AetherSharedContainer.save(snap)
        WidgetCenter.shared.reloadAllTimelines()
    }
}

private enum AnySendableModule: Sendable {
    case airQuality(AirQualityResponse?)
    case pressureLevels(PressureLevelsResponse?)
    case multiModel(MultiModelResponse?)
    case marine(MarineResponse)
    case flood(FloodResponse)
    case historical(HistoricalComparisonResponse)
}
