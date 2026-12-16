import SwiftUI
import Charts

public struct OpenMeteoForecastView: View {
    @Bindable public var store: ObservatoryStore

    enum HourlyDim: String, CaseIterable, Identifiable {
        case thermal = "气温与温层"
        case precip = "降水与积雪"
        case wind = "10–180m 风切变"
        case clouds = "云层与能见度"
        case physics = "气压与对流"

        var id: String { rawValue }
        var icon: String {
            switch self {
            case .thermal: return "thermometer.medium"
            case .precip: return "cloud.rain.fill"
            case .wind: return "wind"
            case .clouds: return "cloud.fill"
            case .physics: return "atom"
            }
        }
    }

    @State private var dimension: HourlyDim = .thermal
    @State private var horizonHours: Int = 48
    @State private var selectedHourOffset: Int? = nil
    @State private var expandedDayIndex: Int? = 0

    public init(store: ObservatoryStore) {
        self.store = store
    }

    public var body: some View {
        ScrollView(.vertical, showsIndicators: false) {
            LazyVStack(spacing: 16) {
                if let bundle = store.bundle {
                    // Numerical Weather Model Switcher Strip
                    modelSwitcherCard(activeId: bundle.modelId)

                    // 5-Dimension Hourly Scientific Chart Card
                    hourlyExplorerCard(bundle.forecast)

                    // 16-Day Temperature Spectrum & Expandable Daily Forecast
                    daily16Card(bundle.forecast)
                } else {
                    AetherSkeletonBlock(height: 90, cornerRadius: 20)
                    AetherSkeletonBlock(height: 290, cornerRadius: 24)
                    AetherSkeletonBlock(height: 360, cornerRadius: 24)
                }
            }
            .padding(.horizontal, 16)
            .padding(.top, 8)
            .padding(.bottom, 120)
        }
    }

    // MARK: - Model Switcher Strip

    private func modelSwitcherCard(activeId: ForecastModelId) -> some View {
        let active = WeatherMeta.modelMeta(activeId)
        return AetherBezelCard(cornerRadius: 22, padding: 14) {
            VStack(alignment: .leading, spacing: 10) {
                HStack {
                    Label("数值预报模式", systemImage: "cpu.fill")
                        .font(.system(size: 12.5, weight: .semibold))
                        .foregroundStyle(.white)
                    Spacer()
                    Text("\(active.agency) · \(active.resolution)")
                        .font(.system(size: 10, design: .monospaced))
                        .foregroundStyle(Color.white.opacity(0.6))
                }

                ScrollView(.horizontal, showsIndicators: false) {
                    HStack(spacing: 8) {
                        // Quick jump to QWeather engine
                        Button {
                            store.changeModel(.qweather)
                        } label: {
                            HStack(spacing: 4) {
                                Circle().fill(AetherTheme.qweatherAccent).frame(width: 6, height: 6)
                                Text("和风全站")
                                    .font(.system(size: 11.5, weight: .semibold))
                            }
                            .foregroundStyle(AetherTheme.qweatherAccent)
                            .padding(.horizontal, 10)
                            .padding(.vertical, 6)
                            .background(AetherTheme.qweatherAccent.opacity(0.14), in: Capsule())
                            .overlay(Capsule().strokeBorder(AetherTheme.qweatherAccent.opacity(0.45), lineWidth: 0.8))
                        }

                        ForEach(WeatherMeta.openMeteoModels) { m in
                            let selected = m.id == activeId
                            Button {
                                store.changeModel(m.id)
                            } label: {
                                HStack(spacing: 4) {
                                    Text(m.shortName)
                                        .font(.system(size: 11.5, weight: selected ? .semibold : .medium))
                                    if let badge = m.badge {
                                        Text(badge)
                                            .font(.system(size: 9, weight: .bold))
                                            .padding(.horizontal, 4)
                                            .padding(.vertical, 1)
                                            .background(Color(hex: m.hexColor).opacity(0.25), in: Capsule())
                                    }
                                }
                                .foregroundStyle(selected ? .white : Color.white.opacity(0.68))
                                .padding(.horizontal, 10)
                                .padding(.vertical, 6)
                                .background(
                                    selected ? Color(hex: m.hexColor).opacity(0.28) : Color.white.opacity(0.06),
                                    in: Capsule()
                                )
                                .overlay(
                                    Capsule().strokeBorder(
                                        selected ? Color(hex: m.hexColor).opacity(0.7) : Color.white.opacity(0.1),
                                        lineWidth: 0.8
                                    )
                                )
                            }
                        }
                    }
                }
            }
        }
    }

