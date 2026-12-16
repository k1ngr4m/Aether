import SwiftUI
import Charts

public struct OpenMeteoHeroView: View {
    @Bindable public var store: ObservatoryStore
    @Environment(\.horizontalSizeClass) private var sizeClass

    public init(store: ObservatoryStore) {
        self.store = store
    }

    public var body: some View {
        ScrollView(.vertical, showsIndicators: false) {
            LazyVStack(spacing: 16) {
                if let err = store.errorMessage, store.bundle == nil {
                    errorCard(err)
                } else if let bundle = store.bundle {
                    heroContent(bundle)
                } else {
                    loadingSkeleton
                }
            }
            .padding(.horizontal, 16)
            .padding(.top, 8)
            .padding(.bottom, 120)
        }
        .refreshable {
            store.refreshActiveEngine()
        }
    }

    @ViewBuilder
    private func heroContent(_ bundle: FullWeatherBundle) -> some View {
        let cur = bundle.forecast.current
        let wmo = WeatherMeta.wmoMeta(code: cur.weatherCode, isDay: cur.isDay)
        let daily = bundle.forecast.daily
        let tMax = daily.temperature2mMax?.first ?? nil
        let tMin = daily.temperature2mMin?.first ?? nil
        let popMax = daily.precipitationProbabilityMax?.first ?? nil
        let aqi = bundle.airQuality?.current.usAqi

        let currentHourIdx: Int = {
            let prefix = String(cur.time.prefix(13))
            return bundle.forecast.hourly.time.firstIndex(where: { $0.hasPrefix(prefix) }) ?? 0
        }()

        // Top Hero Block (2-column on iPad, stacked on iPhone)
        let isWide = sizeClass == .regular
        Group {
            if isWide {
                HStack(alignment: .top, spacing: 16) {
                    heroPrimaryCard(bundle: bundle, wmo: wmo, tMax: tMax, tMin: tMin, popMax: popMax, aqi: aqi)
                        .frame(maxWidth: .infinity)
                    VStack(spacing: 14) {
                        minutely15Card(bundle)
                        sunArcCard(bundle)
                    }
                    .frame(maxWidth: .infinity)
                }
            } else {
                heroPrimaryCard(bundle: bundle, wmo: wmo, tMax: tMax, tMin: tMin, popMax: popMax, aqi: aqi)
                scenePreviewStrip
                minutely15Card(bundle)
                sunArcCard(bundle)
            }
        }

        if isWide {
            scenePreviewStrip
        }

        // 6-Card Precision Telemetry Grid
        let columns = isWide
            ? Array(repeating: GridItem(.flexible(), spacing: 12), count: 3)
            : Array(repeating: GridItem(.flexible(), spacing: 12), count: 2)

        LazyVGrid(columns: columns, spacing: 12) {
            windTelemetryCard(cur: cur)
            pressureTelemetryCard(bundle: bundle, currentHourIdx: currentHourIdx)
            humidityTelemetryCard(bundle: bundle, currentHourIdx: currentHourIdx)
            visibilityCloudsCard(bundle: bundle, currentHourIdx: currentHourIdx)
            uvRadiationCard(bundle: bundle, currentHourIdx: currentHourIdx)
            aqiConvectiveCard(bundle: bundle, currentHourIdx: currentHourIdx)
        }

        // Raw Telemetry & Source Footer
        AetherBezelCard(cornerRadius: 20, padding: 14) {
            HStack {
                VStack(alignment: .leading, spacing: 3) {
                    Text("Open-Meteo 全维度大气数据引擎")
                        .font(.system(size: 12, weight: .semibold))
                        .foregroundStyle(.white)
                    Text("单坐标 140+ 实时变量 · \(WeatherMeta.modelMeta(bundle.modelId).name)")
                        .font(.system(size: 10))
                        .foregroundStyle(Color.white.opacity(0.55))
                }
                Spacer()
                Button {
                    HapticsEngine.impact(.light)
                    store.isRawTelemetryPresented = true
                } label: {
                    Label("原始矩阵", systemImage: "chevron.left.forwardslash.chevron.right")
                        .font(.system(size: 11, weight: .semibold))
                        .foregroundStyle(AetherTheme.openMeteoAccent)
                        .padding(.horizontal, 10)
                        .padding(.vertical, 6)
                        .background(AetherTheme.openMeteoAccent.opacity(0.14), in: Capsule())
                        .overlay(Capsule().strokeBorder(AetherTheme.openMeteoAccent.opacity(0.35), lineWidth: 0.7))
                }
            }
        }
    }

