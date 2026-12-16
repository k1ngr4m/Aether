import SwiftUI
import Charts

public struct QWeatherIndicesAirView: View {
    @Bindable public var store: ObservatoryStore

    @State private var indicesDays: String = "1d"
    @State private var customIndices: QWeatherIndicesData? = nil
    @State private var loadingIndices = false
    @State private var selectedAqiCode: String? = nil

    public init(store: ObservatoryStore) {
        self.store = store
    }

    public var body: some View {
        ScrollView(.vertical, showsIndicators: false) {
            VStack(spacing: 16) {
                if let data = store.qweatherData {
                    // 1. Official Alerts Status Card
                    alertsOverviewCard(data.alerts)

                    // 2. Multi-Standard Air Quality v1
                    airQualityCard(data.airQuality)

                    // 3. 16 Lifestyle Indices (1d / 3d toggle)
                    indicesCard(customIndices ?? data.indices)
                } else {
                    AetherSkeletonBlock(height: 120, cornerRadius: 22)
                    AetherSkeletonBlock(height: 280, cornerRadius: 24)
                    AetherSkeletonBlock(height: 300, cornerRadius: 24)
                }
            }
            .padding(.horizontal, 16)
            .padding(.top, 8)
            .padding(.bottom, 120)
        }
    }

    private func alertsOverviewCard(_ alertsData: QWeatherAlertsData?) -> some View {
        let alerts = alertsData?.alerts ?? []
        return AetherBezelCard(cornerRadius: 22, padding: 15, accentGlow: alerts.isEmpty ? AetherTheme.qweatherAccent : Color(hex: "#F97316")) {
            VStack(alignment: .leading, spacing: 10) {
                AetherSectionHeader(
                    title: "官方气象灾害预警中心",
                    subtitle: alerts.isEmpty ? "当前位置无生效中的官方灾害预警" : "当前共有 \(alerts.count) 条生效预警",
                    icon: alerts.isEmpty ? "checkmark.shield.fill" : "exclamationmark.triangle.fill",
                    accent: alerts.isEmpty ? AetherTheme.qweatherAccent : Color(hex: "#F97316")
                )

                if alerts.isEmpty {
                    Text("实时对接各国气象局官方预警（Weather Alert v1），当前大气态势平稳。")
                        .font(.system(size: 12))
                        .foregroundStyle(Color.white.opacity(0.65))
                } else {
                    ForEach(alerts) { a in
                        VStack(alignment: .leading, spacing: 5) {
                            Text(a.headline)
                                .font(.system(size: 13, weight: .bold))
                                .foregroundStyle(.white)
                            Text(a.description)
                                .font(.system(size: 11.5))
                                .foregroundStyle(Color.white.opacity(0.75))
                                .lineSpacing(3)
                            if let inst = a.instruction, !inst.isEmpty {
                                Text("防灾建议：\(inst)")
                                    .font(.system(size: 11))
                                    .foregroundStyle(Color(hex: "#FDBA74"))
                            }
                        }
                        .padding(10)
                        .background(Color.white.opacity(0.05), in: RoundedRectangle(cornerRadius: 12, style: .continuous))
                    }
                }
            }
        }
    }

