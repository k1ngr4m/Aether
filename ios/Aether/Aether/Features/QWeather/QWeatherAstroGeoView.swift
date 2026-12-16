import SwiftUI
import Charts

public struct QWeatherAstroGeoView: View {
    @Bindable public var store: ObservatoryStore

    @State private var selectedTmYmd: String = QWeatherService.timeMachineDateOptions(count: 10).first?.ymd ?? ""
    @State private var timeMachineData: QWeatherTimeMachineData? = nil
    @State private var loadingTm = false
    @State private var topRange: String = "cn"
    @State private var topCities: [QWeatherGeoLocation] = []

    public init(store: ObservatoryStore) {
        self.store = store
    }

    public var body: some View {
        ScrollView(.vertical, showsIndicators: false) {
            VStack(spacing: 16) {
                if let data = store.qweatherData {
                    astronomyCard(data.astronomy)
                    timeMachineCard(locationId: data.geoLocation?.id ?? store.location.qweatherId)
                    scenicPoiAndTopCitiesCard(pois: data.nearbyPois)
                } else {
                    AetherSkeletonBlock(height: 220, cornerRadius: 24)
                    AetherSkeletonBlock(height: 240, cornerRadius: 24)
                    AetherSkeletonBlock(height: 220, cornerRadius: 24)
                }
            }
            .padding(.horizontal, 16)
            .padding(.top, 8)
            .padding(.bottom, 120)
        }
        .onAppear {
            loadTopCities(range: topRange)
        }
    }

    // MARK: - 1. Astronomy & Solar Elevation Angle

    private func astronomyCard(_ astro: QWeatherAstronomyData?) -> some View {
        AetherBezelCard(cornerRadius: 24, padding: 15, accentGlow: Color(hex: "#F59E0B")) {
            VStack(alignment: .leading, spacing: 12) {
                AetherSectionHeader(
                    title: "天文历算与实时太阳高度角",
                    subtitle: "日出日落 · 月出月落 · 24h 月相光照 · 太阳仰角/方位角",
                    icon: "moon.stars.fill",
                    accent: Color(hex: "#F59E0B")
                )

                if let a = astro {
                    LazyVGrid(columns: [GridItem(.flexible()), GridItem(.flexible())], spacing: 8) {
                        astroBox(title: "日出 / 日落", value: "\(fmtHHMM(a.sunrise)) / \(fmtHHMM(a.sunset))", accent: Color(hex: "#FCD34D"))
                        astroBox(title: "月出 / 月落", value: "\(fmtHHMM(a.moonrise)) / \(fmtHHMM(a.moonset))", accent: Color(hex: "#93C5FD"))
                        if let sa = a.solarAngle {
                            astroBox(title: "太阳高度角", value: String(format: "%.2f°", sa.solarElevationAngle), accent: Color(hex: "#FB923C"))
                            astroBox(title: "太阳方位角", value: String(format: "%.1f° · 时角 %.1f°", sa.solarAzimuthAngle, sa.hourAngle), accent: AetherTheme.qweatherAccent)
                        }
                    }

                    if let firstMoon = a.moonPhase.first {
                        HStack {
                            Image(systemName: "moon.circle.fill")
                                .font(.system(size: 20))
                                .foregroundStyle(Color(hex: "#FDE047"))
                            VStack(alignment: .leading, spacing: 2) {
                                Text("当前月相：\(firstMoon.name)")
                                    .font(.system(size: 12.5, weight: .semibold))
                                    .foregroundStyle(.white)
                                Text("月面光照度 \(firstMoon.illumination)% · 观测日期 \(a.date)")
                                    .font(.system(size: 10.5, design: .monospaced))
                                    .foregroundStyle(Color.white.opacity(0.6))
                            }
                            Spacer()
                        }
                        .padding(10)
                        .background(Color.white.opacity(0.05), in: RoundedRectangle(cornerRadius: 12, style: .continuous))
                    }
                } else {
                    AetherSkeletonBlock(height: 120, cornerRadius: 14)
                }
            }
        }
    }

    // MARK: - 2. 10-Day Time Machine

