import SwiftUI
import Charts

public struct QWeatherHeroView: View {
    @Bindable public var store: ObservatoryStore
    @State private var expandedAlertId: String? = nil

    public init(store: ObservatoryStore) {
        self.store = store
    }

    public var body: some View {
        ScrollView(.vertical, showsIndicators: false) {
            LazyVStack(spacing: 16) {
                if !store.isQWeatherConfigured {
                    unconfiguredOnboardingCard
                } else if let err = store.qweatherData?.error, store.qweatherData?.now == nil {
                    errorCard(err)
                } else if let data = store.qweatherData, let now = data.now {
                    heroContent(data: data, now: now)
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

    // MARK: - Unconfigured Onboarding

    private var unconfiguredOnboardingCard: some View {
        AetherBezelCard(cornerRadius: 28, padding: 20, accentGlow: AetherTheme.qweatherAccent) {
            VStack(alignment: .leading, spacing: 14) {
                HStack(spacing: 10) {
                    Image(systemName: "key.radiowaves.forward.fill")
                        .font(.system(size: 22))
                        .foregroundStyle(AetherTheme.qweatherAccent)
                    VStack(alignment: .leading, spacing: 2) {
                        Text("启用和风天气 QWeather 全站模式")
                            .font(.system(size: 16, weight: .bold))
                            .foregroundStyle(.white)
                        Text("50,000 次/月免费配额 · 覆盖 8 大基础气象服务")
                            .font(.system(size: 11))
                            .foregroundStyle(Color.white.opacity(0.62))
                    }
                }

                Text("支持 Weather v1/v7 实况与 48h/7日预报、5 分钟级降雨、官方灾害预警、16 项生活指数、多国标准 AQI、太阳高度角与月相、过去 10 日时光机及周边景区 POI 观测。凭据加密保存在本机 iOS Keychain 中。")
                    .font(.system(size: 12.5))
                    .foregroundStyle(Color.white.opacity(0.76))
                    .lineSpacing(4)

                HStack(spacing: 10) {
                    Button {
                        HapticsEngine.impact(.medium)
                        store.isSettingsPresented = true
                    } label: {
                        Label("配置 Host 与 Key / JWT", systemImage: "key.fill")
                            .font(.system(size: 12.5, weight: .semibold))
                            .foregroundStyle(.white)
                            .padding(.horizontal, 14)
                            .padding(.vertical, 10)
                            .background(AetherTheme.qweatherAccent.opacity(0.35), in: Capsule())
                            .overlay(Capsule().strokeBorder(AetherTheme.qweatherAccent.opacity(0.75), lineWidth: 0.9))
                    }

                    Button {
                        store.changeModel(.bestMatch)
                    } label: {
                        Text("切回零 Key Open-Meteo")
                            .font(.system(size: 12, weight: .medium))
                            .foregroundStyle(AetherTheme.openMeteoAccent)
                            .padding(.horizontal, 12)
                            .padding(.vertical, 10)
                            .background(AetherTheme.openMeteoAccent.opacity(0.14), in: Capsule())
                    }
                }
            }
        }
    }

    // MARK: - Active QWeather Hero

    @ViewBuilder
    private func heroContent(data: QWeatherLocationData, now: QWeatherNowData) -> some View {
        let wmo = WeatherMeta.qweatherCodeToWmo(now.conditionCode)
        let isDay = WeatherMeta.isQWeatherNightCode(now.conditionCode) ? 0 : 1
        let meta = WeatherMeta.wmoMeta(code: wmo, isDay: isDay)

        // Official Weather Alerts Banner (if active)
        if let alerts = data.alerts?.alerts, !alerts.isEmpty {
            ForEach(alerts) { alert in
                alertBanner(alert)
            }
        }

        // Primary QWeather Hero Card
        AetherBezelCard(cornerRadius: 28, padding: 18, accentGlow: AetherTheme.qweatherAccent) {
            VStack(alignment: .leading, spacing: 14) {
                HStack(spacing: 8) {
                    Button {
                        HapticsEngine.impact(.light)
                        store.isCityManagerPresented = true
                    } label: {
                        HStack(spacing: 6) {
                            Image(systemName: "mappin.and.ellipse")
                                .font(.system(size: 11))
                                .foregroundStyle(AetherTheme.qweatherAccent)
                            Text(data.geoLocation?.name ?? store.location.name)
                                .font(.system(size: 13, weight: .semibold))
                                .foregroundStyle(.white)
                            if let id = data.geoLocation?.id {
                                Text("#\(id)")
                                    .font(.system(size: 10, design: .monospaced))
                                    .foregroundStyle(AetherTheme.qweatherAccent.opacity(0.85))
                            }
                        }
                        .padding(.horizontal, 10)
                        .padding(.vertical, 5)
                        .background(Color.white.opacity(0.07), in: Capsule())
                    }

                    Spacer()

                    AetherBadgePill("QW \(now.sourceVersion.uppercased())", color: AetherTheme.qweatherAccent)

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

                HStack(spacing: 8) {
                    Text(WeatherMeta.formatCoordinatePair(lat: store.location.latitude, lon: store.location.longitude))
                    if let adm = data.geoLocation?.adm1 {
                        Text("· \(adm)")
                    }
                    Text("· \(now.obsTime.replacingOccurrences(of: "T", with: " ").prefix(16))")
                }
                .font(.system(size: 10.5, design: .monospaced))
                .foregroundStyle(Color.white.opacity(0.55))
                .lineLimit(1)

                HStack(alignment: .center, spacing: 14) {
                    HStack(alignment: .top, spacing: 2) {
                        Text(WeatherMeta.formatTemp(now.temp, unit: store.units.temp, decimals: 1).replacingOccurrences(of: "°", with: ""))
                            .font(.system(size: 62, weight: .thin, design: .rounded))
                            .monospacedDigit()
                            .foregroundStyle(.white)
                            .fixedSize(horizontal: true, vertical: false)
                        Text(store.units.temp.symbol)
                            .font(.system(size: 19, weight: .light, design: .monospaced))
                            .foregroundStyle(AetherTheme.qweatherAccent)
                            .padding(.top, 9)
                    }

                    Spacer(minLength: 4)

                    HStack(spacing: 10) {
                        AetherWeatherGlyph(symbolName: meta.sfSymbol, size: 30)
                        VStack(alignment: .leading, spacing: 2) {
                            Text(now.conditionText)
                                .font(.system(size: 19, weight: .semibold))
                                .foregroundStyle(.white)
                                .lineLimit(1)
                            Text("和风 #\(now.conditionCode) · \(now.windDir) \(now.windScale)")
                                .font(.system(size: 10.5, design: .monospaced))
                                .foregroundStyle(Color.white.opacity(0.55))
                                .lineLimit(1)
                        }
                    }
                }

                HStack(spacing: 8) {
                    AetherBadgePill("体感 \(WeatherMeta.formatTemp(now.feelsLike, unit: store.units.temp))", color: Color(hex: "#A7F3D0"))
                    if let d0 = data.daily.first {
                        AetherBadgePill("最高 \(WeatherMeta.formatTemp(d0.tempMax, unit: store.units.temp, decimals: 0))", color: Color(hex: "#FCA5A5"))
                        AetherBadgePill("最低 \(WeatherMeta.formatTemp(d0.tempMin, unit: store.units.temp, decimals: 0))", color: Color(hex: "#93C5FD"))
                    }
                    Spacer()
                }
            }
        }

        // Scene Override Strip
        ScrollView(.horizontal, showsIndicators: false) {
            HStack(spacing: 7) {
                Label("苍穹引擎", systemImage: "sparkles")
                    .font(.system(size: 10.5, weight: .semibold))
                    .foregroundStyle(AetherTheme.qweatherAccent)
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
                            .background(store.sceneOverride == chip ? AetherTheme.qweatherAccent.opacity(0.28) : Color.white.opacity(0.06), in: Capsule())
                            .overlay(Capsule().strokeBorder(store.sceneOverride == chip ? AetherTheme.qweatherAccent.opacity(0.65) : Color.white.opacity(0.08), lineWidth: 0.7))
                    }
                }
            }
        }

        // 5-Minute Minutely Precipitation (Next 2 Hours)
        if let minutely = data.minutely {
            minutely5mCard(minutely)
        }

        // Sun Arc Card
        if let sr = data.astronomy?.sunrise ?? data.daily.first?.sunrise,
           let ss = data.astronomy?.sunset ?? data.daily.first?.sunset {
            let srLabel = sr.count >= 16 ? String(sr.dropFirst(11).prefix(5)) : sr
            let ssLabel = ss.count >= 16 ? String(ss.dropFirst(11).prefix(5)) : ss
            let curMin = Double(WeatherMeta.parseLocalMinutes(now.obsTime))
            let srMin = Double(WeatherMeta.parseLocalMinutes(srLabel))
            let ssMin = Double(WeatherMeta.parseLocalMinutes(ssLabel))
            let prog = ssMin > srMin ? (curMin - srMin) / (ssMin - srMin) : 0.5
            AetherBezelCard(cornerRadius: 22, padding: 14) {
                AetherSunArcView(sunriseLabel: srLabel, sunsetLabel: ssLabel, progress: prog, accent: AetherTheme.qweatherAccent)
            }
        }

        // 6 Telemetry Cards Grid
        LazyVGrid(columns: [GridItem(.flexible(), spacing: 12), GridItem(.flexible(), spacing: 12)], spacing: 12) {
            AetherBezelCard(cornerRadius: 20, padding: 13) {
                VStack(alignment: .leading, spacing: 6) {
                    Label("风速与风向", systemImage: "wind")
                        .font(.system(size: 11, weight: .medium))
                        .foregroundStyle(Color.white.opacity(0.65))
                    HStack {
                        VStack(alignment: .leading, spacing: 2) {
                            Text(WeatherMeta.formatWind(now.windSpeedKmh, unit: store.units.wind))
                                .font(.system(size: 17, weight: .semibold, design: .monospaced))
                                .foregroundStyle(.white)
                            Text("\(now.windDir) · \(now.windScale)")
                                .font(.system(size: 10.5))
                                .foregroundStyle(Color.white.opacity(0.6))
                        }
                        Spacer()
                        AetherWindCompass(degrees: now.windDegree, accent: AetherTheme.qweatherAccent)
                    }
                }
            }

            AetherBezelCard(cornerRadius: 20, padding: 13) {
                VStack(alignment: .leading, spacing: 6) {
                    Label("大气气压", systemImage: "gauge.with.dots.needle.50percent")
                        .font(.system(size: 11, weight: .medium))
                        .foregroundStyle(Color.white.opacity(0.65))
                    Text(WeatherMeta.formatPressure(now.pressureHpa, unit: store.units.pressure))
                        .font(.system(size: 17, weight: .semibold, design: .monospaced))
                        .foregroundStyle(.white)
                    Text("标准压 1013.2 hPa")
                        .font(.system(size: 10, design: .monospaced))
                        .foregroundStyle(Color.white.opacity(0.55))
                }
            }

            AetherBezelCard(cornerRadius: 20, padding: 13) {
                VStack(alignment: .leading, spacing: 6) {
                    Label("相对湿度", systemImage: "drop.fill")
                        .font(.system(size: 11, weight: .medium))
                        .foregroundStyle(Color.white.opacity(0.65))
                    Text("\(Int(now.humidity.rounded()))%")
                        .font(.system(size: 19, weight: .semibold, design: .monospaced))
                        .foregroundStyle(.white)
                    Text("露点 \(WeatherMeta.formatTemp(now.dewPoint, unit: store.units.temp))")
                        .font(.system(size: 10.5, design: .monospaced))
                        .foregroundStyle(Color.white.opacity(0.58))
                }
            }

            AetherBezelCard(cornerRadius: 20, padding: 13) {
                VStack(alignment: .leading, spacing: 6) {
                    Label("能见度与云量", systemImage: "eye.fill")
                        .font(.system(size: 11, weight: .medium))
                        .foregroundStyle(Color.white.opacity(0.65))
                    Text(now.visibilityKm.map { String(format: "%.1f km", $0) } ?? "--")
                        .font(.system(size: 19, weight: .semibold, design: .monospaced))
                        .foregroundStyle(.white)
                    Text("总云量 \(now.cloudCover.map { "\(Int($0.rounded()))%" } ?? "--")")
                        .font(.system(size: 10.5, design: .monospaced))
                        .foregroundStyle(Color.white.opacity(0.58))
                }
            }

            AetherBezelCard(cornerRadius: 20, padding: 13) {
                VStack(alignment: .leading, spacing: 6) {
                    Label("小时降水", systemImage: "cloud.rain.fill")
                        .font(.system(size: 11, weight: .medium))
                        .foregroundStyle(Color.white.opacity(0.65))
                    Text(WeatherMeta.formatPrecip(now.precipMm, unit: store.units.precip))
                        .font(.system(size: 19, weight: .semibold, design: .monospaced))
                        .foregroundStyle(.white)
                    Text(now.precipMm > 0 ? "实况监测到降水" : "当前无明显降水")
                        .font(.system(size: 10.5))
                        .foregroundStyle(Color.white.opacity(0.55))
                }
            }

            let primaryAqi = data.airQuality?.current?.indexes.first
            AetherBezelCard(cornerRadius: 20, padding: 13) {
                VStack(alignment: .leading, spacing: 6) {
                    Label("和风空气指数", systemImage: "aqi.medium")
                        .font(.system(size: 11, weight: .medium))
                        .foregroundStyle(Color.white.opacity(0.65))
                    Text(primaryAqi.map { "AQI \($0.aqiDisplay)" } ?? "AQI --")
                        .font(.system(size: 19, weight: .semibold, design: .monospaced))
                        .foregroundStyle(.white)
                    Text(primaryAqi?.category ?? "正在拉取多标 AQI")
                        .font(.system(size: 10.5))
                        .foregroundStyle(AetherTheme.qweatherAccent)
                }
            }
        }

        // Raw Telemetry Footer
        AetherBezelCard(cornerRadius: 20, padding: 14) {
            HStack {
                VStack(alignment: .leading, spacing: 3) {
                    Text("和风天气 QWeather 全站模式")
                        .font(.system(size: 12, weight: .semibold))
                        .foregroundStyle(.white)
                    Text("零 Open-Meteo 请求 · 8 大免费基础气象服务")
                        .font(.system(size: 10))
                        .foregroundStyle(Color.white.opacity(0.55))
                }
                Spacer()
                Button {
                    HapticsEngine.impact(.light)
                    store.isRawTelemetryPresented = true
                } label: {
                    Label("和风矩阵", systemImage: "chevron.left.forwardslash.chevron.right")
                        .font(.system(size: 11, weight: .semibold))
                        .foregroundStyle(AetherTheme.qweatherAccent)
                        .padding(.horizontal, 10)
                        .padding(.vertical, 6)
                        .background(AetherTheme.qweatherAccent.opacity(0.16), in: Capsule())
                }
            }
        }
    }

    private func alertBanner(_ alert: QWeatherAlertItem) -> some View {
        let color = alertColor(alert)
        let expanded = expandedAlertId == alert.id
        return AetherBezelCard(cornerRadius: 20, padding: 14, accentGlow: color) {
            VStack(alignment: .leading, spacing: 8) {
                Button {
                    HapticsEngine.selection()
                    withAnimation(.spring(response: 0.3, dampingFraction: 0.85)) {
                        expandedAlertId = expanded ? nil : alert.id
                    }
                } label: {
                    HStack(spacing: 8) {
                        Image(systemName: "exclamationmark.triangle.fill")
                            .foregroundStyle(color)
                        VStack(alignment: .leading, spacing: 2) {
                            Text(alert.headline)
                                .font(.system(size: 13, weight: .bold))
                                .foregroundStyle(.white)
                                .multilineTextAlignment(.leading)
                            if let sender = alert.senderName {
                                Text(sender)
                                    .font(.system(size: 10.5))
                                    .foregroundStyle(Color.white.opacity(0.6))
                            }
                        }
                        Spacer()
                        Image(systemName: "chevron.down")
                            .font(.system(size: 11, weight: .semibold))
                            .foregroundStyle(Color.white.opacity(0.5))
                            .rotationEffect(.degrees(expanded ? 180 : 0))
                    }
                }

                if expanded {
                    Text(alert.description)
                        .font(.system(size: 12))
                        .foregroundStyle(Color.white.opacity(0.8))
                        .lineSpacing(3)
                    if let inst = alert.instruction, !inst.isEmpty {
                        Text("防御指南：\(inst)")
                            .font(.system(size: 11.5))
                            .foregroundStyle(color.opacity(0.95))
                    }
                }
            }
        }
    }

    private func alertColor(_ alert: QWeatherAlertItem) -> Color {
        switch (alert.color?.code ?? alert.severity ?? "blue").lowercased() {
        case "red": return Color(hex: "#EF4444")
        case "orange": return Color(hex: "#F97316")
        case "yellow": return Color(hex: "#FACC15")
        default: return Color(hex: "#38BDF8")
        }
    }

    private func minutely5mCard(_ minutely: QWeatherMinutelyData) -> some View {
        AetherBezelCard(cornerRadius: 22, padding: 14) {
            VStack(alignment: .leading, spacing: 10) {
                HStack {
                    VStack(alignment: .leading, spacing: 2) {
                        Text("未来 2 小时 5 分钟级降水")
                            .font(.system(size: 13, weight: .semibold))
                            .foregroundStyle(.white)
                        Text(minutely.summary)
                            .font(.system(size: 11))
                            .foregroundStyle(Color.white.opacity(0.65))
                    }
                    Spacer()
                    AetherBadgePill("5-MIN LIVE", color: AetherTheme.qweatherAccent)
                }

                Chart(Array(minutely.minutely.enumerated()), id: \.offset) { idx, pt in
                    BarMark(
                        x: .value("分钟", idx * 5),
                        y: .value("mm", max(0.02, pt.precip))
                    )
                    .foregroundStyle(pt.precip > 0 ? AetherTheme.qweatherAccent : Color.white.opacity(0.12))
                    .cornerRadius(3)
                }
                .chartXAxis {
                    AxisMarks(values: [0, 30, 60, 90, 115]) { val in
                        AxisValueLabel {
                            if let m = val.as(Int.self) {
                                Text("+\(m)m").font(.system(size: 9.5, design: .monospaced)).foregroundStyle(Color.white.opacity(0.55))
                            }
                        }
                    }
                }
                .frame(height: 95)
            }
        }
    }

    private func errorCard(_ msg: String) -> some View {
        AetherBezelCard(cornerRadius: 24, padding: 18, accentGlow: AetherTheme.roseAccent) {
            VStack(alignment: .leading, spacing: 12) {
                Label("和风气象接口请求异常", systemImage: "exclamationmark.triangle.fill")
                    .font(.system(size: 15, weight: .semibold))
                    .foregroundStyle(AetherTheme.roseAccent)
                Text(msg).font(.system(size: 12.5)).foregroundStyle(Color.white.opacity(0.75))
                HStack(spacing: 10) {
                    Button { store.refreshActiveEngine() } label: {
                        Label("重试", systemImage: "arrow.clockwise")
                            .font(.system(size: 12, weight: .semibold))
                            .foregroundStyle(.white)
                            .padding(.horizontal, 14).padding(.vertical, 8)
                            .background(AetherTheme.qweatherAccent.opacity(0.32), in: Capsule())
                    }
                    Button { store.isSettingsPresented = true } label: {
                        Label("检查凭据", systemImage: "key.fill")
                            .font(.system(size: 12, weight: .medium))
                            .foregroundStyle(Color.white.opacity(0.85))
                            .padding(.horizontal, 12).padding(.vertical, 8)
                            .background(Color.white.opacity(0.08), in: Capsule())
                    }
                }
            }
        }
    }

    private var loadingSkeleton: some View {
        VStack(spacing: 14) {
            AetherSkeletonBlock(height: 200, cornerRadius: 26)
            AetherSkeletonBlock(height: 130, cornerRadius: 22)
            LazyVGrid(columns: [GridItem(.flexible()), GridItem(.flexible())], spacing: 12) {
                ForEach(0..<6, id: \.self) { _ in AetherSkeletonBlock(height: 105, cornerRadius: 20) }
            }
        }
    }
}
