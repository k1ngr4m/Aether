import SwiftUI
import Charts

public struct OpenMeteoDeepDeckView: View {
    @Bindable public var store: ObservatoryStore

    enum ModelMetric: String, CaseIterable, Identifiable {
        case temperature = "2m 气温"
        case precipitation = "降水量"
        case wind = "10m 风速"
        case pressure = "海平面气压"

        var id: String { rawValue }
        var keyPrefix: String {
            switch self {
            case .temperature: return "temperature_2m"
            case .precipitation: return "precipitation"
            case .wind: return "wind_speed_10m"
            case .pressure: return "pressure_msl"
            }
        }
    }

    enum EnvTab: String, CaseIterable, Identifiable {
        case aqi = "空气花粉"
        case solar = "辐射光伏"
        case soil = "土壤剖面"
        case marine = "海洋潮汐"
        case flood = "河流径流"
        case history = "去年同期"

        var id: String { rawValue }
        var icon: String {
            switch self {
            case .aqi: return "leaf.fill"
            case .solar: return "sun.horizon.fill"
            case .soil: return "camera.macro"
            case .marine: return "water.waves"
            case .flood: return "drop.degreesign.fill"
            case .history: return "clock.arrow.circlepath"
            }
        }
    }

    @State private var soundingOffset: Int = 0
    @State private var modelMetric: ModelMetric = .temperature
    @State private var envTab: EnvTab = .aqi

    public init(store: ObservatoryStore) {
        self.store = store
    }

    public var body: some View {
        ScrollView(.vertical, showsIndicators: false) {
            LazyVStack(spacing: 16) {
                if let bundle = store.bundle {
                    // 1. Upper Air Pressure-Level Radiosonde (1000..200 hPa)
                    upperAirCard(bundle.pressureLevels)

                    // 2. 5-Model Global NWP Comparison + Consensus Score
                    multiModelCard(bundle.multiModel, activeModelId: bundle.modelId)

                    // 3. 6-Dimension Environment & Hydro Observatory Deck
                    environmentHydroDeck(bundle)
                } else {
                    AetherSkeletonBlock(height: 260, cornerRadius: 24)
                    AetherSkeletonBlock(height: 260, cornerRadius: 24)
                    AetherSkeletonBlock(height: 300, cornerRadius: 24)
                }
            }
            .padding(.horizontal, 16)
            .padding(.top, 8)
            .padding(.bottom, 120)
        }
    }

    // MARK: - 1. Upper Air Radiosonde (1000..200 hPa)