    private func airQualityCard(_ aq: QWeatherAirQualityBundle?) -> some View {
        let indexes = aq?.current?.indexes ?? []
        let activeIdx = indexes.first(where: { $0.code == selectedAqiCode }) ?? indexes.first

        return AetherBezelCard(cornerRadius: 24, padding: 15, accentGlow: AetherTheme.qweatherAccent) {
            VStack(alignment: .leading, spacing: 12) {
                AetherSectionHeader(
                    title: "多国标准空气质量（Air Quality v1）",
                    subtitle: "支持国标 CN-MEE / QAQI / US-EPA / EU-EEA 切换",
                    icon: "aqi.medium",
                    accent: AetherTheme.qweatherAccent
                )

                if let cur = aq?.current, let active = activeIdx {
                    // Standard Switcher
                    ScrollView(.horizontal, showsIndicators: false) {
                        HStack(spacing: 7) {
                            ForEach(indexes) { idx in
                                let sel = idx.code == active.code
                                Button {
                                    HapticsEngine.selection()
                                    selectedAqiCode = idx.code
                                } label: {
                                    Text("\(idx.name) · \(idx.aqiDisplay)")
                                        .font(.system(size: 11, weight: sel ? .semibold : .medium, design: .monospaced))
                                        .foregroundStyle(sel ? .white : Color.white.opacity(0.65))
                                        .padding(.horizontal, 10)
                                        .padding(.vertical, 6)
                                        .background(sel ? AetherTheme.qweatherAccent.opacity(0.28) : Color.white.opacity(0.06), in: Capsule())
                                }
                            }
                        }
                    }

                    // Active AQI Headline
                    HStack(alignment: .center, spacing: 14) {
                        VStack(alignment: .leading, spacing: 2) {
                            Text(active.aqiDisplay)
                                .font(.system(size: 38, weight: .bold, design: .monospaced))
                                .foregroundStyle(.white)
                            AetherBadgePill(active.category, color: AetherTheme.qweatherAccent)
                        }
                        VStack(alignment: .leading, spacing: 4) {
                            if let pri = active.primaryPollutant?.name {
                                Text("首要污染物：\(pri)")
                                    .font(.system(size: 11.5, weight: .semibold))
                                    .foregroundStyle(Color(hex: "#FACC15"))
                            }
                            if let eff = active.health?.effect {
                                Text(eff)
                                    .font(.system(size: 11))
                                    .foregroundStyle(Color.white.opacity(0.75))
                            }
                            if let adv = active.health?.advice?.generalPopulation {
                                Text(adv)
                                    .font(.system(size: 10.5))
                                    .foregroundStyle(Color.white.opacity(0.58))
                            }
                        }
                    }

                    // Pollutants Grid
                    if !cur.pollutants.isEmpty {
                        LazyVGrid(columns: [GridItem(.flexible()), GridItem(.flexible()), GridItem(.flexible())], spacing: 8) {
                            ForEach(cur.pollutants) { p in
                                VStack(alignment: .leading, spacing: 2) {
                                    Text(p.name)
                                        .font(.system(size: 10, weight: .medium))
                                        .foregroundStyle(Color.white.opacity(0.55))
                                    Text(String(format: "%.1f", p.concentration.value))
                                        .font(.system(size: 14, weight: .semibold, design: .monospaced))
                                        .foregroundStyle(.white)
                                    Text(p.concentration.unit)
                                        .font(.system(size: 9, design: .monospaced))
                                        .foregroundStyle(Color.white.opacity(0.42))
                                }
                                .frame(maxWidth: .infinity, alignment: .leading)
                                .padding(9)
                                .background(Color.white.opacity(0.05), in: RoundedRectangle(cornerRadius: 11, style: .continuous))
                            }
                        }
                    }

                    // Hourly AQI Forecast Chart
                    if let hrs = aq?.hourly, !hrs.isEmpty {
                        let pts: [(Int, Double)] = hrs.prefix(24).enumerated().compactMap { i, pt in
                            let matched = pt.indexes?.first(where: { $0.code == active.code }) ?? pt.indexes?.first
                            guard let val = matched?.aqi else { return nil }
                            return (i, val)
                        }
                        if !pts.isEmpty {
                            Text("未来 24 小时 AQI 演变")
                                .font(.system(size: 11, weight: .semibold))
                                .foregroundStyle(Color.white.opacity(0.7))
                            Chart(pts, id: \.0) { i, v in
                                AreaMark(x: .value("小时", i), y: .value("AQI", v))
                                    .foregroundStyle(LinearGradient(colors: [AetherTheme.qweatherAccent.opacity(0.32), .clear], startPoint: .top, endPoint: .bottom))
                                LineMark(x: .value("小时", i), y: .value("AQI", v))
                                    .foregroundStyle(AetherTheme.qweatherAccent)
                                    .lineStyle(StrokeStyle(lineWidth: 2))
                            }
                            .frame(height: 120)
                        }
                    }

                    // Nearby Ground Monitoring Stations
                    if !cur.stations.isEmpty {
                        Text("附近实体环保监测站：\(cur.stations.map(\.name).joined(separator: " · "))")
                            .font(.system(size: 10.5))
                            .foregroundStyle(Color.white.opacity(0.55))
                    }
                } else {
                    Text("当前坐标暂无和风 Air Quality v1 监测数据")
                        .font(.system(size: 12))
                        .foregroundStyle(Color.white.opacity(0.6))
                }
            }
        }
    }