    private func heroPrimaryCard(
        bundle: FullWeatherBundle,
        wmo: WmoMeta,
        tMax: Double?,
        tMin: Double?,
        popMax: Double?,
        aqi: Double?
    ) -> some View {
        let cur = bundle.forecast.current
        let briefing = WeatherMeta.buildWeatherBriefing(
            tempC: cur.temperature2m,
            apparentC: cur.apparentTemperature,
            weatherZh: wmo.zh,
            windKmh: cur.windSpeed10m,
            windDir: cur.windDirection10m,
            humidity: cur.relativeHumidity2m,
            aqi: aqi,
            precipProbMax: popMax,
            tMaxC: tMax,
            tMinC: tMin,
            units: store.units
        )

        return AetherBezelCard(cornerRadius: 28, padding: 18, accentGlow: Color(hex: wmo.accentHex)) {
            VStack(alignment: .leading, spacing: 14) {
                // Location Row + Favorite Star
                HStack(spacing: 8) {
                    Button {
                        HapticsEngine.impact(.light)
                        store.isCityManagerPresented = true
                    } label: {
                        HStack(spacing: 6) {
                            Image(systemName: "mappin.and.ellipse")
                                .font(.system(size: 11))
                                .foregroundStyle(AetherTheme.openMeteoAccent)
                            Text(bundle.location.name)
                                .font(.system(size: 13, weight: .semibold))
                                .foregroundStyle(.white)
                                .lineLimit(1)
                            Text(bundle.location.sublabel)
                                .font(.system(size: 11))
                                .foregroundStyle(Color.white.opacity(0.55))
                                .lineLimit(1)
                        }
                        .padding(.horizontal, 10)
                        .padding(.vertical, 5)
                        .background(Color.white.opacity(0.07), in: Capsule())
                    }

                    Spacer()

                    Button {
                        store.toggleFavorite()
                    } label: {
                        Image(systemName: store.isFavorite ? "star.fill" : "star")
                            .font(.system(size: 14, weight: .semibold))
                            .foregroundStyle(store.isFavorite ? Color(hex: "#FACC15") : Color.white.opacity(0.65))
                            .frame(width: 32, height: 32)
                            .background(Color.white.opacity(0.07), in: Circle())
                    }
                }

                // Coordinates · Elevation · Obs Time
                HStack(spacing: 10) {
                    Text(WeatherMeta.formatCoordinatePair(lat: bundle.location.latitude, lon: bundle.location.longitude))
                    if let elev = bundle.location.elevation {
                        Text("· 海拔 \(Int(elev.rounded()))m")
                    }
                    Text("· \(cur.time.replacingOccurrences(of: "T", with: " "))")
                }
                .font(.system(size: 10.5, design: .monospaced))
                .foregroundStyle(Color.white.opacity(0.56))
                .lineLimit(1)
                .minimumScaleFactor(0.85)

                // Giant Temperature + Condition Cluster
                HStack(alignment: .center, spacing: 14) {
                    HStack(alignment: .top, spacing: 2) {
                        Text(WeatherMeta.formatTemp(cur.temperature2m, unit: store.units.temp, decimals: 1).replacingOccurrences(of: "°", with: ""))
                            .font(.system(size: 62, weight: .thin, design: .rounded))
                            .monospacedDigit()
                            .foregroundStyle(.white)
                            .fixedSize(horizontal: true, vertical: false)
                        Text(store.units.temp.symbol)
                            .font(.system(size: 19, weight: .light, design: .monospaced))
                            .foregroundStyle(AetherTheme.openMeteoAccent)
                            .padding(.top, 9)
                    }

                    Spacer(minLength: 4)

                    HStack(spacing: 10) {
                        AetherWeatherGlyph(symbolName: wmo.sfSymbol, size: 30)
                        VStack(alignment: .leading, spacing: 2) {
                            Text(wmo.zh)
                                .font(.system(size: 19, weight: .semibold))
                                .foregroundStyle(.white)
                                .lineLimit(1)
                            Text("WMO #\(wmo.code) · \(wmo.en)")
                                .font(.system(size: 10.5, design: .monospaced))
                                .foregroundStyle(Color.white.opacity(0.55))
                                .lineLimit(1)
                                .minimumScaleFactor(0.85)
                        }
                    }
                }

                // Full-width Feels-like & Hi/Lo Metric Pills (zero wrapping)
                HStack(spacing: 8) {
                    AetherBadgePill("体感 \(WeatherMeta.formatTemp(cur.apparentTemperature, unit: store.units.temp))", color: Color(hex: "#BAE6FD"))
                    if let mx = tMax {
                        AetherBadgePill("最高 \(WeatherMeta.formatTemp(mx, unit: store.units.temp, decimals: 0))", color: Color(hex: "#FCA5A5"))
                    }
                    if let mn = tMin {
                        AetherBadgePill("最低 \(WeatherMeta.formatTemp(mn, unit: store.units.temp, decimals: 0))", color: Color(hex: "#93C5FD"))
                    }
                    Spacer()
                }

                // Intelligent Briefing Copy
                Text(briefing)
                    .font(.system(size: 12.5))
                    .foregroundStyle(Color.white.opacity(0.76))
                    .lineSpacing(4)
            }
        }
    }

