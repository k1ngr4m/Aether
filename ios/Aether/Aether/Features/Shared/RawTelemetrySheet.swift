import SwiftUI

public struct RawTelemetrySheet: View {
    @Bindable public var store: ObservatoryStore
    @Environment(\.dismiss) private var dismiss
    @State private var searchText = ""

    public init(store: ObservatoryStore) {
        self.store = store
    }

    private struct TelemetryEntry: Identifiable {
        let id = UUID()
        let category: String
        let key: String
        let value: String
    }

    private var entries: [TelemetryEntry] {
        var list: [TelemetryEntry] = []
        if store.isQWeatherMode {
            if let q = store.qweatherData {
                if let n = q.now {
                    list.append(contentsOf: [
                        .init(category: "实况 Weather \(n.sourceVersion)", key: "temp", value: "\(n.temp) °C"),
                        .init(category: "实况 Weather \(n.sourceVersion)", key: "feelsLike", value: "\(n.feelsLike) °C"),
                        .init(category: "实况 Weather \(n.sourceVersion)", key: "condition", value: "\(n.conditionText) (#\(n.conditionCode))"),
                        .init(category: "实况 Weather \(n.sourceVersion)", key: "humidity", value: "\(n.humidity) %"),
                        .init(category: "实况 Weather \(n.sourceVersion)", key: "windSpeed", value: "\(n.windSpeedKmh) km/h (\(n.windDir) \(n.windScale))"),
                        .init(category: "实况 Weather \(n.sourceVersion)", key: "pressure", value: "\(n.pressureHpa) hPa"),
                        .init(category: "实况 Weather \(n.sourceVersion)", key: "precip", value: "\(n.precipMm) mm"),
                        .init(category: "实况 Weather \(n.sourceVersion)", key: "visibility", value: n.visibilityKm.map { "\($0) km" } ?? "--"),
                        .init(category: "实况 Weather \(n.sourceVersion)", key: "cloudCover", value: n.cloudCover.map { "\($0) %" } ?? "--"),
                        .init(category: "实况 Weather \(n.sourceVersion)", key: "dewPoint", value: n.dewPoint.map { "\($0) °C" } ?? "--")
                    ])
                }
                if let aq = q.airQuality?.current {
                    for idx in aq.indexes {
                        list.append(.init(category: "多标 AQI", key: idx.code, value: "\(idx.aqiDisplay) (\(idx.category))"))
                    }
                    for p in aq.pollutants {
                        list.append(.init(category: "污染物", key: p.code, value: "\(p.concentration.value) \(p.concentration.unit)"))
                    }
                }
                if let astro = q.astronomy {
                    list.append(.init(category: "天文历算", key: "sunrise / sunset", value: "\(astro.sunrise ?? "--") / \(astro.sunset ?? "--")"))
                    if let sa = astro.solarAngle {
                        list.append(.init(category: "天文历算", key: "solarElevation / azimuth", value: "\(sa.solarElevationAngle)° / \(sa.solarAzimuthAngle)°"))
                    }
                }
            }
        } else if let b = store.bundle {
            let c = b.forecast.current
            let h = b.forecast.hourly
            let prefix = String(c.time.prefix(13))
            let idx = h.time.firstIndex(where: { $0.hasPrefix(prefix) }) ?? 0

            list.append(contentsOf: [
                .init(category: "实况 Current", key: "temperature_2m", value: "\(c.temperature2m) °C"),
                .init(category: "实况 Current", key: "apparent_temperature", value: "\(c.apparentTemperature) °C"),
                .init(category: "实况 Current", key: "relative_humidity_2m", value: "\(c.relativeHumidity2m) %"),
                .init(category: "实况 Current", key: "pressure_msl", value: "\(c.pressureMsl) hPa"),
                .init(category: "实况 Current", key: "surface_pressure", value: "\(c.surfacePressure) hPa"),
                .init(category: "实况 Current", key: "wind_speed_10m", value: "\(c.windSpeed10m) km/h"),
                .init(category: "实况 Current", key: "wind_gusts_10m", value: "\(c.windGusts10m) km/h"),
                .init(category: "实况 Current", key: "wind_direction_10m", value: "\(c.windDirection10m)°"),
                .init(category: "实况 Current", key: "cloud_cover", value: "\(c.cloudCover) %"),
                .init(category: "实况 Current", key: "precipitation", value: "\(c.precipitation) mm"),
                .init(category: "实况 Current", key: "weather_code", value: "#\(c.weatherCode)")
            ])

            func addH(_ cat: String, _ k: String, _ arr: [Double?]?, _ unit: String) {
                let v = (arr?[safe: idx] ?? nil).map { String(format: "%.2f %@", $0, unit) } ?? "--"
                list.append(.init(category: cat, key: k, value: v))
            }
            addH("边界层与对流", "dew_point_2m", h.dewPoint2m, "°C")
            addH("边界层与对流", "wet_bulb_temperature_2m", h.wetBulbTemperature2m, "°C")
            addH("边界层与对流", "vapour_pressure_deficit", h.vapourPressureDeficit, "kPa")
            addH("边界层与对流", "cape", h.cape, "J/kg")
            addH("边界层与对流", "convective_inhibition", h.convectiveInhibition, "J/kg")
            addH("边界层与对流", "lifted_index", h.liftedIndex, "")
            addH("边界层与对流", "freezing_level_height", h.freezingLevelHeight, "m")
            addH("边界层与对流", "boundary_layer_height", h.boundaryLayerHeight, "m")
            addH("边界层与对流", "total_column_integrated_water_vapour", h.totalColumnIntegratedWaterVapour, "mm")
            addH("垂直风切变与温层", "temperature_80m", h.temperature80m, "°C")
            addH("垂直风切变与温层", "temperature_120m", h.temperature120m, "°C")
            addH("垂直风切变与温层", "temperature_180m", h.temperature180m, "°C")
            addH("垂直风切变与温层", "wind_speed_80m", h.windSpeed80m, "km/h")
            addH("垂直风切变与温层", "wind_speed_120m", h.windSpeed120m, "km/h")
            addH("垂直风切变与温层", "wind_speed_180m", h.windSpeed180m, "km/h")
            addH("太阳辐射与蒸散", "shortwave_radiation", h.shortwaveRadiation, "W/m²")
            addH("太阳辐射与蒸散", "direct_normal_irradiance", h.directNormalIrradiance, "W/m²")
            addH("太阳辐射与蒸散", "global_tilted_irradiance", h.globalTiltedIrradiance, "W/m²")
            addH("太阳辐射与蒸散", "et0_fao_evapotranspiration", h.et0FaoEvapotranspiration, "mm")
            addH("土壤剖面", "soil_temperature_0cm", h.soilTemperature0cm, "°C")
            addH("土壤剖面", "soil_temperature_18cm", h.soilTemperature18cm, "°C")
            addH("土壤剖面", "soil_temperature_54cm", h.soilTemperature54cm, "°C")
            addH("土壤剖面", "soil_moisture_0_to_1cm", h.soilMoisture0To1cm, "m³/m³")
            addH("土壤剖面", "soil_moisture_27_to_81cm", h.soilMoisture27To81cm, "m³/m³")

            if let aq = b.airQuality?.current {
                list.append(.init(category: "空气质量与花粉", key: "us_aqi / eu_aqi", value: "\(aq.usAqi ?? 0) / \(aq.europeanAqi ?? 0)"))
                list.append(.init(category: "空气质量与花粉", key: "pm2_5 / pm10", value: "\(aq.pm25 ?? 0) / \(aq.pm10 ?? 0) μg/m³"))
                list.append(.init(category: "空气质量与花粉", key: "ozone / no2 / so2", value: "\(aq.ozone ?? 0) / \(aq.nitrogenDioxide ?? 0) / \(aq.sulphurDioxide ?? 0) μg/m³"))
                list.append(.init(category: "空气质量与花粉", key: "aerosol_optical_depth", value: "\(aq.aerosolOpticalDepth ?? 0)"))
            }
            if let pl = b.pressureLevels?.currentProfile {
                for p in pl {
                    list.append(.init(category: "高空等压面", key: "\(p.levelHpa)hPa", value: "T:\(p.temperature ?? 0)°C · W:\(p.windSpeed ?? 0)km/h · H:\(p.altitudeM ?? 0)m"))
                }
            }
            if let m = b.marine?.current, b.marine?.available == true {
                list.append(.init(category: "海洋波浪潮汐", key: "wave_height / sst / msl", value: "\(m.waveHeight ?? 0)m / \(m.seaSurfaceTemperature ?? 0)°C / \(m.seaLevelHeightMsl ?? 0)m"))
            }
        }
        return list
    }