    private func upperAirCard(_ pl: PressureLevelsResponse?) -> some View {
        let profile = pl?.profile(offsetHours: soundingOffset) ?? []
        return AetherBezelCard(cornerRadius: 24, padding: 15) {
            VStack(alignment: .leading, spacing: 12) {
                HStack {
                    AetherSectionHeader(
                        title: "高空等压面探空剖面",
                        subtitle: "1000–200 hPa 温度、急流风速与位势高度",
                        icon: "airplane.departure",
                        accent: Color(hex: "#38BDF8")
                    )
                    HStack(spacing: 4) {
                        ForEach([(0, "实况"), (12, "+12h"), (24, "+24h"), (48, "+48h")], id: \.0) { off, lbl in
                            Button {
                                HapticsEngine.selection()
                                soundingOffset = off
                            } label: {
                                Text(lbl)
                                    .font(.system(size: 10, weight: .semibold, design: .monospaced))
                                    .foregroundStyle(soundingOffset == off ? .white : Color.white.opacity(0.55))
                                    .padding(.horizontal, 7)
                                    .padding(.vertical, 4)
                                    .background(soundingOffset == off ? AetherTheme.openMeteoAccent.opacity(0.32) : Color.white.opacity(0.06), in: Capsule())
                            }
                        }
                    }
                }

                if profile.isEmpty {
                    AetherSkeletonBlock(height: 170, cornerRadius: 16)
                } else {
                    Chart(profile) { pt in
                        if let t = WeatherMeta.convertTemp(pt.temperature, unit: store.units.temp) {
                            LineMark(
                                x: .value("温度", t),
                                y: .value("气压层", "\(pt.levelHpa)hPa")
                            )
                            .foregroundStyle(Color(hex: "#38BDF8"))
                            .symbol(.circle)
                            .lineStyle(StrokeStyle(lineWidth: 2.2))
                        }
                    }
                    .chartXAxisLabel("高空温度 (\(store.units.temp.symbol))", alignment: .trailing)
                    .chartYAxis {
                        AxisMarks(position: .leading) { val in
                            AxisGridLine(stroke: StrokeStyle(lineWidth: 0.5)).foregroundStyle(Color.white.opacity(0.08))
                            AxisValueLabel {
                                if let s = val.as(String.self) {
                                    Text(s).font(.system(size: 10, design: .monospaced)).foregroundStyle(Color.white.opacity(0.75))
                                }
                            }
                        }
                    }
                    .frame(height: 175)

                    // Compact 7-Level Sounding Telemetry Table
                    VStack(spacing: 5) {
                        HStack {
                            Text("层位").frame(width: 58, alignment: .leading)
                            Text("高度").frame(width: 52, alignment: .trailing)
                            Text("温度").frame(width: 48, alignment: .trailing)
                            Text("湿度").frame(width: 40, alignment: .trailing)
                            Text("急流风速").frame(maxWidth: .infinity, alignment: .trailing)
                        }
                        .font(.system(size: 9.5, weight: .semibold, design: .monospaced))
                        .foregroundStyle(Color.white.opacity(0.45))

                        ForEach(profile.reversed()) { pt in
                            HStack {
                                Text("\(pt.levelHpa) hPa")
                                    .foregroundStyle(AetherTheme.openMeteoAccent)
                                    .frame(width: 58, alignment: .leading)
                                Text(pt.altitudeM.map { String(format: "%.1fkm", $0 / 1000.0) } ?? "--")
                                    .foregroundStyle(Color.white.opacity(0.7))
                                    .frame(width: 52, alignment: .trailing)
                                Text(WeatherMeta.formatTemp(pt.temperature, unit: store.units.temp))
                                    .foregroundStyle(.white)
                                    .frame(width: 48, alignment: .trailing)
                                Text(pt.relativeHumidity.map { "\(Int($0.rounded()))%" } ?? "--")
                                    .foregroundStyle(Color.white.opacity(0.7))
                                    .frame(width: 40, alignment: .trailing)
                                Text("\(WeatherMeta.degreesToCompass(pt.windDirection).en) \(WeatherMeta.formatWind(pt.windSpeed, unit: store.units.wind))")
                                    .foregroundStyle(Color(hex: "#FACC15"))
                                    .frame(maxWidth: .infinity, alignment: .trailing)
                            }
                            .font(.system(size: 10.5, design: .monospaced))
                            .padding(.vertical, 3)
                        }
                    }
                    .padding(10)
                    .background(Color.white.opacity(0.04), in: RoundedRectangle(cornerRadius: 12, style: .continuous))
                }
            }
        }
    }

    // MARK: - 2. 5-Model Global NWP Ensemble Comparison

    private struct ModelChartPoint: Identifiable {
        let id: String
        let hour: Int
        let model: String
        let value: Double
    }