    private func timeMachineCard(locationId: String?) -> some View {
        let options = QWeatherService.timeMachineDateOptions(count: 10)
        return AetherBezelCard(cornerRadius: 24, padding: 15, accentGlow: Color(hex: "#818CF8")) {
            VStack(alignment: .leading, spacing: 12) {
                AetherSectionHeader(
                    title: "和风 10 日历史时光机",
                    subtitle: "按 LocationID 回溯过去 1–10 天实测气温与逐时曲线",
                    icon: "clock.arrow.circlepath",
                    accent: Color(hex: "#818CF8")
                )

                ScrollView(.horizontal, showsIndicators: false) {
                    HStack(spacing: 7) {
                        ForEach(options, id: \.ymd) { opt in
                            let sel = selectedTmYmd == opt.ymd
                            Button {
                                HapticsEngine.selection()
                                selectedTmYmd = opt.ymd
                                if let lid = locationId {
                                    fetchTimeMachine(locationId: lid, ymd: opt.ymd)
                                }
                            } label: {
                                Text(opt.label)
                                    .font(.system(size: 11, weight: sel ? .semibold : .medium, design: .monospaced))
                                    .foregroundStyle(sel ? .white : Color.white.opacity(0.65))
                                    .padding(.horizontal, 10)
                                    .padding(.vertical, 6)
                                    .background(sel ? Color(hex: "#818CF8").opacity(0.32) : Color.white.opacity(0.06), in: Capsule())
                            }
                        }
                    }
                }

                if loadingTm {
                    AetherSkeletonBlock(height: 150, cornerRadius: 14)
                } else if let tm = timeMachineData, let d = tm.weatherDaily {
                    HStack(spacing: 8) {
                        astroBox(title: "当日最高/最低", value: "\(d.tempMax)° / \(d.tempMin)°", accent: Color(hex: "#38BDF8"))
                        astroBox(title: "降水 / 湿度", value: "\(d.precip)mm · \(d.humidity)%", accent: AetherTheme.qweatherAccent)
                        astroBox(title: "平均气压", value: "\(d.pressure) hPa", accent: .white)
                    }

                    if !tm.weatherHourly.isEmpty {
                        Chart(Array(tm.weatherHourly.enumerated()), id: \.offset) { idx, h in
                            if let val = Double(h.temp) {
                                LineMark(x: .value("小时", idx), y: .value("°C", WeatherMeta.convertTemp(val, unit: store.units.temp) ?? val))
                                    .foregroundStyle(Color(hex: "#818CF8"))
                                    .lineStyle(StrokeStyle(lineWidth: 2.2))
                                    .interpolationMethod(.catmullRom)
                            }
                        }
                        .frame(height: 135)
                    }
                } else if let lid = locationId {
                    Button {
                        HapticsEngine.impact(.light)
                        fetchTimeMachine(locationId: lid, ymd: selectedTmYmd)
                    } label: {
                        Label("查询 \(selectedTmYmd) 历史气象档案", systemImage: "magnifyingglass")
                            .font(.system(size: 12, weight: .semibold))
                            .foregroundStyle(.white)
                            .padding(.horizontal, 14)
                            .padding(.vertical, 9)
                            .background(Color(hex: "#818CF8").opacity(0.32), in: Capsule())
                    }
                } else {
                    Text("等待 GeoAPI 返回当前站点 LocationID...")
                        .font(.system(size: 11.5))
                        .foregroundStyle(Color.white.opacity(0.55))
                }
            }
        }
    }

    // MARK: - 3. Scenic POI Radar (30km) & Top Cities