    private var scenePreviewStrip: some View {
        ScrollView(.horizontal, showsIndicators: false) {
            HStack(spacing: 7) {
                Label("苍穹引擎", systemImage: "sparkles")
                    .font(.system(size: 10.5, weight: .semibold))
                    .foregroundStyle(AetherTheme.openMeteoAccent)
                    .padding(.trailing, 4)

                ForEach(SceneOverride.allCases) { chip in
                    Button {
                        HapticsEngine.selection()
                        withAnimation(.easeInOut(duration: 0.35)) {
                            store.sceneOverride = chip
                        }
                    } label: {
                        Text(chip.labelZh)
                            .font(.system(size: 11, weight: store.sceneOverride == chip ? .semibold : .medium))
                            .foregroundStyle(store.sceneOverride == chip ? .white : Color.white.opacity(0.62))
                            .padding(.horizontal, 10)
                            .padding(.vertical, 5.5)
                            .background(
                                store.sceneOverride == chip
                                ? AetherTheme.openMeteoAccent.opacity(0.28)
                                : Color.white.opacity(0.06),
                                in: Capsule()
                            )
                            .overlay(
                                Capsule().strokeBorder(
                                    store.sceneOverride == chip ? AetherTheme.openMeteoAccent.opacity(0.65) : Color.white.opacity(0.08),
                                    lineWidth: 0.7
                                )
                            )
                    }
                }
            }
        }
    }

    // MARK: - 6-Hour Minutely-15 Nowcast Swift Chart

    private struct MinutelyPoint: Identifiable {
        let id: Int
        let label: String
        let temp: Double
        let precip: Double
    }