    // MARK: - 5-Dimension Hourly Swift Chart

    private struct HourlySeriesPoint: Identifiable {
        let id: String
        let offset: Int
        let timeLabel: String
        let series: String
        let value: Double
    }

    private func hourlyExplorerCard(_ forecast: CoreForecastResponse) -> some View {
        let h = forecast.hourly
        let curPrefix = String(forecast.current.time.prefix(13))
        let startIdx = h.time.firstIndex(where: { $0.hasPrefix(curPrefix) }) ?? 0
        let count = min(horizonHours, max(0, h.time.count - startIdx))
        let step = horizonHours == 168 ? 3 : 1

        var seriesPts: [HourlySeriesPoint] = []
        var timeLabels: [Int: String] = [:]

        for offset in stride(from: 0, to: count, by: step) {
            let idx = startIdx + offset
            let rawTime = h.time[idx]
            let hhmm = rawTime.count >= 16 ? String(rawTime.dropFirst(11).prefix(5)) : rawTime
            let mmdd = rawTime.count >= 10 ? String(rawTime.dropFirst(5).prefix(5)) : ""
            let label = hhmm == "00:00" ? "\(mmdd) 00h" : hhmm
            timeLabels[offset] = label

            switch dimension {
            case .thermal:
                if let v = WeatherMeta.convertTemp(h.temperature2m[safe: idx] ?? nil, unit: store.units.temp) {
                    seriesPts.append(.init(id: "t2-\(offset)", offset: offset, timeLabel: label, series: "2m 气温", value: v))
                }
                if let v = WeatherMeta.convertTemp(h.apparentTemperature?[safe: idx] ?? nil, unit: store.units.temp) {
                    seriesPts.append(.init(id: "app-\(offset)", offset: offset, timeLabel: label, series: "体感", value: v))
                }
                if let v = WeatherMeta.convertTemp(h.dewPoint2m?[safe: idx] ?? nil, unit: store.units.temp) {
                    seriesPts.append(.init(id: "dew-\(offset)", offset: offset, timeLabel: label, series: "露点", value: v))
                }
                if let v = WeatherMeta.convertTemp(h.temperature180m?[safe: idx] ?? nil, unit: store.units.temp) {
                    seriesPts.append(.init(id: "t180-\(offset)", offset: offset, timeLabel: label, series: "180m 高空", value: v))
                }
            case .precip:
                let p = (h.precipitation?[safe: idx] ?? nil) ?? 0
                let snow = (h.snowfall?[safe: idx] ?? nil) ?? 0
                seriesPts.append(.init(id: "pr-\(offset)", offset: offset, timeLabel: label, series: "降水量(mm)", value: p))
                if snow > 0 {
                    seriesPts.append(.init(id: "sn-\(offset)", offset: offset, timeLabel: label, series: "降雪(cm)", value: snow))
                }
            case .wind:
                if let w10 = WeatherMeta.convertWind(h.windSpeed10m?[safe: idx] ?? nil, unit: store.units.wind) {
                    seriesPts.append(.init(id: "w10-\(offset)", offset: offset, timeLabel: label, series: "10m 风速", value: w10))
                }
                if let g10 = WeatherMeta.convertWind(h.windGusts10m?[safe: idx] ?? nil, unit: store.units.wind) {
                    seriesPts.append(.init(id: "g10-\(offset)", offset: offset, timeLabel: label, series: "10m 阵风", value: g10))
                }
                if let w80 = WeatherMeta.convertWind(h.windSpeed80m?[safe: idx] ?? nil, unit: store.units.wind) {
                    seriesPts.append(.init(id: "w80-\(offset)", offset: offset, timeLabel: label, series: "80m 风速", value: w80))
                }
                if let w180 = WeatherMeta.convertWind(h.windSpeed180m?[safe: idx] ?? nil, unit: store.units.wind) {
                    seriesPts.append(.init(id: "w180-\(offset)", offset: offset, timeLabel: label, series: "180m 风切变", value: w180))
                }
            case .clouds:
                if let c = h.cloudCover?[safe: idx] ?? nil {
                    seriesPts.append(.init(id: "ct-\(offset)", offset: offset, timeLabel: label, series: "总云量%", value: c))
                }
                if let cl = h.cloudCoverLow?[safe: idx] ?? nil {
                    seriesPts.append(.init(id: "cl-\(offset)", offset: offset, timeLabel: label, series: "低云%", value: cl))
                }
                if let ch = h.cloudCoverHigh?[safe: idx] ?? nil {
                    seriesPts.append(.init(id: "ch-\(offset)", offset: offset, timeLabel: label, series: "高云%", value: ch))
                }
            case .physics:
                if let p = h.pressureMsl?[safe: idx] ?? nil {
                    seriesPts.append(.init(id: "pmsl-\(offset)", offset: offset, timeLabel: label, series: "海平面气压(hPa)", value: p))
                }
            }
        }

        return AetherBezelCard(cornerRadius: 24, padding: 15) {
            VStack(alignment: .leading, spacing: 12) {
                HStack {
                    AetherSectionHeader(
                        title: "逐小时精密时序探索",
                        subtitle: "按住图表滑动查看精确十字准星读数",
                        icon: "chart.xyaxis.line",
                        accent: AetherTheme.openMeteoAccent
                    )
                    // 48h / 72h / 7d horizon selector
                    HStack(spacing: 4) {
                        ForEach([(48, "48h"), (72, "72h"), (168, "7d")], id: \.0) { hrs, lbl in
                            Button {
                                HapticsEngine.selection()
                                horizonHours = hrs
                                selectedHourOffset = nil
                            } label: {
                                Text(lbl)
                                    .font(.system(size: 10.5, weight: .semibold, design: .monospaced))
                                    .foregroundStyle(horizonHours == hrs ? .white : Color.white.opacity(0.55))
                                    .padding(.horizontal, 8)
                                    .padding(.vertical, 5)
                                    .background(horizonHours == hrs ? AetherTheme.openMeteoAccent.opacity(0.32) : Color.white.opacity(0.06), in: Capsule())
                            }
                        }
                    }
                }

                // 5 Dimension Chips
                ScrollView(.horizontal, showsIndicators: false) {
                    HStack(spacing: 7) {
                        ForEach(HourlyDim.allCases) { d in
                            Button {
                                HapticsEngine.selection()
                                dimension = d
                                selectedHourOffset = nil
                            } label: {
                                Label(d.rawValue, systemImage: d.icon)
                                    .font(.system(size: 11, weight: dimension == d ? .semibold : .medium))
                                    .foregroundStyle(dimension == d ? .white : Color.white.opacity(0.65))
                                    .padding(.horizontal, 10)
                                    .padding(.vertical, 6)
                                    .background(dimension == d ? AetherTheme.openMeteoAccent.opacity(0.28) : Color.white.opacity(0.06), in: Capsule())
                                    .overlay(Capsule().strokeBorder(dimension == d ? AetherTheme.openMeteoAccent.opacity(0.6) : Color.white.opacity(0.08), lineWidth: 0.7))
                            }
                        }
                    }
                }

                // Crosshair Readout Pill when scrubbing
                if let sel = selectedHourOffset {
                    let idx = min(h.time.count - 1, startIdx + sel)
                    let tStr = h.time[idx].replacingOccurrences(of: "T", with: " ")
                    HStack(spacing: 10) {
                        Text(tStr)
                            .font(.system(size: 11, weight: .semibold, design: .monospaced))
                            .foregroundStyle(AetherTheme.openMeteoAccent)
                        Text(crosshairSummary(forecast: forecast, idx: idx))
                            .font(.system(size: 11, design: .monospaced))
                            .foregroundStyle(.white)
                            .lineLimit(1)
                            .minimumScaleFactor(0.8)
                    }
                    .padding(.horizontal, 10)
                    .padding(.vertical, 6)
                    .background(AetherTheme.openMeteoAccent.opacity(0.14), in: RoundedRectangle(cornerRadius: 10, style: .continuous))
                }

                // Interactive Swift Chart
                Chart {
                    ForEach(seriesPts) { pt in
                        if dimension == .precip {
                            BarMark(
                                x: .value("时效", pt.offset),
                                y: .value("数值", pt.value)
                            )
                            .foregroundStyle(by: .value("序列", pt.series))
                        } else {
                            LineMark(
                                x: .value("时效", pt.offset),
                                y: .value("数值", pt.value)
                            )
                            .foregroundStyle(by: .value("序列", pt.series))
                            .lineStyle(StrokeStyle(lineWidth: 2.0))
                            .interpolationMethod(.catmullRom)
                        }
                    }

                    if let sel = selectedHourOffset {
                        RuleMark(x: .value("选中", sel))
                            .foregroundStyle(Color.white.opacity(0.45))
                            .lineStyle(StrokeStyle(lineWidth: 1, dash: [4, 4]))
                    }
                }
                .chartForegroundStyleScale(range: [
                    Color(hex: "#38BDF8"),
                    Color(hex: "#F59E0B"),
                    Color(hex: "#34D399"),
                    Color(hex: "#C084FC")
                ])
                .chartLegend(position: .top, alignment: .leading)
                .chartXSelection(value: $selectedHourOffset)
                .onChange(of: selectedHourOffset) { _, newVal in
                    if newVal != nil { HapticsEngine.selection() }
                }
                .chartXAxis {
                    AxisMarks(values: .stride(by: horizonHours == 168 ? 24 : 12)) { val in
                        AxisGridLine(stroke: StrokeStyle(lineWidth: 0.5)).foregroundStyle(Color.white.opacity(0.08))
                        AxisValueLabel {
                            if let off = val.as(Int.self), let raw = h.time[safe: startIdx + off] {
                                let label = raw.count >= 16 ? String(raw.dropFirst(5).prefix(11)).replacingOccurrences(of: "T", with: " ") : raw
                                Text(label)
                                    .font(.system(size: 9, design: .monospaced))
                                    .foregroundStyle(Color.white.opacity(0.55))
                            }
                        }
                    }
                }
                .chartYAxis {
                    AxisMarks(position: .leading) { val in
                        AxisGridLine(stroke: StrokeStyle(lineWidth: 0.5)).foregroundStyle(Color.white.opacity(0.08))
                        AxisValueLabel {
                            if let v = val.as(Double.self) {
                                Text(String(format: "%.0f", v))
                                    .font(.system(size: 9.5, design: .monospaced))
                                    .foregroundStyle(Color.white.opacity(0.58))
                            }
                        }
                    }
                }
                .frame(height: 215)

                // Extra Convective Physics Badges when in physics mode
                if dimension == .physics {
                    let cape = h.cape?[safe: startIdx] ?? nil
                    let cin = h.convectiveInhibition?[safe: startIdx] ?? nil
                    let li = h.liftedIndex?[safe: startIdx] ?? nil
                    let tcwv = h.totalColumnIntegratedWaterVapour?[safe: startIdx] ?? nil
                    HStack(spacing: 8) {
                        miniStatPill(title: "CAPE", value: cape.map { "\(Int($0)) J/kg" } ?? "--")
                        miniStatPill(title: "CIN", value: cin.map { "\(Int($0)) J/kg" } ?? "--")
                        miniStatPill(title: "LI 抬升", value: li.map { String(format: "%.1f", $0) } ?? "--")
                        miniStatPill(title: "整层水汽", value: tcwv.map { String(format: "%.1f mm", $0) } ?? "--")
                    }
                }
            }
        }
    }

