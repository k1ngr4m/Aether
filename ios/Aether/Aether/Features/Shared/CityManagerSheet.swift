import SwiftUI

public struct CityManagerSheet: View {
    @Bindable public var store: ObservatoryStore
    @Environment(\.dismiss) private var dismiss

    @State private var query: String = ""
    @State private var searchResults: [LocationPoint] = []
    @State private var isSearching = false
    @State private var searchTask: Task<Void, Never>?

    public init(store: ObservatoryStore) {
        self.store = store
    }

    private var parsedCoord: (lat: Double, lon: Double)? {
        WeatherMeta.parseCoordinatesInput(query)
    }

    private var accent: Color {
        AetherTheme.engineAccent(isQWeather: store.isQWeatherMode)
    }

    public var body: some View {
        NavigationStack {
            ZStack {
                AetherTheme.abyss.ignoresSafeArea()

                List {
                    // Search Bar + Direct Lat/Lon Section
                    Section {
                        HStack(spacing: 10) {
                            Image(systemName: "magnifyingglass")
                                .foregroundStyle(accent)
                            TextField(
                                store.isQWeatherMode ? "搜索城市、景区 POI 或输入经纬度" : "搜索全球城市或输入经纬度 (如 39.90, 116.41)",
                                text: $query
                            )
                            .textInputAutocapitalization(.never)
                            .autocorrectionDisabled()
                            .foregroundStyle(.white)
                            if !query.isEmpty {
                                Button {
                                    query = ""
                                    searchResults = []
                                } label: {
                                    Image(systemName: "xmark.circle.fill")
                                        .foregroundStyle(Color.white.opacity(0.45))
                                }
                            }
                        }
                        .padding(.vertical, 4)
                        .listRowBackground(Color.white.opacity(0.07))

                        // GPS Quick Action
                        Button {
                            dismiss()
                            store.locateCurrentDevice()
                        } label: {
                            HStack(spacing: 10) {
                                Image(systemName: "location.fill")
                                    .foregroundStyle(accent)
                                Text("使用当前设备 GPS 精确经纬度")
                                    .font(.system(size: 13.5, weight: .semibold))
                                    .foregroundStyle(.white)
                                Spacer()
                                Image(systemName: "chevron.right")
                                    .font(.system(size: 11))
                                    .foregroundStyle(Color.white.opacity(0.4))
                            }
                        }
                        .listRowBackground(accent.opacity(0.14))

                        // Direct Coordinate Parsing Result
                        if let coord = parsedCoord {
                            Button {
                                store.selectCoordinates(lat: coord.lat, lon: coord.lon)
                                dismiss()
                            } label: {
                                HStack(spacing: 10) {
                                    Image(systemName: "scope")
                                        .foregroundStyle(Color(hex: "#FACC15"))
                                    VStack(alignment: .leading, spacing: 2) {
                                        Text("直达精确坐标观测点")
                                            .font(.system(size: 13, weight: .semibold))
                                            .foregroundStyle(.white)
                                        Text(WeatherMeta.formatCoordinatePair(lat: coord.lat, lon: coord.lon))
                                            .font(.system(size: 11, design: .monospaced))
                                            .foregroundStyle(Color(hex: "#FACC15"))
                                    }
                                    Spacer()
                                    AetherBadgePill("直达", color: Color(hex: "#FACC15"))
                                }
                            }
                            .listRowBackground(Color(hex: "#FACC15").opacity(0.12))
                        }
                    }

                    // Live Search Results
                    if !query.trimmingCharacters(in: .whitespacesAndNewlines).isEmpty {
                        Section {
                            if isSearching {
                                HStack {
                                    ProgressView().tint(accent)
                                    Text(store.isQWeatherMode ? "正在检索和风 GeoAPI..." : "正在检索全球地理库...")
                                        .font(.system(size: 12))
                                        .foregroundStyle(Color.white.opacity(0.65))
                                }
                                .listRowBackground(Color.white.opacity(0.05))
                            } else if searchResults.isEmpty && parsedCoord == nil {
                                Text("未找到匹配站点，可尝试输入英文地名或经纬度坐标")
                                    .font(.system(size: 12))
                                    .foregroundStyle(Color.white.opacity(0.55))
                                    .listRowBackground(Color.white.opacity(0.04))
                            } else {
                                ForEach(searchResults) { loc in
                                    stationRow(loc, showPreview: false)
                                }
                            }
                        } header: {
                            Text(store.isQWeatherMode ? "和风 GeoAPI 检索结果" : "全球地理编码结果")
                        }
                    }

                    // Favorite Stations (Reorderable & Swipe-to-Delete)
                    if !store.favorites.isEmpty {
                        Section {
                            ForEach(store.favorites) { loc in
                                stationRow(loc, showPreview: true)
                            }
                            .onDelete { offsets in
                                store.removeFavorite(at: offsets)
                            }
                            .onMove { src, dst in
                                store.moveFavorite(from: src, to: dst)
                            }
                        } header: {
                            HStack {
                                Text("收藏观测站（支持左滑删除与拖拽排序）")
                                Spacer()
                            }
                        }
                    }

                    // Search History
                    if !store.searchHistory.isEmpty {
                        Section {
                            ForEach(store.searchHistory) { loc in
                                stationRow(loc, showPreview: true)
                            }
                        } header: {
                            HStack {
                                Text("最近观测记录")
                                Spacer()
                                Button("清空") {
                                    store.clearHistory()
                                }
                                .font(.system(size: 11))
                                .foregroundStyle(Color.white.opacity(0.6))
                            }
                        }
                    }

                    // Featured Global Observatory Presets
                    Section("全球代表性气象站") {
                        ForEach(WeatherMeta.featuredLocations) { loc in
                            stationRow(loc, showPreview: true)
                        }
                    }
                }
                .scrollContentBackground(.hidden)
                .listStyle(.insetGrouped)
            }
            .navigationTitle("全球观测站管理")
            .navigationBarTitleDisplayMode(.inline)
            .toolbar {
                ToolbarItem(placement: .topBarLeading) {
                    EditButton()
                        .foregroundStyle(accent)
                }
                ToolbarItem(placement: .topBarTrailing) {
                    Button("完成") { dismiss() }
                        .foregroundStyle(.white)
                }
            }
            .onChange(of: query) { _, newVal in
                triggerSearch(newVal)
            }
        }
        .preferredColorScheme(.dark)
    }