    private func scenicPoiAndTopCitiesCard(pois: [QWeatherPoiItem]) -> some View {
        AetherBezelCard(cornerRadius: 24, padding: 15) {
            VStack(alignment: .leading, spacing: 14) {
                AetherSectionHeader(
                    title: "周边 30km 景区雷达与热门城市",
                    subtitle: "和风 GeoAPI · 点击任意景区或热门站点瞬间观测",
                    icon: "mountain.2.fill",
                    accent: AetherTheme.qweatherAccent
                )

                if !pois.isEmpty {
                    Text("附近景区 POI（\(pois.count) 处）")
                        .font(.system(size: 11.5, weight: .semibold))
                        .foregroundStyle(Color.white.opacity(0.75))
                    LazyVGrid(columns: [GridItem(.flexible(), spacing: 8), GridItem(.flexible(), spacing: 8)], spacing: 8) {
                        ForEach(pois.prefix(8)) { poi in
                            Button {
                                store.selectLocation(QWeatherService.mapPoiToLocation(poi))
                            } label: {
                                VStack(alignment: .leading, spacing: 2) {
                                    Text(poi.name)
                                        .font(.system(size: 12, weight: .semibold))
                                        .foregroundStyle(.white)
                                        .lineLimit(1)
                                    Text([poi.adm1, poi.adm2].compactMap { $0 }.joined(separator: " · "))
                                        .font(.system(size: 10))
                                        .foregroundStyle(Color.white.opacity(0.55))
                                        .lineLimit(1)
                                }
                                .frame(maxWidth: .infinity, alignment: .leading)
                                .padding(10)
                                .background(Color.white.opacity(0.05), in: RoundedRectangle(cornerRadius: 12, style: .continuous))
                            }
                        }
                    }
                }

                // Top Cities (CN / World)
                HStack {
                    Text("和风热门观测城市")
                        .font(.system(size: 11.5, weight: .semibold))
                        .foregroundStyle(Color.white.opacity(0.75))
                    Spacer()
                    HStack(spacing: 4) {
                        ForEach([("cn", "中国"), ("world", "全球")], id: \.0) { code, lbl in
                            Button {
                                HapticsEngine.selection()
                                topRange = code
                                loadTopCities(range: code)
                            } label: {
                                Text(lbl)
                                    .font(.system(size: 10.5, weight: .semibold))
                                    .foregroundStyle(topRange == code ? .white : Color.white.opacity(0.55))
                                    .padding(.horizontal, 8)
                                    .padding(.vertical, 4)
                                    .background(topRange == code ? AetherTheme.qweatherAccent.opacity(0.3) : Color.white.opacity(0.06), in: Capsule())
                            }
                        }
                    }
                }

                if !topCities.isEmpty {
                    LazyVGrid(columns: [GridItem(.flexible()), GridItem(.flexible()), GridItem(.flexible())], spacing: 8) {
                        ForEach(topCities.prefix(12)) { city in
                            Button {
                                store.selectLocation(QWeatherService.mapGeoToLocation(city))
                            } label: {
                                Text(city.name)
                                    .font(.system(size: 12, weight: .medium))
                                    .foregroundStyle(.white)
                                    .lineLimit(1)
                                    .frame(maxWidth: .infinity)
                                    .padding(.vertical, 8)
                                    .background(Color.white.opacity(0.06), in: RoundedRectangle(cornerRadius: 10, style: .continuous))
                            }
                        }
                    }
                }
            }
        }
    }

    private func astroBox(title: String, value: String, accent: Color) -> some View {
        VStack(alignment: .leading, spacing: 3) {
            Text(title).font(.system(size: 10)).foregroundStyle(Color.white.opacity(0.55))
            Text(value).font(.system(size: 12.5, weight: .semibold, design: .monospaced)).foregroundStyle(accent).lineLimit(1).minimumScaleFactor(0.8)
        }
        .frame(maxWidth: .infinity, alignment: .leading)
        .padding(10)
        .background(Color.white.opacity(0.05), in: RoundedRectangle(cornerRadius: 11, style: .continuous))
    }

    private func fmtHHMM(_ raw: String?) -> String {
        guard let r = raw, !r.isEmpty else { return "--:--" }
        if r.count >= 16, r.contains("T") { return String(r.dropFirst(11).prefix(5)) }
        return r
    }

    private func fetchTimeMachine(locationId: String, ymd: String) {
        guard store.isQWeatherConfigured else { return }
        loadingTm = true
        let cfg = store.qweatherConfig
        Task {
            let res = try? await QWeatherService.shared.fetchTimeMachine(config: cfg, locationId: locationId, dateYmd: ymd)
            await MainActor.run {
                timeMachineData = res
                loadingTm = false
            }
        }
    }

    private func loadTopCities(range: String) {
        guard store.isQWeatherConfigured else { return }
        let cfg = store.qweatherConfig
        Task {
            let list = (try? await QWeatherService.shared.topCities(config: cfg, range: range, number: 12)) ?? []
            await MainActor.run { topCities = list }
        }
    }
}