    private func crosshairSummary(forecast: CoreForecastResponse, idx: Int) -> String {
        let h = forecast.hourly
        switch dimension {
        case .thermal:
            return "2m \(WeatherMeta.formatTemp(h.temperature2m[safe: idx] ?? nil, unit: store.units.temp)) · 体感 \(WeatherMeta.formatTemp(h.apparentTemperature?[safe: idx] ?? nil, unit: store.units.temp)) · 180m \(WeatherMeta.formatTemp(h.temperature180m?[safe: idx] ?? nil, unit: store.units.temp))"
        case .precip:
            let p = WeatherMeta.formatPrecip(h.precipitation?[safe: idx] ?? nil, unit: store.units.precip)
            let pop = Int(((h.precipitationProbability?[safe: idx] ?? nil) ?? 0).rounded())
            return "降水 \(p) · 概率 \(pop)%"
        case .wind:
            return "10m \(WeatherMeta.formatWind(h.windSpeed10m?[safe: idx] ?? nil, unit: store.units.wind)) · 180m \(WeatherMeta.formatWind(h.windSpeed180m?[safe: idx] ?? nil, unit: store.units.wind))"
        case .clouds:
            let c = Int(((h.cloudCover?[safe: idx] ?? nil) ?? 0).rounded())
            let vis = ((h.visibility?[safe: idx] ?? nil) ?? 0) / 1000.0
            return "总云 \(c)% · 能见度 \(String(format: "%.1f km", vis))"
        case .physics:
            let pr = WeatherMeta.formatPressure(h.pressureMsl?[safe: idx] ?? nil, unit: store.units.pressure)
            let cape = Int(((h.cape?[safe: idx] ?? nil) ?? 0).rounded())
            return "气压 \(pr) · CAPE \(cape) J/kg"
        }
    }