    private func stationRow(_ loc: LocationPoint, showPreview: Bool) -> some View {
        let isCurrent = loc.isSameCoords(as: store.location, tolerance: 0.02)
        let prev = showPreview ? store.preview(for: loc) : nil

        return Button {
            store.selectLocation(loc)
            dismiss()
        } label: {
            HStack(spacing: 12) {
                VStack(alignment: .leading, spacing: 3) {
                    HStack(spacing: 6) {
                        Text(loc.name)
                            .font(.system(size: 14, weight: .semibold))
                            .foregroundStyle(.white)
                        if isCurrent {
                            AetherBadgePill("当前", color: accent)
                        }
                    }
                    Text(loc.sublabel)
                        .font(.system(size: 11))
                        .foregroundStyle(Color.white.opacity(0.58))
                        .lineLimit(1)
                    Text(WeatherMeta.formatCoordinatePair(lat: loc.latitude, lon: loc.longitude))
                        .font(.system(size: 10, design: .monospaced))
                        .foregroundStyle(Color.white.opacity(0.42))
                }
                Spacer()
                if let p = prev {
                    HStack(spacing: 6) {
                        AetherWeatherGlyph(symbolName: p.symbolName, size: 18)
                        Text(WeatherMeta.formatTemp(p.tempC, unit: store.units.temp, decimals: 0))
                            .font(.system(size: 18, weight: .light, design: .monospaced))
                            .foregroundStyle(.white)
                    }
                }
            }
            .padding(.vertical, 3)
        }
        .listRowBackground(isCurrent ? accent.opacity(0.14) : Color.white.opacity(0.055))
    }

    private func triggerSearch(_ text: String) {
        searchTask?.cancel()
        let q = text.trimmingCharacters(in: .whitespacesAndNewlines)
        guard !q.isEmpty, parsedCoord == nil else {
            searchResults = []
            isSearching = false
            return
        }
        isSearching = true
        let useQw = store.isQWeatherMode && store.isQWeatherConfigured
        let qwCfg = store.qweatherConfig
        searchTask = Task {
            try? await Task.sleep(nanoseconds: 280_000_000)
            guard !Task.isCancelled else { return }
            let results: [LocationPoint]
            if useQw {
                results = await QWeatherService.shared.searchLocations(config: qwCfg, query: q)
            } else {
                results = await OpenMeteoService.shared.searchLocations(query: q)
            }
            guard !Task.isCancelled else { return }
            await MainActor.run {
                searchResults = results
                isSearching = false
            }
        }
    }
}