    private func minutely15Card(_ bundle: FullWeatherBundle) -> some View {
        let m15 = bundle.forecast.minutely15
        let points: [MinutelyPoint] = {
            guard let m = m15, !m.time.isEmpty else { return [] }
            let curPrefix = String(bundle.forecast.current.time.prefix(13))
            let start = m.time.firstIndex(where: { $0.hasPrefix(curPrefix) }) ?? 0
            let end = min(m.time.count, start + 24)
            return (start..<end).enumerated().compactMap { offset, idx in
                let rawT = m.temperature2m?[safe: idx] ?? nil
                guard let t = WeatherMeta.convertTemp(rawT, unit: store.units.temp) else { return nil }
                let p = (m.precipitation?[safe: idx] ?? nil) ?? 0
                let hhmm = m.time[idx].count >= 16 ? String(m.time[idx].dropFirst(11).prefix(5)) : m.time[idx]
                return MinutelyPoint(id: offset, label: hhmm, temp: t, precip: p)
            }
        }()
        let totalPrecip = points.reduce(0.0) { $0 + $1.precip }

        return AetherBezelCard(cornerRadius: 22, padding: 14) {
            VStack(alignment: .leading, spacing: 10) {
                HStack {
                    VStack(alignment: .leading, spacing: 2) {
                        Text("未来 6 小时逐 15 分钟临近预报")
                            .font(.system(size: 13, weight: .semibold))
                            .foregroundStyle(.white)
                        Text("预计累计降水 \(WeatherMeta.formatPrecip(totalPrecip, unit: store.units.precip))")
                            .font(.system(size: 10.5, design: .monospaced))
                            .foregroundStyle(Color.white.opacity(0.58))
                    }
                    Spacer()
                    AetherBadgePill("15-MIN LIVE", color: AetherTheme.openMeteoAccent)
                }

                if points.isEmpty {
                    Text("当前模式未提供 15 分钟级序列")
                        .font(.system(size: 11))
                        .foregroundStyle(Color.white.opacity(0.5))
                        .frame(height: 110)
                        .frame(maxWidth: .infinity)
                } else {
                    let temps = points.map(\.temp)
                    let minT = (temps.min() ?? 0) - 1.5
                    let maxT = (temps.max() ?? 10) + 1.5
                    Chart(points) { pt in
                        AreaMark(
                            x: .value("时间", pt.id),
                            yStart: .value("基线", minT),
                            yEnd: .value("气温", pt.temp)
                        )
                        .foregroundStyle(
                            LinearGradient(
                                colors: [AetherTheme.openMeteoAccent.opacity(0.28), .clear],
                                startPoint: .top,
                                endPoint: .bottom
                            )
                        )
                        .interpolationMethod(.catmullRom)

                        LineMark(
                            x: .value("时间", pt.id),
                            y: .value("气温", pt.temp)
                        )
                        .foregroundStyle(Color.white)
                        .lineStyle(StrokeStyle(lineWidth: 2.2))
                        .interpolationMethod(.catmullRom)

                        if pt.precip > 0.01 {
                            BarMark(
                                x: .value("时间", pt.id),
                                yStart: .value("基线", minT),
                                yEnd: .value("降水", minT + min(maxT - minT, pt.precip * 2.5))
                            )
                            .foregroundStyle(Color(hex: "#38BDF8").opacity(0.6))
                        }
                    }
                    .chartYScale(domain: minT...maxT)
                    .chartXAxis {
                        AxisMarks(values: [0, 6, 12, 18, max(0, points.count - 1)]) { val in
                            if let idx = val.as(Int.self), let pt = points[safe: idx] {
                                AxisValueLabel {
                                    Text(pt.label)
                                        .font(.system(size: 9.5, design: .monospaced))
                                        .foregroundStyle(Color.white.opacity(0.55))
                                }
                            }
                        }
                    }
                    .chartYAxis {
                        AxisMarks(position: .leading, values: .automatic(desiredCount: 4)) { val in
                            AxisGridLine(stroke: StrokeStyle(lineWidth: 0.5)).foregroundStyle(Color.white.opacity(0.08))
                            AxisValueLabel {
                                if let v = val.as(Double.self) {
                                    Text("\(Int(v.rounded()))°")
                                        .font(.system(size: 9.5, design: .monospaced))
                                        .foregroundStyle(Color.white.opacity(0.55))
                                }
                            }
                        }
                    }
                    .frame(height: 120)
                }
            }
        }
    }

    private func sunArcCard(_ bundle: FullWeatherBundle) -> some View {
        let srRaw = bundle.forecast.daily.sunrise?.first ?? ""
        let ssRaw = bundle.forecast.daily.sunset?.first ?? ""
        let srLabel = srRaw.count >= 16 ? String(srRaw.dropFirst(11).prefix(5)) : "--:--"
        let ssLabel = ssRaw.count >= 16 ? String(ssRaw.dropFirst(11).prefix(5)) : "--:--"
        let curMin = Double(WeatherMeta.parseLocalMinutes(bundle.forecast.current.time))
        let srMin = Double(WeatherMeta.parseLocalMinutes(srRaw))
        let ssMin = Double(WeatherMeta.parseLocalMinutes(ssRaw))
        let prog = ssMin > srMin ? (curMin - srMin) / (ssMin - srMin) : 0.5

        let dayH = (bundle.forecast.daily.daylightDuration?.first ?? nil).map { String(format: "白昼 %.1fh", $0 / 3600.0) }
        let sunH = (bundle.forecast.daily.sunshineDuration?.first ?? nil).map { String(format: "日照 %.1fh", $0 / 3600.0) }
        let hint = [dayH, sunH].compactMap { $0 }.joined(separator: " · ")

        return AetherBezelCard(cornerRadius: 22, padding: 14) {
            AetherSunArcView(
                sunriseLabel: srLabel,
                sunsetLabel: ssLabel,
                progress: prog,
                daylightHint: hint.isEmpty ? nil : hint,
                accent: AetherTheme.openMeteoAccent
            )
        }
    }

