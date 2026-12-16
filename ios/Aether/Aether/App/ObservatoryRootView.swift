import SwiftUI

public struct ObservatoryRootView: View {
    @Bindable public var store: ObservatoryStore
    @Namespace private var tabNamespace

    public init(store: ObservatoryStore) {
        self.store = store
    }

    private var accent: Color {
        AetherTheme.engineAccent(isQWeather: store.isQWeatherMode)
    }

    public var body: some View {
        ZStack(alignment: .bottom) {
            // 1. Real-Time GPU Metal 3D Atmospheric Sky Background
            WeatherSkyView(
                sceneType: store.activeScene,
                cloudCover: store.skyCloudCover,
                windSpeedKmh: store.skyWindSpeedKmh
            )

            // 2. Main Vertical Shell: Top Floating Bar + Active Engine Content
            VStack(spacing: 0) {
                topFloatingObservatoryBar
                    .padding(.horizontal, 14)
                    .padding(.top, 6)
                    .padding(.bottom, 6)

                // Silky Liquid Progress Beam when Open-Meteo is streaming 7 endpoints
                if !store.isQWeatherMode && store.streamProgress.phase != .idle {
                    let frac = Double(store.streamProgress.completed) / Double(max(1, store.streamProgress.total))
                    GeometryReader { geo in
                        ZStack(alignment: .leading) {
                            Capsule().fill(Color.white.opacity(0.08))
                            Capsule()
                                .fill(LinearGradient(colors: [AetherTheme.openMeteoAccent, Color(hex: "#818CF8")], startPoint: .leading, endPoint: .trailing))
                                .frame(width: max(24, geo.size.width * frac))
                                .animation(.easeOut(duration: 0.35), value: frac)
                        }
                    }
                    .frame(height: 2.5)
                    .padding(.horizontal, 24)
                    .padding(.bottom, 4)
                }

                // Active Engine Tab Content (Strictly Isolated)
                Group {
                    if store.isQWeatherMode {
                        switch store.qweatherTab {
                        case .hero:
                            QWeatherHeroView(store: store)
                        case .forecast:
                            QWeatherForecastView(store: store)
                        case .indicesAir:
                            QWeatherIndicesAirView(store: store)
                        case .astroGeo:
                            QWeatherAstroGeoView(store: store)
                        }
                    } else {
                        switch store.openMeteoTab {
                        case .hero:
                            OpenMeteoHeroView(store: store)
                        case .map:
                            WeatherMapDeckView(store: store)
                        case .forecast:
                            OpenMeteoForecastView(store: store)
                        case .deep:
                            OpenMeteoDeepDeckView(store: store)
                        }
                    }
                }
                .frame(maxWidth: .infinity, maxHeight: .infinity)
            }

            // 3. Transient Toast Pill
            if let toast = store.toastMessage {
                Text(toast)
                    .font(.system(size: 12, weight: .medium))
                    .foregroundStyle(Color(hex: "#E0F2FE"))
                    .padding(.horizontal, 16)
                    .padding(.vertical, 9)
                    .background(Color(hex: "#060C1A", alpha: 0.92), in: Capsule())
                    .overlay(Capsule().strokeBorder(accent.opacity(0.55), lineWidth: 0.9))
                    .shadow(color: .black.opacity(0.6), radius: 16, y: 8)
                    .padding(.bottom, 92)
                    .transition(.move(edge: .bottom).combined(with: .opacity))
                    .zIndex(50)
            }

            // 4. Floating Liquid Glass Adaptive Bottom Tab Capsule
            floatingBottomTabCapsule
                .padding(.horizontal, 18)
                .padding(.bottom, 10)
                .zIndex(40)
        }
        .animation(.spring(response: 0.3, dampingFraction: 0.86), value: store.toastMessage)
        .sheet(isPresented: $store.isCityManagerPresented) {
            CityManagerSheet(store: store)
        }
        .sheet(isPresented: $store.isSettingsPresented) {
            ApiSettingsSheet(store: store)
        }
        .sheet(isPresented: $store.isRawTelemetryPresented) {
            RawTelemetrySheet(store: store)
        }
        .onAppear {
            store.bootstrapIfNeeded()
        }
    }

    // MARK: - Top Floating Control Island