    private func multiModelCard(_ mm: MultiModelResponse?, activeModelId: ForecastModelId) -> some View {
        let consensus: Int = {
            guard let mm else { return 0 }
            var spreads: [Double] = []
            let limit = min(72, mm.time.count)
            for i in stride(from: 0, to: limit, by: 3) {
                let vals = mm.models.compactMap { m -> Double? in
                    mm.hourly["\(modelMetric.keyPrefix)_\(m.id)"]?[safe: i] ?? nil
                }
                if vals.count >= 2, let mn = vals.min(), let mx = vals.max() {
                    spreads.append(mx - mn)
                }
            }
            guard !spreads.isEmpty else { return 88 }
            let avgSpread = spreads.reduce(0, +) / Double(spreads.count)
            let scale: Double = modelMetric == .temperature ? 7.0 : (modelMetric == .pressure ? 10.0 : 20.0)
            return max(35, min(99, Int((100.0 - (avgSpread / scale) * 55.0).rounded())))
        }()

        let chartPoints: [ModelChartPoint] = {
            guard let mm else { return [] }
            var pts: [ModelChartPoint] = []
            let limit = min(72, mm.time.count)
            for m in mm.models {
                let key = "\(modelMetric.keyPrefix)_\(m.id)"
                let arr = mm.hourly[key] ?? []
                for i in stride(from: 0, to: limit, by: 3) {
                    guard let raw = arr[safe: i] ?? nil else { continue }
                    let val: Double
                    switch modelMetric {
                    case .temperature: val = WeatherMeta.convertTemp(raw, unit: store.units.temp) ?? raw
                    case .wind: val = WeatherMeta.convertWind(raw, unit: store.units.wind) ?? raw
                    default: val = raw
                    }
                    pts.append(.init(id: "\(m.id)-\(i)", hour: i, model: m.name, value: val))
                }
            }
            return pts
        }()

        return AetherBezelCard(cornerRadius: 24, padding: 15) {
            VStack(alignment: .leading, spacing: 12) {
                HStack {
                    AetherSectionHeader(
                        title: "五大全球数值模式比对",
                        subtitle: "ECMWF · NOAA GFS · DWD ICON · JMA · CMC",
                        icon: "point.3.connected.trianglepath.dotted",
                        accent: Color(hex: "#C084FC")
                    )
                    if mm != nil {
                        AetherBadgePill("共识 \(consensus)%", color: consensus >= 80 ? Color(hex: "#34D399") : Color(hex: "#FACC15"))
                    }
                }

                // 4 Metrics Switcher
                HStack(spacing: 6) {
                    ForEach(ModelMetric.allCases) { m in
                        Button {
                            HapticsEngine.selection()
                            modelMetric = m
                        } label: {
                            Text(m.rawValue)
                                .font(.system(size: 11, weight: modelMetric == m ? .semibold : .medium))
                                .foregroundStyle(modelMetric == m ? .white : Color.white.opacity(0.62))
                                .padding(.horizontal, 10)
                                .padding(.vertical, 5)
                                .background(modelMetric == m ? Color(hex: "#C084FC").opacity(0.28) : Color.white.opacity(0.06), in: Capsule())
                        }
                    }
                }

                if chartPoints.isEmpty {
                    AetherSkeletonBlock(height: 185, cornerRadius: 16)
                } else {
                    Chart(chartPoints) { pt in
                        LineMark(
                            x: .value("未来小时", pt.hour),
                            y: .value("读数", pt.value)
                        )
                        .foregroundStyle(by: .value("模式", pt.model))
                        .lineStyle(StrokeStyle(lineWidth: 2.0))
                        .interpolationMethod(.catmullRom)
                    }
                    .chartForegroundStyleScale(
                        domain: WeatherMeta.nwpModels.map(\.name),
                        range: WeatherMeta.nwpModels.map { Color(hex: $0.hexColor) }
                    )
                    .chartLegend(position: .top, alignment: .leading)
                    .chartXAxis {
                        AxisMarks(values: [0, 24, 48, 72]) { val in
                            AxisGridLine(stroke: StrokeStyle(lineWidth: 0.5)).foregroundStyle(Color.white.opacity(0.08))
                            AxisValueLabel {
                                if let h = val.as(Int.self) {
                                    Text("+\(h)h").font(.system(size: 9.5, design: .monospaced)).foregroundStyle(Color.white.opacity(0.55))
                                }
                            }
                        }
                    }
                    .frame(height: 195)

                    // Tap any NWP model chip to switch the entire observatory to that model
                    ScrollView(.horizontal, showsIndicators: false) {
                        HStack(spacing: 8) {
                            ForEach(WeatherMeta.nwpModels) { m in
                                let isActive = activeModelId.rawValue == m.id
                                Button {
                                    if let fid = ForecastModelId(rawValue: m.id) {
                                        store.changeModel(fid)
                                    }
                                } label: {
                                    HStack(spacing: 5) {
                                        Circle().fill(Color(hex: m.hexColor)).frame(width: 7, height: 7)
                                        Text(m.name).font(.system(size: 11, weight: .semibold))
                                        if isActive {
                                            Image(systemName: "checkmark.circle.fill").font(.system(size: 10))
                                        }
                                    }
                                    .foregroundStyle(isActive ? .white : Color.white.opacity(0.75))
                                    .padding(.horizontal, 10)
                                    .padding(.vertical, 6)
                                    .background(isActive ? Color(hex: m.hexColor).opacity(0.28) : Color.white.opacity(0.06), in: Capsule())
                                }
                            }
                        }
                    }
                }
            }
        }
    }

    // MARK: - 3. Six-Dimension Environment & Hydro Deck