    // MARK: - 6 Precision Telemetry Cards

    private func windTelemetryCard(cur: CoreForecastResponse.CurrentBlock) -> some View {
        let compass = WeatherMeta.degreesToCompass(cur.windDirection10m)
        let beaufort = WeatherMeta.beaufortScale(cur.windSpeed10m)
        return AetherBezelCard(cornerRadius: 20, padding: 13) {
            VStack(alignment: .leading, spacing: 8) {
                HStack {
                    Label("风速与阵风", systemImage: "wind")
                        .font(.system(size: 11, weight: .medium))
                        .foregroundStyle(Color.white.opacity(0.65))
                    Spacer()
                    Text(compass.en)
                        .font(.system(size: 10, weight: .bold, design: .monospaced))
                        .foregroundStyle(AetherTheme.openMeteoAccent)
                }
                HStack {
                    VStack(alignment: .leading, spacing: 2) {
                        Text(WeatherMeta.formatWind(cur.windSpeed10m, unit: store.units.wind))
                            .font(.system(size: 18, weight: .semibold, design: .monospaced))
                            .foregroundStyle(.white)
                        Text("阵风 \(WeatherMeta.formatWind(cur.windGusts10m, unit: store.units.wind))")
                            .font(.system(size: 10.5, design: .monospaced))
                            .foregroundStyle(Color.white.opacity(0.6))
                    }
                    Spacer()
                    AetherWindCompass(degrees: cur.windDirection10m, accent: AetherTheme.openMeteoAccent)
                }
                Text("\(compass.zh)风 (\(Int(cur.windDirection10m.rounded()))°) · \(beaufort.label)")
                    .font(.system(size: 10))
                    .foregroundStyle(Color.white.opacity(0.55))
                    .lineLimit(1)
            }
        }
    }

    private func pressureTelemetryCard(bundle: FullWeatherBundle, currentHourIdx: Int) -> some View {
        let cur = bundle.forecast.current
        let pPrev = bundle.forecast.hourly.pressureMsl?[safe: max(0, currentHourIdx - 3)] ?? cur.pressureMsl
        let delta = cur.pressureMsl - (pPrev ?? cur.pressureMsl)
        let trendText = delta > 0.4 ? "↑ 上升" : (delta < -0.4 ? "↓ 下降" : "→ 平稳")
        let ratio = min(1.0, max(0.0, (cur.pressureMsl - 975.0) / 70.0))

        return AetherBezelCard(cornerRadius: 20, padding: 13) {
            VStack(alignment: .leading, spacing: 8) {
                HStack {
                    Label("海平面气压", systemImage: "gauge.with.dots.needle.50percent")
                        .font(.system(size: 11, weight: .medium))
                        .foregroundStyle(Color.white.opacity(0.65))
                    Spacer()
                    Text(trendText)
                        .font(.system(size: 10, weight: .semibold))
                        .foregroundStyle(Color.white.opacity(0.75))
                }
                Text(WeatherMeta.formatPressure(cur.pressureMsl, unit: store.units.pressure))
                    .font(.system(size: 18, weight: .semibold, design: .monospaced))
                    .foregroundStyle(.white)
                Text("本站 \(WeatherMeta.formatPressure(cur.surfacePressure, unit: store.units.pressure))")
                    .font(.system(size: 10.5, design: .monospaced))
                    .foregroundStyle(Color.white.opacity(0.58))
                GeometryReader { g in
                    ZStack(alignment: .leading) {
                        Capsule().fill(Color.white.opacity(0.1))
                        Capsule()
                            .fill(LinearGradient(colors: [Color(hex: "#818CF8"), Color(hex: "#38BDF8"), Color(hex: "#FACC15")], startPoint: .leading, endPoint: .trailing))
                            .frame(width: g.size.width * ratio)
                    }
                }
                .frame(height: 5)
            }
        }
    }

