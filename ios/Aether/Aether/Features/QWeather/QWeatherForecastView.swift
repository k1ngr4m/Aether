import SwiftUI
import Charts

public struct QWeatherForecastView: View {
    @Bindable public var store: ObservatoryStore

    enum QwDim: String, CaseIterable, Identifiable {
        case thermal = "气温与体感"
        case precip = "降水与概率"
        case wind = "风速与气压"
        case humidity = "湿度与云量"

        var id: String { rawValue }
    }

    @State private var dim: QwDim = .thermal
    @State private var selectedHourIndex: Int? = nil

    public init(store: ObservatoryStore) {
        self.store = store
    }

    private struct SeriesPt: Identifiable {
        let id: String
        let x: Int
        let series: String
        let y: Double
    }

    public var body: some View {
        ScrollView(.vertical, showsIndicators: false) {
            VStack(spacing: 16) {
                if let data = store.qweatherData, !data.hourly.isEmpty {
                    hourlyCard(data.hourly)
                    daily7Card(data.daily)
                } else if !store.isQWeatherConfigured {
                    AetherBezelCard(cornerRadius: 24, padding: 18) {
                        Text("请先在设置中配置和风专属 Host 与 API Key / JWT。")
                            .font(.system(size: 13))
                            .foregroundStyle(Color.white.opacity(0.72))
                    }
                } else {
                    AetherSkeletonBlock(height: 260, cornerRadius: 24)
                    AetherSkeletonBlock(height: 320, cornerRadius: 24)
                }
            }
            .padding(.horizontal, 16)
            .padding(.top, 8)
            .padding(.bottom, 120)
        }
    }

    private func hourlyCard(_ hourly: [QWeatherHourlyPoint]) -> some View {
        var pts: [SeriesPt] = []
        for (i, h) in hourly.enumerated() {
            switch dim {
            case .thermal:
                pts.append(.init(id: "t-\(i)", x: i, series: "气温", y: WeatherMeta.convertTemp(h.temp, unit: store.units.temp) ?? h.temp))
                if let fl = h.feelsLike {
                    pts.append(.init(id: "f-\(i)", x: i, series: "体感", y: WeatherMeta.convertTemp(fl, unit: store.units.temp) ?? fl))
                }
            case .precip:
                pts.append(.init(id: "p-\(i)", x: i, series: "降水(mm)", y: h.precipMm))
            case .wind:
                pts.append(.init(id: "w-\(i)", x: i, series: "风速(\(store.units.wind.label))", y: WeatherMeta.convertWind(h.windSpeedKmh, unit: store.units.wind) ?? h.windSpeedKmh))
            case .humidity:
                pts.append(.init(id: "h-\(i)", x: i, series: "相对湿度%", y: h.humidity))
                if let c = h.cloudCover {
                    pts.append(.init(id: "c-\(i)", x: i, series: "云量%", y: c))
                }
            }
        }

        return AetherBezelCard(cornerRadius: 24, padding: 15, accentGlow: AetherTheme.qweatherAccent) {
            VStack(alignment: .leading, spacing: 12) {
                AetherSectionHeader(
                    title: "和风逐小时预报（\(hourly.count)h）",
                    subtitle: "按住图表滑动查看精确逐时数据",
                    icon: "clock.fill",
                    accent: AetherTheme.qweatherAccent
                )

                ScrollView(.horizontal, showsIndicators: false) {
                    HStack(spacing: 7) {
                        ForEach(QwDim.allCases) { d in
                            Button {
                                HapticsEngine.selection()
                                dim = d
                                selectedHourIndex = nil
                            } label: {
                                Text(d.rawValue)
                                    .font(.system(size: 11, weight: dim == d ? .semibold : .medium))
                                    .foregroundStyle(dim == d ? .white : Color.white.opacity(0.65))
                                    .padding(.horizontal, 10)
                                    .padding(.vertical, 6)
                                    .background(dim == d ? AetherTheme.qweatherAccent.opacity(0.28) : Color.white.opacity(0.06), in: Capsule())
                            }
                        }
                    }
                }

                if let sel = selectedHourIndex, let h = hourly[safe: sel] {
                    let tStr = h.fxTime.count >= 16 ? String(h.fxTime.dropFirst(5).prefix(11)).replacingOccurrences(of: "T", with: " ") : h.fxTime
                    Text("\(tStr) · \(h.conditionText) · \(WeatherMeta.formatTemp(h.temp, unit: store.units.temp)) · \(h.windDir) \(h.windScale) · 湿度 \(Int(h.humidity))%")
                        .font(.system(size: 11, design: .monospaced))
                        .foregroundStyle(Color(hex: "#A7F3D0"))
                        .padding(.horizontal, 10)
                        .padding(.vertical, 6)
                        .background(AetherTheme.qweatherAccent.opacity(0.14), in: RoundedRectangle(cornerRadius: 10, style: .continuous))
                }

                Chart(pts) { pt in
                    if dim == .precip {
                        BarMark(x: .value("时序", pt.x), y: .value("值", pt.y))
                            .foregroundStyle(AetherTheme.qweatherAccent)
                    } else {
                        LineMark(x: .value("时序", pt.x), y: .value("值", pt.y))
                            .foregroundStyle(by: .value("系列", pt.series))
                            .lineStyle(StrokeStyle(lineWidth: 2.2))
                            .interpolationMethod(.catmullRom)
                    }
                }
                .chartForegroundStyleScale(range: [AetherTheme.qweatherAccent, Color(hex: "#38BDF8"), Color(hex: "#F59E0B")])
                .chartLegend(position: .top, alignment: .leading)
                .chartXSelection(value: $selectedHourIndex)
                .onChange(of: selectedHourIndex) { _, v in if v != nil { HapticsEngine.selection() } }
                .frame(height: 205)
            }
        }
    }