    private func environmentHydroDeck(_ bundle: FullWeatherBundle) -> some View {
        AetherBezelCard(cornerRadius: 24, padding: 15) {
            VStack(alignment: .leading, spacing: 14) {
                AetherSectionHeader(
                    title: "环境、海洋、水文与历史六维观测",
                    subtitle: "空气花粉 · 光伏辐射 · 土壤热湿 · 波浪潮汐 · GloFAS 洪水 · ERA5 去年同期",
                    icon: "waveform.path.ecg.rectangle",
                    accent: Color(hex: "#34D399")
                )

                ScrollView(.horizontal, showsIndicators: false) {
                    HStack(spacing: 7) {
                        ForEach(EnvTab.allCases) { t in
                            Button {
                                HapticsEngine.selection()
                                envTab = t
                            } label: {
                                Label(t.rawValue, systemImage: t.icon)
                                    .font(.system(size: 11.5, weight: envTab == t ? .semibold : .medium))
                                    .foregroundStyle(envTab == t ? .white : Color.white.opacity(0.65))
                                    .padding(.horizontal, 11)
                                    .padding(.vertical, 6.5)
                                    .background(envTab == t ? Color(hex: "#34D399").opacity(0.26) : Color.white.opacity(0.06), in: Capsule())
                                    .overlay(Capsule().strokeBorder(envTab == t ? Color(hex: "#34D399").opacity(0.6) : Color.white.opacity(0.08), lineWidth: 0.7))
                            }
                        }
                    }
                }

                switch envTab {
                case .aqi: aqiPollenPanel(bundle.airQuality)
                case .solar: solarEtPanel(bundle.forecast)
                case .soil: soilProfilePanel(bundle.forecast)
                case .marine: marinePanel(bundle.marine)
                case .flood: floodPanel(bundle.flood)
                case .history: historyPanel(bundle.forecast, historical: bundle.historical)
                }
            }
        }
    }

    @ViewBuilder
    private func aqiPollenPanel(_ aq: AirQualityResponse?) -> some View {
        if let aq {
            let c = aq.current
            let meta = WeatherMeta.aqiMeta(c.usAqi)
            VStack(alignment: .leading, spacing: 12) {
                HStack(spacing: 10) {
                    metricBox(title: "US AQI", value: c.usAqi.map { "\(Int($0.rounded()))" } ?? "--", accent: Color(hex: meta.hexColor))
                    metricBox(title: "EU AQI", value: c.europeanAqi.map { "\(Int($0.rounded()))" } ?? "--", accent: AetherTheme.openMeteoAccent)
                    metricBox(title: "PM2.5", value: c.pm25.map { String(format: "%.1f", $0) } ?? "--", unit: "μg/m³")
                    metricBox(title: "PM10", value: c.pm10.map { String(format: "%.1f", $0) } ?? "--", unit: "μg/m³")
                }

                LazyVGrid(columns: [GridItem(.flexible()), GridItem(.flexible()), GridItem(.flexible())], spacing: 8) {
                    metricBox(title: "O₃ 臭氧", value: c.ozone.map { String(format: "%.0f", $0) } ?? "--", unit: "μg/m³")
                    metricBox(title: "NO₂", value: c.nitrogenDioxide.map { String(format: "%.1f", $0) } ?? "--", unit: "μg/m³")
                    metricBox(title: "SO₂", value: c.sulphurDioxide.map { String(format: "%.1f", $0) } ?? "--", unit: "μg/m³")
                    metricBox(title: "CO", value: c.carbonMonoxide.map { String(format: "%.0f", $0) } ?? "--", unit: "μg/m³")
                    metricBox(title: "沙尘 Dust", value: c.dust.map { String(format: "%.0f", $0) } ?? "--", unit: "μg/m³")
                    metricBox(title: "AOD 光学厚度", value: c.aerosolOpticalDepth.map { String(format: "%.2f", $0) } ?? "--", unit: "")
                }

                // 72h AQI Trend Chart
                let aqiPts: [(Int, Double)] = (0..<min(72, aq.hourly.time.count)).compactMap { i in
                    guard let v = aq.hourly.usAqi?[safe: i] ?? nil else { return nil }
                    return (i, v)
                }
                if !aqiPts.isEmpty {
                    Chart(aqiPts, id: \.0) { idx, val in
                        AreaMark(x: .value("小时", idx), y: .value("AQI", val))
                            .foregroundStyle(LinearGradient(colors: [Color(hex: "#F59E0B").opacity(0.3), .clear], startPoint: .top, endPoint: .bottom))
                        LineMark(x: .value("小时", idx), y: .value("AQI", val))
                            .foregroundStyle(Color(hex: "#F59E0B"))
                            .lineStyle(StrokeStyle(lineWidth: 2))
                    }
                    .frame(height: 130)
                }

                // 6 Pollen Species
                Text("过敏花粉监测 (grains/m³)")
                    .font(.system(size: 11, weight: .semibold))
                    .foregroundStyle(Color.white.opacity(0.75))
                LazyVGrid(columns: [GridItem(.flexible()), GridItem(.flexible()), GridItem(.flexible())], spacing: 8) {
                    metricBox(title: "桤木 Alder", value: c.alderPollen.map { String(format: "%.1f", $0) } ?? "0")
                    metricBox(title: "桦树 Birch", value: c.birchPollen.map { String(format: "%.1f", $0) } ?? "0")
                    metricBox(title: "禾草 Grass", value: c.grassPollen.map { String(format: "%.1f", $0) } ?? "0")
                    metricBox(title: "艾蒿 Mugwort", value: c.mugwortPollen.map { String(format: "%.1f", $0) } ?? "0")
                    metricBox(title: "橄榄 Olive", value: c.olivePollen.map { String(format: "%.1f", $0) } ?? "0")
                    metricBox(title: "豚草 Ragweed", value: c.ragweedPollen.map { String(format: "%.1f", $0) } ?? "0")
                }
            }
        } else {
            AetherSkeletonBlock(height: 190, cornerRadius: 16)
        }
    }