    private func humidityTelemetryCard(bundle: FullWeatherBundle, currentHourIdx: Int) -> some View {
        let cur = bundle.forecast.current
        let dew = bundle.forecast.hourly.dewPoint2m?[safe: currentHourIdx] ?? nil
        let wet = bundle.forecast.hourly.wetBulbTemperature2m?[safe: currentHourIdx] ?? nil
        let vpd = bundle.forecast.hourly.vapourPressureDeficit?[safe: currentHourIdx] ?? nil
        return AetherBezelCard(cornerRadius: 20, padding: 13) {
            VStack(alignment: .leading, spacing: 8) {
                HStack {
                    Label("湿度与露点", systemImage: "drop.fill")
                        .font(.system(size: 11, weight: .medium))
                        .foregroundStyle(Color.white.opacity(0.65))
                    Spacer()
                    if let v = vpd {
                        Text(String(format: "VPD %.2f", v))
                            .font(.system(size: 9.5, design: .monospaced))
                            .foregroundStyle(Color.white.opacity(0.55))
                    }
                }
                Text("\(Int(cur.relativeHumidity2m.rounded()))%")
                    .font(.system(size: 20, weight: .semibold, design: .monospaced))
                    .foregroundStyle(.white)
                Text("露点 \(WeatherMeta.formatTemp(dew, unit: store.units.temp)) · 湿球 \(WeatherMeta.formatTemp(wet, unit: store.units.temp))")
                    .font(.system(size: 10, design: .monospaced))
                    .foregroundStyle(Color.white.opacity(0.58))
                    .lineLimit(1)
                    .minimumScaleFactor(0.8)
                GeometryReader { g in
                    ZStack(alignment: .leading) {
                        Capsule().fill(Color.white.opacity(0.1))
                        Capsule().fill(AetherTheme.openMeteoAccent).frame(width: g.size.width * min(1, cur.relativeHumidity2m / 100.0))
                    }
                }
                .frame(height: 5)
            }
        }
    }

    private func visibilityCloudsCard(bundle: FullWeatherBundle, currentHourIdx: Int) -> some View {
        let visM = bundle.forecast.hourly.visibility?[safe: currentHourIdx] ?? nil
        let visKm = visM.map { String(format: "%.1f km", $0 / 1000.0) } ?? "--"
        let low = Int(((bundle.forecast.hourly.cloudCoverLow?[safe: currentHourIdx] ?? nil) ?? 0).rounded())
        let mid = Int(((bundle.forecast.hourly.cloudCoverMid?[safe: currentHourIdx] ?? nil) ?? 0).rounded())
        let high = Int(((bundle.forecast.hourly.cloudCoverHigh?[safe: currentHourIdx] ?? nil) ?? 0).rounded())
        return AetherBezelCard(cornerRadius: 20, padding: 13) {
            VStack(alignment: .leading, spacing: 8) {
                HStack {
                    Label("能见度云层", systemImage: "eye.fill")
                        .font(.system(size: 11, weight: .medium))
                        .foregroundStyle(Color.white.opacity(0.65))
                    Spacer()
                    Text("总云 \(Int(bundle.forecast.current.cloudCover.rounded()))%")
                        .font(.system(size: 9.5, design: .monospaced))
                        .foregroundStyle(Color.white.opacity(0.6))
                }
                Text(visKm)
                    .font(.system(size: 19, weight: .semibold, design: .monospaced))
                    .foregroundStyle(.white)
                Text("低 \(low)% · 中 \(mid)% · 高 \(high)%")
                    .font(.system(size: 10, design: .monospaced))
                    .foregroundStyle(Color.white.opacity(0.58))
                    .lineLimit(1)
                    .minimumScaleFactor(0.85)
                GeometryReader { g in
                    ZStack(alignment: .leading) {
                        Capsule().fill(Color.white.opacity(0.1))
                        Capsule().fill(Color.white.opacity(0.65)).frame(width: g.size.width * min(1, bundle.forecast.current.cloudCover / 100.0))
                    }
                }
                .frame(height: 5)
            }
        }
    }