    private func indicesCard(_ data: QWeatherIndicesData?) -> some View {
        let items = data?.daily ?? []
        return AetherBezelCard(cornerRadius: 24, padding: 15) {
            VStack(alignment: .leading, spacing: 12) {
                HStack {
                    AetherSectionHeader(
                        title: "16 项生活气象指数",
                        subtitle: "穿衣 · 运动 · 洗车 · 紫外线 · 过敏 · 交通等",
                        icon: "sparkles.rectangle.stack.fill",
                        accent: AetherTheme.qweatherAccent
                    )
                    HStack(spacing: 4) {
                        ForEach(["1d", "3d"], id: \.self) { d in
                            Button {
                                HapticsEngine.selection()
                                indicesDays = d
                                fetchIndices(days: d)
                            } label: {
                                Text(d == "1d" ? "今日" : "3日")
                                    .font(.system(size: 10.5, weight: .semibold))
                                    .foregroundStyle(indicesDays == d ? .white : Color.white.opacity(0.58))
                                    .padding(.horizontal, 8)
                                    .padding(.vertical, 5)
                                    .background(indicesDays == d ? AetherTheme.qweatherAccent.opacity(0.32) : Color.white.opacity(0.06), in: Capsule())
                            }
                        }
                    }
                }

                if loadingIndices {
                    AetherSkeletonBlock(height: 180, cornerRadius: 16)
                } else if items.isEmpty {
                    Text("暂无生活指数数据")
                        .font(.system(size: 12))
                        .foregroundStyle(Color.white.opacity(0.6))
                } else {
                    LazyVGrid(columns: [GridItem(.flexible(), spacing: 10), GridItem(.flexible(), spacing: 10)], spacing: 10) {
                        ForEach(items.prefix(16)) { item in
                            VStack(alignment: .leading, spacing: 5) {
                                HStack {
                                    Text(item.name)
                                        .font(.system(size: 11.5, weight: .semibold))
                                        .foregroundStyle(.white)
                                        .lineLimit(1)
                                    Spacer()
                                    AetherBadgePill(item.category, color: AetherTheme.qweatherAccent)
                                }
                                Text(item.text)
                                    .font(.system(size: 10.5))
                                    .foregroundStyle(Color.white.opacity(0.65))
                                    .lineLimit(3)
                            }
                            .frame(maxWidth: .infinity, alignment: .leading)
                            .padding(10)
                            .background(Color.white.opacity(0.05), in: RoundedRectangle(cornerRadius: 13, style: .continuous))
                        }
                    }
                }
            }
        }
    }

    private func fetchIndices(days: String) {
        guard store.isQWeatherConfigured else { return }
        loadingIndices = true
        let cfg = store.qweatherConfig
        let lat = store.location.latitude
        let lon = store.location.longitude
        Task {
            let res = try? await QWeatherService.shared.fetchIndices(config: cfg, lat: lat, lon: lon, days: days)
            await MainActor.run {
                customIndices = res
                loadingIndices = false
            }
        }
    }
}