    private struct LabeledSeriesPoint: Identifiable {
        let id: String
        let x: Int
        let series: String
        let y: Double
    }

    private func solarEtPanel(_ forecast: CoreForecastResponse) -> some View {
        let h = forecast.hourly
        let prefix = String(forecast.current.time.prefix(13))
        let start = h.time.firstIndex(where: { $0.hasPrefix(prefix) }) ?? 0
        let pts: [LabeledSeriesPoint] = (0..<min(48, max(0, h.time.count - start))).flatMap { off -> [LabeledSeriesPoint] in
            let idx = start + off
            var r: [LabeledSeriesPoint] = []
            if let v = h.shortwaveRadiation?[safe: idx] ?? nil { r.append(.init(id: "ghi-\(off)", x: off, series: "总辐射 GHI", y: v)) }
            if let v = h.directNormalIrradiance?[safe: idx] ?? nil { r.append(.init(id: "dni-\(off)", x: off, series: "法向直射 DNI", y: v)) }
            if let v = h.diffuseRadiation?[safe: idx] ?? nil { r.append(.init(id: "dif-\(off)", x: off, series: "散射辐射", y: v)) }
            return r
        }

        return VStack(alignment: .leading, spacing: 12) {
            LazyVGrid(columns: [GridItem(.flexible()), GridItem(.flexible())], spacing: 8) {
                metricBox(title: "短波总辐射 GHI", value: (h.shortwaveRadiation?[safe: start] ?? nil).map { String(format: "%.0f", $0) } ?? "--", unit: "W/m²", accent: Color(hex: "#FACC15"))
                metricBox(title: "倾角辐射 GTI", value: (h.globalTiltedIrradiance?[safe: start] ?? nil).map { String(format: "%.0f", $0) } ?? "--", unit: "W/m²", accent: Color(hex: "#FB923C"))
                metricBox(title: "地表长波辐射", value: (h.terrestrialRadiation?[safe: start] ?? nil).map { String(format: "%.0f", $0) } ?? "--", unit: "W/m²")
                metricBox(title: "FAO 参考蒸散 ET₀", value: (forecast.daily.et0FaoEvapotranspiration?.first ?? nil).map { String(format: "%.2f", $0) } ?? "--", unit: "mm/d", accent: Color(hex: "#34D399"))
            }

            Chart(pts) { pt in
                LineMark(x: .value("小时", pt.x), y: .value("W/m²", pt.y))
                    .foregroundStyle(by: .value("分量", pt.series))
                    .lineStyle(StrokeStyle(lineWidth: 2))
            }
            .chartForegroundStyleScale(range: [Color(hex: "#FACC15"), Color(hex: "#FB923C"), Color(hex: "#38BDF8")])
            .chartLegend(position: .top, alignment: .leading)
            .frame(height: 170)
        }
    }