    private var filtered: [TelemetryEntry] {
        let q = searchText.trimmingCharacters(in: .whitespacesAndNewlines).lowercased()
        guard !q.isEmpty else { return entries }
        return entries.filter {
            $0.key.lowercased().contains(q) || $0.category.lowercased().contains(q) || $0.value.lowercased().contains(q)
        }
    }

    private var exportJSONString: String {
        let encoder = JSONEncoder()
        encoder.outputFormatting = [.prettyPrinted, .sortedKeys]
        if store.isQWeatherMode, let q = store.qweatherData, let d = try? encoder.encode(q) {
            return String(data: d, encoding: .utf8) ?? "{}"
        }
        if let b = store.bundle, let d = try? encoder.encode(b) {
            return String(data: d, encoding: .utf8) ?? "{}"
        }
        return "{}"
    }

    public var body: some View {
        NavigationStack {
            ZStack {
                AetherTheme.abyss.ignoresSafeArea()
                List {
                    ForEach(filtered) { item in
                        HStack {
                            VStack(alignment: .leading, spacing: 2) {
                                Text(item.key)
                                    .font(.system(size: 12, weight: .semibold, design: .monospaced))
                                    .foregroundStyle(AetherTheme.engineAccent(isQWeather: store.isQWeatherMode))
                                Text(item.category)
                                    .font(.system(size: 10))
                                    .foregroundStyle(Color.white.opacity(0.48))
                            }
                            Spacer()
                            Text(item.value)
                                .font(.system(size: 12, design: .monospaced))
                                .foregroundStyle(.white)
                        }
                        .listRowBackground(Color.white.opacity(0.055))
                    }
                }
                .scrollContentBackground(.hidden)
                .searchable(text: $searchText, prompt: "筛选原始气象参数键名或数值")
            }
            .navigationTitle(store.isQWeatherMode ? "和风原始指标矩阵" : "Open-Meteo 原始指标矩阵")
            .navigationBarTitleDisplayMode(.inline)
            .toolbar {
                ToolbarItem(placement: .topBarLeading) {
                    ShareLink(item: exportJSONString) {
                        Label("导出 JSON", systemImage: "square.and.arrow.up")
                            .font(.system(size: 13))
                    }
                    .foregroundStyle(AetherTheme.engineAccent(isQWeather: store.isQWeatherMode))
                }
                ToolbarItem(placement: .topBarTrailing) {
                    Button("关闭") { dismiss() }
                        .foregroundStyle(.white)
                }
            }
        }
        .preferredColorScheme(.dark)
    }
}