    private func uvRadiationCard(bundle: FullWeatherBundle, currentHourIdx: Int) -> some View {
        let uv = bundle.forecast.hourly.uvIndex?[safe: currentHourIdx] ?? bundle.airQuality?.current.uvIndex
        let uvClr = bundle.forecast.hourly.uvIndexClearSky?[safe: currentHourIdx] ?? nil
        let swr = bundle.forecast.hourly.shortwaveRadiation?[safe: currentHourIdx] ?? nil
        let meta = WeatherMeta.uvMeta(uv)

        return AetherBezelCard(cornerRadius: 20, padding: 13) {
            VStack(alignment: .leading, spacing: 8) {
                HStack {
                    Label("紫外与辐射", systemImage: "sun.max.fill")
                        .font(.system(size: 11, weight: .medium))
                        .foregroundStyle(Color.white.opacity(0.65))
                    Spacer()
                    Text(meta.label)
                        .font(.system(size: 10, weight: .semibold))
                        .foregroundStyle(Color(hex: meta.hexColor))
                }
                Text(uv.map { String(format: "UV %.1f", $0) } ?? "UV --")
                    .font(.system(size: 19, weight: .semibold, design: .monospaced))
                    .foregroundStyle(.white)
                Text(swr.map { String(format: "短波 %.0f W/m²", $0) } ?? "短波 -- W/m²")
                    .font(.system(size: 10.5, design: .monospaced))
                    .foregroundStyle(Color.white.opacity(0.58))
                Text(uvClr.map { String(format: "晴空 UV %.1f · %@", $0, meta.advice) } ?? meta.advice)
                    .font(.system(size: 9.5))
                    .foregroundStyle(Color.white.opacity(0.52))
                    .lineLimit(1)
            }
        }
    }

    private func aqiConvectiveCard(bundle: FullWeatherBundle, currentHourIdx: Int) -> some View {
        let aqi = bundle.airQuality?.current.usAqi
        let meta = WeatherMeta.aqiMeta(aqi)
        let cape = bundle.forecast.hourly.cape?[safe: currentHourIdx] ?? nil
        let frz = bundle.forecast.hourly.freezingLevelHeight?[safe: currentHourIdx] ?? nil
        let blh = bundle.forecast.hourly.boundaryLayerHeight?[safe: currentHourIdx] ?? nil
        return AetherBezelCard(cornerRadius: 20, padding: 13) {
            VStack(alignment: .leading, spacing: 8) {
                HStack {
                    Label("空气与对流", systemImage: "bolt.shield.fill")
                        .font(.system(size: 11, weight: .medium))
                        .foregroundStyle(Color.white.opacity(0.65))
                    Spacer()
                    AetherBadgePill(meta.label, color: Color(hex: meta.hexColor))
                }
                Text(aqi.map { "AQI \(Int($0.rounded()))" } ?? "AQI --")
                    .font(.system(size: 19, weight: .semibold, design: .monospaced))
                    .foregroundStyle(.white)
                Text(cape.map { String(format: "CAPE %.0f J/kg", $0) } ?? "CAPE -- J/kg")
                    .font(.system(size: 10.5, design: .monospaced))
                    .foregroundStyle(Color.white.opacity(0.58))
                Text("0°层 \(frz.map { "\(Int($0.rounded()))m" } ?? "--") · 边界层 \(blh.map { "\(Int($0.rounded()))m" } ?? "--")")
                    .font(.system(size: 9.5, design: .monospaced))
                    .foregroundStyle(Color.white.opacity(0.52))
                    .lineLimit(1)
                    .minimumScaleFactor(0.8)
            }
        }
    }

    private func errorCard(_ msg: String) -> some View {
        AetherBezelCard(cornerRadius: 24, padding: 20, accentGlow: AetherTheme.roseAccent) {
            VStack(alignment: .leading, spacing: 12) {
                Label("气象数据拉取异常", systemImage: "exclamationmark.triangle.fill")
                    .font(.system(size: 15, weight: .semibold))
                    .foregroundStyle(AetherTheme.roseAccent)
                Text(msg)
                    .font(.system(size: 12.5))
                    .foregroundStyle(Color.white.opacity(0.75))
                Button {
                    store.refreshActiveEngine()
                } label: {
                    Label("重新请求", systemImage: "arrow.clockwise")
                        .font(.system(size: 12, weight: .semibold))
                        .foregroundStyle(.white)
                        .padding(.horizontal, 14)
                        .padding(.vertical, 8)
                        .background(AetherTheme.openMeteoAccent.opacity(0.32), in: Capsule())
                }
            }
        }
    }

    private var loadingSkeleton: some View {
        VStack(spacing: 14) {
            AetherSkeletonBlock(height: 210, cornerRadius: 26)
            AetherSkeletonBlock(height: 150, cornerRadius: 22)
            LazyVGrid(columns: [GridItem(.flexible()), GridItem(.flexible())], spacing: 12) {
                ForEach(0..<6, id: \.self) { _ in
                    AetherSkeletonBlock(height: 112, cornerRadius: 20)
                }
            }
        }
    }
}