    private func soilProfilePanel(_ forecast: CoreForecastResponse) -> some View {
        let h = forecast.hourly
        let prefix = String(forecast.current.time.prefix(13))
        let idx = h.time.firstIndex(where: { $0.hasPrefix(prefix) }) ?? 0

        let temps: [(String, Double)] = [
            ("0 cm", WeatherMeta.convertTemp(h.soilTemperature0cm?[safe: idx] ?? nil, unit: store.units.temp) ?? 0),
            ("6 cm", WeatherMeta.convertTemp(h.soilTemperature6cm?[safe: idx] ?? nil, unit: store.units.temp) ?? 0),
            ("18 cm", WeatherMeta.convertTemp(h.soilTemperature18cm?[safe: idx] ?? nil, unit: store.units.temp) ?? 0),
            ("54 cm", WeatherMeta.convertTemp(h.soilTemperature54cm?[safe: idx] ?? nil, unit: store.units.temp) ?? 0)
        ]
        let moistures: [(String, Double)] = [
            ("0–1 cm", (h.soilMoisture0To1cm?[safe: idx] ?? nil) ?? 0),
            ("1–3 cm", (h.soilMoisture1To3cm?[safe: idx] ?? nil) ?? 0),
            ("3–9 cm", (h.soilMoisture3To9cm?[safe: idx] ?? nil) ?? 0),
            ("9–27 cm", (h.soilMoisture9To27cm?[safe: idx] ?? nil) ?? 0),
            ("27–81 cm", (h.soilMoisture27To81cm?[safe: idx] ?? nil) ?? 0)
        ]

        return VStack(alignment: .leading, spacing: 12) {
            Text("地下四层土壤温度 (\(store.units.temp.symbol))")
                .font(.system(size: 11.5, weight: .semibold))
                .foregroundStyle(Color.white.opacity(0.78))
            Chart(temps, id: \.0) { depth, val in
                BarMark(x: .value("温度", val), y: .value("深度", depth))
                    .foregroundStyle(LinearGradient(colors: [Color(hex: "#F59E0B"), Color(hex: "#FB7185")], startPoint: .leading, endPoint: .trailing))
                    .cornerRadius(6)
            }
            .frame(height: 120)

            Text("地下五层体积含水量 (m³/m³)")
                .font(.system(size: 11.5, weight: .semibold))
                .foregroundStyle(Color.white.opacity(0.78))
            Chart(moistures, id: \.0) { depth, val in
                BarMark(x: .value("含水量", val), y: .value("深度", depth))
                    .foregroundStyle(LinearGradient(colors: [Color(hex: "#0EA5E9"), Color(hex: "#34D399")], startPoint: .leading, endPoint: .trailing))
                    .cornerRadius(6)
            }
            .frame(height: 140)
        }
    }