    private func miniStatPill(title: String, value: String) -> some View {
        VStack(alignment: .leading, spacing: 2) {
            Text(title).font(.system(size: 9.5)).foregroundStyle(Color.white.opacity(0.5))
            Text(value).font(.system(size: 11, weight: .semibold, design: .monospaced)).foregroundStyle(.white)
        }
        .frame(maxWidth: .infinity, alignment: .leading)
        .padding(8)
        .background(Color.white.opacity(0.05), in: RoundedRectangle(cornerRadius: 10, style: .continuous))
    }

    // MARK: - 16-Day Temperature Range Spectrum

    private func daily16Card(_ forecast: CoreForecastResponse) -> some View {
        let d = forecast.daily
        let mins = (d.temperature2mMin ?? []).compactMap { $0 }
        let maxs = (d.temperature2mMax ?? []).compactMap { $0 }
        let globalMin = mins.min() ?? 0
        let globalMax = max(globalMin + 1, maxs.max() ?? 30)

        return AetherBezelCard(cornerRadius: 24, padding: 15) {
            VStack(alignment: .leading, spacing: 12) {
                AetherSectionHeader(
                    title: "未来 \(d.time.count) 日趋势与逐日明细",
                    subtitle: "点击任意日期展开降水、辐射、风向与蒸散详情",
                    icon: "calendar",
                    accent: AetherTheme.openMeteoAccent
                )

                VStack(spacing: 0) {
                    ForEach(Array(d.time.enumerated()), id: \.offset) { idx, dateStr in
                        let wmo = WeatherMeta.wmoMeta(code: d.weatherCode?[safe: idx] ?? nil, isDay: 1)
                        let lo = (d.temperature2mMin?[safe: idx] ?? nil) ?? globalMin
                        let hi = (d.temperature2mMax?[safe: idx] ?? nil) ?? globalMax
                        let pop = (d.precipitationProbabilityMax?[safe: idx] ?? nil) ?? 0
                        let isExpanded = expandedDayIndex == idx

                        VStack(spacing: 0) {
                            Button {
                                HapticsEngine.selection()
                                withAnimation(.spring(response: 0.32, dampingFraction: 0.85)) {
                                    expandedDayIndex = isExpanded ? nil : idx
                                }
                            } label: {
                                HStack(spacing: 8) {
                                    VStack(alignment: .leading, spacing: 1) {
                                        Text(WeatherMeta.formatWeekdayZh(dateStr: dateStr, index: idx))
                                            .font(.system(size: 13, weight: .semibold))
                                            .foregroundStyle(.white)
                                        Text(String(dateStr.dropFirst(5)))
                                            .font(.system(size: 10, design: .monospaced))
                                            .foregroundStyle(Color.white.opacity(0.48))
                                    }
                                    .frame(width: 48, alignment: .leading)

                                    AetherWeatherGlyph(symbolName: wmo.sfSymbol, size: 18)
                                        .frame(width: 24)

                                    if pop >= 10 {
                                        Text("\(Int(pop.rounded()))%")
                                            .font(.system(size: 10, weight: .semibold, design: .monospaced))
                                            .foregroundStyle(AetherTheme.openMeteoAccent)
                                            .frame(width: 30)
                                    } else {
                                        Spacer().frame(width: 30)
                                    }

                                    Text(WeatherMeta.formatTemp(lo, unit: store.units.temp, decimals: 0))
                                        .font(.system(size: 12, design: .monospaced))
                                        .foregroundStyle(Color.white.opacity(0.62))
                                        .frame(width: 34, alignment: .trailing)

                                    // Spectrum Bar
                                    GeometryReader { g in
                                        let span = globalMax - globalMin
                                        let startFrac = max(0, min(1, (lo - globalMin) / span))
                                        let widthFrac = max(0.08, min(1 - startFrac, (hi - lo) / span))
                                        ZStack(alignment: .leading) {
                                            Capsule().fill(Color.white.opacity(0.08))
                                            Capsule()
                                                .fill(LinearGradient(colors: [Color(hex: "#38BDF8"), Color(hex: "#34D399"), Color(hex: "#FACC15"), Color(hex: "#FB923C")], startPoint: .leading, endPoint: .trailing))
                                                .frame(width: g.size.width * widthFrac)
                                                .offset(x: g.size.width * startFrac)
                                        }
                                    }
                                    .frame(height: 6)

                                    Text(WeatherMeta.formatTemp(hi, unit: store.units.temp, decimals: 0))
                                        .font(.system(size: 12, weight: .semibold, design: .monospaced))
                                        .foregroundStyle(.white)
                                        .frame(width: 34, alignment: .trailing)

                                    Image(systemName: "chevron.down")
                                        .font(.system(size: 10, weight: .semibold))
                                        .foregroundStyle(Color.white.opacity(0.4))
                                        .rotationEffect(.degrees(isExpanded ? 180 : 0))
                                }
                                .padding(.vertical, 10)
                            }

                            if isExpanded {
                                let precipSum = d.precipitationSum?[safe: idx] ?? nil
                                let windMax = d.windSpeed10mMax?[safe: idx] ?? nil
                                let windDir = d.windDirection10mDominant?[safe: idx] ?? nil
                                let uvMax = d.uvIndexMax?[safe: idx] ?? nil
                                let swSum = d.shortwaveRadiationSum?[safe: idx] ?? nil
                                let et0 = d.et0FaoEvapotranspiration?[safe: idx] ?? nil
                                let sr = (d.sunrise?[safe: idx] ?? "").dropFirst(11).prefix(5)
                                let ss = (d.sunset?[safe: idx] ?? "").dropFirst(11).prefix(5)

                                LazyVGrid(columns: [GridItem(.flexible()), GridItem(.flexible()), GridItem(.flexible())], spacing: 8) {
                                    miniStatPill(title: "天气状况", value: wmo.zh)
                                    miniStatPill(title: "累计降水", value: WeatherMeta.formatPrecip(precipSum, unit: store.units.precip))
                                    miniStatPill(title: "最大风速", value: "\(WeatherMeta.degreesToCompass(windDir).zh) \(WeatherMeta.formatWind(windMax, unit: store.units.wind))")
                                    miniStatPill(title: "峰值紫外线", value: uvMax.map { String(format: "UV %.1f", $0) } ?? "--")
                                    miniStatPill(title: "短波辐射总量", value: swSum.map { String(format: "%.1f MJ", $0) } ?? "--")
                                    miniStatPill(title: "日出/日落", value: "\(sr) / \(ss)")
                                }
                                .padding(.bottom, 10)
                                .transition(.opacity.combined(with: .move(edge: .top)))
                                if let et = et0 {
                                    Text(String(format: "FAO 参考蒸散 ET₀: %.2f mm", et))
                                        .font(.system(size: 10, design: .monospaced))
                                        .foregroundStyle(Color.white.opacity(0.5))
                                        .frame(maxWidth: .infinity, alignment: .leading)
                                        .padding(.bottom, 8)
                                }
                            }

                            if idx < d.time.count - 1 {
                                Divider().overlay(Color.white.opacity(0.06))
                            }
                        }
                    }
                }
            }
        }
    }
}