    private func daily7Card(_ daily: [QWeatherDailyPoint]) -> some View {
        let globalMin = daily.map(\.tempMin).min() ?? 0
        let globalMax = max(globalMin + 1, daily.map(\.tempMax).max() ?? 30)

        return AetherBezelCard(cornerRadius: 24, padding: 15) {
            VStack(alignment: .leading, spacing: 12) {
                AetherSectionHeader(
                    title: "和风 \(daily.count) 日昼夜预报",
                    subtitle: "白天/夜间天气、风力与紫外线全景",
                    icon: "calendar",
                    accent: AetherTheme.qweatherAccent
                )

                VStack(spacing: 0) {
                    ForEach(Array(daily.enumerated()), id: \.offset) { idx, d in
                        let dayWmo = WeatherMeta.wmoMeta(code: WeatherMeta.qweatherCodeToWmo(d.iconDay), isDay: 1)
                        let nightWmo = WeatherMeta.wmoMeta(code: WeatherMeta.qweatherCodeToWmo(d.iconNight), isDay: 0)
                        VStack(alignment: .leading, spacing: 6) {
                            HStack(spacing: 8) {
                                VStack(alignment: .leading, spacing: 1) {
                                    Text(WeatherMeta.formatWeekdayZh(dateStr: d.fxDate, index: idx))
                                        .font(.system(size: 13, weight: .semibold))
                                        .foregroundStyle(.white)
                                    Text(String(d.fxDate.dropFirst(5)))
                                        .font(.system(size: 10, design: .monospaced))
                                        .foregroundStyle(Color.white.opacity(0.5))
                                }
                                .frame(width: 48, alignment: .leading)

                                HStack(spacing: 4) {
                                    AetherWeatherGlyph(symbolName: dayWmo.sfSymbol, size: 16)
                                    AetherWeatherGlyph(symbolName: nightWmo.sfSymbol, size: 13)
                                }
                                .frame(width: 44)

                                Text(WeatherMeta.formatTemp(d.tempMin, unit: store.units.temp, decimals: 0))
                                    .font(.system(size: 12, design: .monospaced))
                                    .foregroundStyle(Color.white.opacity(0.62))
                                    .frame(width: 34, alignment: .trailing)

                                GeometryReader { g in
                                    let span = globalMax - globalMin
                                    let sFrac = max(0, min(1, (d.tempMin - globalMin) / span))
                                    let wFrac = max(0.08, min(1 - sFrac, (d.tempMax - d.tempMin) / span))
                                    ZStack(alignment: .leading) {
                                        Capsule().fill(Color.white.opacity(0.08))
                                        Capsule()
                                            .fill(LinearGradient(colors: [Color(hex: "#10B981"), Color(hex: "#38BDF8"), Color(hex: "#FACC15")], startPoint: .leading, endPoint: .trailing))
                                            .frame(width: g.size.width * wFrac)
                                            .offset(x: g.size.width * sFrac)
                                    }
                                }
                                .frame(height: 6)

                                Text(WeatherMeta.formatTemp(d.tempMax, unit: store.units.temp, decimals: 0))
                                    .font(.system(size: 12, weight: .semibold, design: .monospaced))
                                    .foregroundStyle(.white)
                                    .frame(width: 34, alignment: .trailing)
                            }

                            HStack(spacing: 10) {
                                Text("昼 \(d.textDay) / 夜 \(d.textNight)")
                                Text("· \(d.windDirDay) \(d.windScaleDay)")
                                if let uv = d.uvIndex { Text("· UV \(Int(uv.rounded()))") }
                                if let hum = d.humidity { Text("· 湿 \(Int(hum.rounded()))%") }
                            }
                            .font(.system(size: 10, design: .monospaced))
                            .foregroundStyle(Color.white.opacity(0.55))
                        }
                        .padding(.vertical, 10)

                        if idx < daily.count - 1 {
                            Divider().overlay(Color.white.opacity(0.06))
                        }
                    }
                }
            }
        }
    }
}