    @ViewBuilder
    private func marinePanel(_ marine: MarineResponse?) -> some View {
        if let m = marine, m.available, let cur = m.current {
            VStack(alignment: .leading, spacing: 12) {
                LazyVGrid(columns: [GridItem(.flexible()), GridItem(.flexible()), GridItem(.flexible())], spacing: 8) {
                    metricBox(title: "有效波高", value: cur.waveHeight.map { String(format: "%.2f", $0) } ?? "--", unit: "m", accent: Color(hex: "#38BDF8"))
                    metricBox(title: "风浪高度", value: cur.windWaveHeight.map { String(format: "%.2f", $0) } ?? "--", unit: "m")
                    metricBox(title: "主涌浪", value: cur.swellWaveHeight.map { String(format: "%.2f", $0) } ?? "--", unit: "m", accent: Color(hex: "#818CF8"))
                    metricBox(title: "海表温度 SST", value: WeatherMeta.formatTemp(cur.seaSurfaceTemperature, unit: store.units.temp), accent: Color(hex: "#34D399"))
                    metricBox(title: "洋流流速", value: cur.oceanCurrentVelocity.map { String(format: "%.2f", $0) } ?? "--", unit: "km/h")
                    metricBox(title: "天文潮位 MSL", value: cur.seaLevelHeightMsl.map { String(format: "%.2f", $0) } ?? "--", unit: "m", accent: Color(hex: "#FACC15"))
                }

                if let hr = m.hourly, !hr.time.isEmpty {
                    let pts: [LabeledSeriesPoint] = (0..<min(72, hr.time.count)).flatMap { i -> [LabeledSeriesPoint] in
                        var r: [LabeledSeriesPoint] = []
                        if let v = hr.waveHeight?[safe: i] ?? nil { r.append(.init(id: "wh-\(i)", x: i, series: "有效波高(m)", y: v)) }
                        if let v = hr.swellWaveHeight?[safe: i] ?? nil { r.append(.init(id: "sw-\(i)", x: i, series: "涌浪(m)", y: v)) }
                        if let v = hr.seaLevelHeightMsl?[safe: i] ?? nil { r.append(.init(id: "msl-\(i)", x: i, series: "潮位MSL(m)", y: v)) }
                        return r
                    }
                    Chart(pts) { pt in
                        LineMark(x: .value("小时", pt.x), y: .value("米", pt.y))
                            .foregroundStyle(by: .value("分量", pt.series))
                            .lineStyle(StrokeStyle(lineWidth: 2))
                    }
                    .chartForegroundStyleScale(range: [Color(hex: "#38BDF8"), Color(hex: "#818CF8"), Color(hex: "#FACC15")])
                    .chartLegend(position: .top, alignment: .leading)
                    .frame(height: 165)
                }
            }
        } else {
            VStack(alignment: .leading, spacing: 10) {
                Text("当前坐标位于内陆，暂无海洋波浪与潮汐观测数据。你可以一键跳转至代表性海区体验完整海洋仪表盘：")
                    .font(.system(size: 12))
                    .foregroundStyle(Color.white.opacity(0.72))
                ForEach(WeatherMeta.coastalPresets) { loc in
                    Button {
                        store.selectLocation(loc)
                    } label: {
                        HStack {
                            Image(systemName: "water.waves").foregroundStyle(AetherTheme.openMeteoAccent)
                            VStack(alignment: .leading, spacing: 1) {
                                Text(loc.name).font(.system(size: 12.5, weight: .semibold)).foregroundStyle(.white)
                                Text(loc.sublabel).font(.system(size: 10.5)).foregroundStyle(Color.white.opacity(0.55))
                            }
                            Spacer()
                            Image(systemName: "arrow.up.right").font(.system(size: 11)).foregroundStyle(AetherTheme.openMeteoAccent)
                        }
                        .padding(10)
                        .background(Color.white.opacity(0.06), in: RoundedRectangle(cornerRadius: 12, style: .continuous))
                    }
                }
            }
        }
    }

    @ViewBuilder
    private func floodPanel(_ flood: FloodResponse?) -> some View {
        if let f = flood, f.available, let d = f.daily, !d.time.isEmpty {
            let pts: [(Int, Double, Double, Double)] = d.time.indices.compactMap { i in
                let mean = (d.riverDischargeMean?[safe: i] ?? nil) ?? (d.riverDischarge?[safe: i] ?? nil)
                guard let m = mean else { return nil }
                let p25 = (d.riverDischargeP25?[safe: i] ?? nil) ?? m
                let p75 = (d.riverDischargeP75?[safe: i] ?? nil) ?? m
                return (i, m, p25, p75)
            }
            let peak = (d.riverDischargeMax ?? []).compactMap { $0 }.max()
            VStack(alignment: .leading, spacing: 10) {
                HStack(spacing: 8) {
                    metricBox(title: "当前径流", value: (d.riverDischarge?[safe: 7] ?? d.riverDischarge?.first ?? nil).map { String(format: "%.1f", $0) } ?? "--", unit: "m³/s", accent: AetherTheme.openMeteoAccent)
                    metricBox(title: "30日集合极值", value: peak.map { String(format: "%.1f", $0) } ?? "--", unit: "m³/s", accent: Color(hex: "#FB7185"))
                }
                Chart(pts, id: \.0) { i, mean, p25, p75 in
                    AreaMark(x: .value("日序", i), yStart: .value("P25", p25), yEnd: .value("P75", p75))
                        .foregroundStyle(AetherTheme.openMeteoAccent.opacity(0.22))
                    LineMark(x: .value("日序", i), y: .value("集合均值", mean))
                        .foregroundStyle(AetherTheme.openMeteoAccent)
                        .lineStyle(StrokeStyle(lineWidth: 2.2))
                }
                .frame(height: 170)
                Text("阴影带为 GloFAS 集合预报 P25–P75 置信区间（含过去 7 天与未来 30 天）")
                    .font(.system(size: 10))
                    .foregroundStyle(Color.white.opacity(0.5))
            }
        } else {
            Text("当前坐标附近暂无 GloFAS 主要水系河流径流监测网格。")
                .font(.system(size: 12))
                .foregroundStyle(Color.white.opacity(0.62))
                .padding(.vertical, 16)
        }
    }