    private var topFloatingObservatoryBar: some View {
        HStack(spacing: 8) {
            // City Quick Switcher Pill
            Button {
                HapticsEngine.impact(.light)
                store.isCityManagerPresented = true
            } label: {
                HStack(spacing: 6) {
                    Image(systemName: "magnifyingglass")
                        .font(.system(size: 11.5, weight: .semibold))
                        .foregroundStyle(accent)
                    Text(store.location.name)
                        .font(.system(size: 13, weight: .semibold))
                        .foregroundStyle(.white)
                        .lineLimit(1)
                    Image(systemName: "chevron.down")
                        .font(.system(size: 9, weight: .bold))
                        .foregroundStyle(Color.white.opacity(0.45))
                }
                .padding(.horizontal, 12)
                .padding(.vertical, 8)
                .background(Color(hex: "#0A1224", alpha: 0.82), in: Capsule())
                .overlay(Capsule().strokeBorder(Color.white.opacity(0.16), lineWidth: 0.75))
            }

            Spacer(minLength: 4)

            // Instant Dual-Engine Switcher Pill (QWeather <-> Open-Meteo)
            Menu {
                Section("和风气象（需专属 Host & Key）") {
                    Button {
                        store.changeModel(.qweather)
                    } label: {
                        Label(
                            store.isQWeatherConfigured ? "和风气象 QWeather（全站模式）" : "和风气象 QWeather（去配置）",
                            systemImage: store.isQWeatherMode ? "checkmark.circle.fill" : "leaf.fill"
                        )
                    }
                }
                Section("Open-Meteo 零 Key 多模式") {
                    ForEach(WeatherMeta.openMeteoModels) { m in
                        Button {
                            store.changeModel(m.id)
                        } label: {
                            Label(
                                "\(m.shortName) · \(m.resolution)",
                                systemImage: store.forecastModel == m.id ? "checkmark" : "globe"
                            )
                        }
                    }
                }
            } label: {
                HStack(spacing: 5) {
                    Circle()
                        .fill(accent)
                        .frame(width: 6.5, height: 6.5)
                    Text(store.isQWeatherMode ? "和风" : store.activeModelOption.shortName)
                        .font(.system(size: 11.5, weight: .semibold))
                        .foregroundStyle(.white)
                        .lineLimit(1)
                    Image(systemName: "arrow.triangle.2.circlepath")
                        .font(.system(size: 9.5, weight: .bold))
                        .foregroundStyle(accent)
                }
                .padding(.horizontal, 11)
                .padding(.vertical, 8)
                .background(Color(hex: "#0B1528", alpha: 0.85), in: Capsule())
                .overlay(Capsule().strokeBorder(accent.opacity(0.5), lineWidth: 0.85))
            }

            // GPS Button
            Button {
                store.locateCurrentDevice()
            } label: {
                Image(systemName: "location.fill")
                    .font(.system(size: 12.5, weight: .semibold))
                    .foregroundStyle(Color.white.opacity(0.88))
                    .frame(width: 34, height: 34)
                    .background(Color(hex: "#0A1224", alpha: 0.82), in: Circle())
                    .overlay(Circle().strokeBorder(Color.white.opacity(0.16), lineWidth: 0.75))
            }

            // API Keys & Units Settings Button
            Button {
                HapticsEngine.impact(.light)
                store.isSettingsPresented = true
            } label: {
                Image(systemName: "slider.horizontal.3")
                    .font(.system(size: 13, weight: .semibold))
                    .foregroundStyle(store.apiKeys.hasAnyKey ? accent : Color.white.opacity(0.88))
                    .frame(width: 34, height: 34)
                    .background(Color(hex: "#0A1224", alpha: 0.82), in: Circle())
                    .overlay(Circle().strokeBorder((store.apiKeys.hasAnyKey ? accent : Color.white).opacity(0.28), lineWidth: 0.8))
            }
        }
    }

    // MARK: - Adaptive Floating Liquid Glass Bottom Capsule Tab Bar

    private var floatingBottomTabCapsule: some View {
        HStack(spacing: 4) {
            if store.isQWeatherMode {
                ForEach(QWeatherTab.allCases) { tab in
                    tabButton(
                        title: tab.rawValue,
                        icon: tab.sfSymbol,
                        isSelected: store.qweatherTab == tab,
                        accent: AetherTheme.qweatherAccent
                    ) {
                        HapticsEngine.selection()
                        withAnimation(.spring(response: 0.3, dampingFraction: 0.82)) {
                            store.qweatherTab = tab
                        }
                    }
                }
            } else {
                ForEach(OpenMeteoTab.allCases) { tab in
                    tabButton(
                        title: tab.rawValue,
                        icon: tab.sfSymbol,
                        isSelected: store.openMeteoTab == tab,
                        accent: AetherTheme.openMeteoAccent
                    ) {
                        HapticsEngine.selection()
                        withAnimation(.spring(response: 0.3, dampingFraction: 0.82)) {
                            store.openMeteoTab = tab
                        }
                    }
                }
            }
        }
        .padding(5)
        .frame(maxWidth: 460)
        .background(
            ZStack {
                Capsule().fill(.ultraThinMaterial)
                Capsule().fill(Color(hex: "#070C18", alpha: 0.72))
                Capsule().strokeBorder(
                    LinearGradient(
                        colors: [Color.white.opacity(0.22), Color.white.opacity(0.06)],
                        startPoint: .top,
                        endPoint: .bottom
                    ),
                    lineWidth: 0.9
                )
            }
        )
        .shadow(color: .black.opacity(0.6), radius: 22, x: 0, y: 12)
    }

    private func tabButton(
        title: String,
        icon: String,
        isSelected: Bool,
        accent: Color,
        action: @escaping () -> Void
    ) -> some View {
        Button(action: action) {
            VStack(spacing: 3) {
                Image(systemName: icon)
                    .font(.system(size: 14, weight: isSelected ? .semibold : .medium))
                Text(title)
                    .font(.system(size: 10, weight: isSelected ? .semibold : .medium))
                    .lineLimit(1)
            }
            .foregroundStyle(isSelected ? .white : Color.white.opacity(0.55))
            .frame(maxWidth: .infinity)
            .padding(.vertical, 8)
            .background {
                if isSelected {
                    Capsule()
                        .fill(accent.opacity(0.28))
                        .overlay(Capsule().strokeBorder(accent.opacity(0.58), lineWidth: 0.8))
                        .matchedGeometryEffect(id: "ACTIVE_TAB_PILL", in: tabNamespace)
                }
            }
        }
    }
}