    @ViewBuilder
    private func historyPanel(_ forecast: CoreForecastResponse, historical: HistoricalComparisonResponse?) -> some View {
        if let h = historical, h.available, let hd = h.daily {
            let computed: (pts: [LabeledSeriesPoint], avgDelta: Double) = {
                let count = min(14, min(forecast.daily.time.count, hd.time.count))
                var pts: [LabeledSeriesPoint] = []
                var deltas: [Double] = []
                for i in 0..<count {
                    if let fMax = forecast.daily.temperature2mMax?[safe: i] ?? nil,
                       let hMax = hd.temperature2mMax?[safe: i] ?? nil {
                        deltas.append(fMax - hMax)
                        pts.append(.init(id: "cur-\(i)", x: i + 1, series: "今年预报最高温", y: WeatherMeta.convertTemp(fMax, unit: store.units.temp) ?? fMax))
                        pts.append(.init(id: "prev-\(i)", x: i + 1, series: "去年同期实测", y: WeatherMeta.convertTemp(hMax, unit: store.units.temp) ?? hMax))
                    }
                }
                let avg = deltas.isEmpty ? 0 : deltas.reduce(0, +) / Double(deltas.count)
                return (pts, avg)
            }()
            let pts = computed.pts
            let avgDelta = computed.avgDelta
            let isWarmer = avgDelta >= 0

            VStack(alignment: .leading, spacing: 12) {
                HStack {
                    metricBox(
                        title: "较去年同期平均距平",
                        value: String(format: "%@%.1f°%@", isWarmer ? "+" : "", store.units.temp == .fahrenheit ? avgDelta * 1.8 : avgDelta, store.units.temp.rawValue),
                        accent: isWarmer ? Color(hex: "#FB923C") : Color(hex: "#38BDF8")
                    )
                    metricBox(
                        title: "气候趋势判定",
                        value: isWarmer ? "偏暖态势" : "偏冷态势",
                        accent: isWarmer ? Color(hex: "#FACC15") : Color(hex: "#7DD3FC")
                    )
                }

                Chart(pts) { pt in
                    LineMark(x: .value("天数", pt.x), y: .value("温度", pt.y))
                        .foregroundStyle(by: .value("年份", pt.series))
                        .lineStyle(StrokeStyle(lineWidth: 2.2, dash: pt.series.contains("去年") ? [5, 4] : []))
                        .interpolationMethod(.catmullRom)
                }
                .chartForegroundStyleScale(range: [Color(hex: "#38BDF8"), Color(hex: "#F59E0B")])
                .chartLegend(position: .top, alignment: .leading)
                .frame(height: 175)
            }
        } else {
            AetherSkeletonBlock(height: 170, cornerRadius: 16)
        }
    }

    private func metricBox(title: String, value: String, unit: String = "", accent: Color = .white) -> some View {
        VStack(alignment: .leading, spacing: 3) {
            Text(title)
                .font(.system(size: 10))
                .foregroundStyle(Color.white.opacity(0.55))
                .lineLimit(1)
            HStack(alignment: .firstTextBaseline, spacing: 3) {
                Text(value)
                    .font(.system(size: 15, weight: .semibold, design: .monospaced))
                    .foregroundStyle(accent)
                if !unit.isEmpty {
                    Text(unit)
                        .font(.system(size: 9.5, design: .monospaced))
                        .foregroundStyle(Color.white.opacity(0.45))
                }
            }
        }
        .frame(maxWidth: .infinity, alignment: .leading)
        .padding(10)
        .background(Color.white.opacity(0.05), in: RoundedRectangle(cornerRadius: 12, style: .continuous))
    }
}
