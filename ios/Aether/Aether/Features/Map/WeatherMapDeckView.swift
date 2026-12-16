import SwiftUI
import MapKit

public struct WeatherMapDeckView: View {
    @Bindable public var store: ObservatoryStore

    enum DeckMode: String, CaseIterable {
        case map = "多图层地图"
        case globe = "3D 晨昏地球"
    }

    @State private var mode: DeckMode = .map
    @State private var baseStyle: MapBaseStyleId = .dark
    @State private var activeLayer: WeatherMapLayerId = .wind
    @State private var is3DElevation: Bool = false

    @State private var visibleRegion: MKCoordinateRegion
    @State private var spatialGrid: SpatialGridData?
    @State private var heatmapImage: CGImage?
    @State private var isobars: [IsobarSegment] = []
    @State private var pressureCenters: [PressureCenter] = []
    @State private var isLoadingGrid = false
    @State private var gridFetchTask: Task<Void, Never>?

    // RainViewer Doppler Radar Animation
    @State private var rainViewer: RainViewerData?
    @State private var radarFrameIndex: Int = 0
    @State private var isPlayingRadar: Bool = false
    @State private var radarTimerTask: Task<Void, Never>?

    public init(store: ObservatoryStore) {
        self.store = store
        self._visibleRegion = State(initialValue: MKCoordinateRegion(
            center: CLLocationCoordinate2D(latitude: store.location.latitude, longitude: store.location.longitude),
            span: MKCoordinateSpan(latitudeDelta: 12, longitudeDelta: 14)
        ))
    }

    private var availableLayers: [WeatherMapLayerId] {
        var list: [WeatherMapLayerId] = [.wind, .radar, .pressure, .temperature, .precipitation, .clouds, .humidity, .aqi, .uv]
        if !store.apiKeys.openWeatherMap.trimmingCharacters(in: .whitespacesAndNewlines).isEmpty {
            list.append(contentsOf: [.owmPrecip, .owmClouds, .owmTemp])
        }
        return list
    }

    private var currentTileTemplateURL: String? {
        switch activeLayer {
        case .radar:
            guard let rv = rainViewer, let frame = rv.radarFrames[safe: radarFrameIndex] else { return nil }
            return "\(rv.host)\(frame.path)/256/{z}/{x}/{y}/6/1_1.png"
        case .owmPrecip:
            let k = store.apiKeys.openWeatherMap.trimmingCharacters(in: .whitespacesAndNewlines)
            return k.isEmpty ? nil : "https://tile.openweathermap.org/map/precipitation_new/{z}/{x}/{y}.png?appid=\(k)"
        case .owmClouds:
            let k = store.apiKeys.openWeatherMap.trimmingCharacters(in: .whitespacesAndNewlines)
            return k.isEmpty ? nil : "https://tile.openweathermap.org/map/clouds_new/{z}/{x}/{y}.png?appid=\(k)"
        case .owmTemp:
            let k = store.apiKeys.openWeatherMap.trimmingCharacters(in: .whitespacesAndNewlines)
            return k.isEmpty ? nil : "https://tile.openweathermap.org/map/temp_new/{z}/{x}/{y}.png?appid=\(k)"
        default:
            return nil
        }
    }

    public var body: some View {
        ScrollView(.vertical, showsIndicators: false) {
            VStack(spacing: 16) {
                // Header & Mode Toggle
                HStack(alignment: .center, spacing: 10) {
                    AetherSectionHeader(
                        title: "多维气象图层与空间观测台",
                        subtitle: "点击地图或 3D 球面任意坐标切换全站实况",
                        icon: "globe.asia.australia.fill",
                        accent: AetherTheme.openMeteoAccent
                    )
                }
                .padding(.horizontal, 16)

                // Segmented Mode & Base Style Bar
                HStack(spacing: 8) {
                    ForEach(DeckMode.allCases, id: \.self) { m in
                        Button {
                            HapticsEngine.selection()
                            withAnimation(.spring(response: 0.35, dampingFraction: 0.82)) {
                                mode = m
                            }
                        } label: {
                            HStack(spacing: 5) {
                                Image(systemName: m == .map ? "map.fill" : "globe.americas.fill")
                                    .font(.system(size: 11))
                                Text(m.rawValue)
                                    .font(.system(size: 12, weight: .semibold))
                            }
                            .foregroundStyle(mode == m ? .white : Color.white.opacity(0.65))
                            .padding(.horizontal, 12)
                            .padding(.vertical, 8)
                            .background(
                                mode == m
                                ? AetherTheme.openMeteoAccent.opacity(0.28)
                                : Color.white.opacity(0.06),
                                in: Capsule()
                            )
                            .overlay(
                                Capsule().strokeBorder(
                                    mode == m ? AetherTheme.openMeteoAccent.opacity(0.65) : Color.white.opacity(0.1),
                                    lineWidth: 0.8
                                )
                            )
                        }
                    }

                    Spacer()

                    if mode == .map {
                        Menu {
                            ForEach(MapBaseStyleId.allCases) { st in
                                Button {
                                    HapticsEngine.selection()
                                    baseStyle = st
                                } label: {
                                    Label(st.label, systemImage: baseStyle == st ? "checkmark" : "map")
                                }
                            }
                            Divider()
                            Button {
                                HapticsEngine.selection()
                                is3DElevation.toggle()
                            } label: {
                                Label(is3DElevation ? "切换 2D 平面" : "启用 3D 地形/球体", systemImage: "view.3d")
                            }
                        } label: {
                            HStack(spacing: 4) {
                                Image(systemName: "square.stack.3d.up.fill")
                                    .font(.system(size: 11))
                                Text(baseStyle.label)
                                    .font(.system(size: 11, weight: .medium))
                            }
                            .foregroundStyle(Color.white.opacity(0.85))
                            .padding(.horizontal, 10)
                            .padding(.vertical, 8)
                            .background(Color.white.opacity(0.08), in: Capsule())
                            .overlay(Capsule().strokeBorder(Color.white.opacity(0.14), lineWidth: 0.7))
                        }
                    }
                }
                .padding(.horizontal, 16)

                // Main Interactive Viewport Card
                AetherBezelCard(cornerRadius: 26, padding: 0, accentGlow: AetherTheme.openMeteoAccent) {
                    ZStack(alignment: .topLeading) {
                        if mode == .map {
                            ZStack {
                                AetherMKMapView(
                                    targetCoordinate: CLLocationCoordinate2D(latitude: store.location.latitude, longitude: store.location.longitude),
                                    locationName: store.location.name,
                                    baseStyle: baseStyle,
                                    is3DElevation: is3DElevation,
                                    tileTemplateURL: currentTileTemplateURL,
                                    onRegionDidChange: { region in
                                        visibleRegion = region
                                        scheduleGridFetch(for: region)
                                    },
                                    onTapCoordinate: { coord in
                                        store.selectCoordinates(lat: coord.latitude, lon: coord.longitude)
                                    }
                                )

                                // Native Weather Field Overlay (Heatmap + Isobars + H/L + Wind Streamlines + Temp Pins)
                                if !activeLayer.isOWMLayer && activeLayer != .radar, let grid = spatialGrid {
                                    SpatialWeatherOverlayView(
                                        grid: grid,
                                        region: visibleRegion,
                                        layer: activeLayer,
                                        heatmapImage: heatmapImage,
                                        isobars: isobars,
                                        centers: pressureCenters,
                                        tempUnit: store.units.temp
                                    )
                                    .allowsHitTesting(false)
                                }
                            }
                            .frame(height: 430)
                            .clipShape(RoundedRectangle(cornerRadius: 22, style: .continuous))
                        } else {
                            ZStack(alignment: .bottomLeading) {
                                AtmosphericGlobe3DView(
                                    latitude: store.location.latitude,
                                    longitude: store.location.longitude,
                                    locationName: store.location.name,
                                    pressureProfile: store.bundle?.pressureLevels?.currentProfile,
                                    onPickCoordinate: { lat, lon in
                                        store.selectCoordinates(lat: lat, lon: lon)
                                    }
                                )
                                .frame(height: 430)
                                .background(Color(hex: "#030712"))
                                .clipShape(RoundedRectangle(cornerRadius: 22, style: .continuous))

                                // Sounding Legend Pill on 3D Globe
                                HStack(spacing: 8) {
                                    Circle().fill(Color(hex: "#38BDF8")).frame(width: 6, height: 6)
                                    Text("1000–200 hPa 探空环 · 实时 UTC 晨昏线 · 点击球面取点")
                                        .font(.system(size: 10, weight: .medium))
                                        .foregroundStyle(Color.white.opacity(0.82))
                                }
                                .padding(.horizontal, 10)
                                .padding(.vertical, 6)
                                .background(.ultraThinMaterial, in: Capsule())
                                .padding(12)
                            }
                        }

                        // Floating Coordinate & Status Badge (Top Left)
                        HStack(spacing: 6) {
                            Circle()
                                .fill(isLoadingGrid ? Color(hex: "#FACC15") : AetherTheme.openMeteoAccent)
                                .frame(width: 6, height: 6)
                            Text(store.location.name)
                                .font(.system(size: 11, weight: .semibold))
                                .foregroundStyle(.white)
                            Text(WeatherMeta.formatCoordinatePair(lat: store.location.latitude, lon: store.location.longitude))
                                .font(.system(size: 10, design: .monospaced))
                                .foregroundStyle(Color.white.opacity(0.7))
                        }
                        .padding(.horizontal, 10)
                        .padding(.vertical, 6)
                        .background(Color(hex: "#060B18", alpha: 0.78), in: Capsule())
                        .overlay(Capsule().strokeBorder(Color.white.opacity(0.14), lineWidth: 0.7))
                        .padding(12)
                    }
                }
                .padding(.horizontal, 16)

                // Layer Selector Strip + Legend / Radar Timeline (Map mode only)
                if mode == .map {
                    ScrollView(.horizontal, showsIndicators: false) {
                        HStack(spacing: 8) {
                            ForEach(availableLayers) { layer in
                                Button {
                                    HapticsEngine.selection()
                                    activeLayer = layer
                                    if layer == .radar {
                                        loadRadarIfNeeded()
                                    } else if !layer.isOWMLayer {
                                        rebuildOverlayCaches()
                                        if layer == .aqi && spatialGrid?.points.first?.aqi == nil {
                                            scheduleGridFetch(for: visibleRegion, immediate: true)
                                        }
                                    }
                                } label: {
                                    HStack(spacing: 5) {
                                        Image(systemName: layer.sfSymbol)
                                            .font(.system(size: 11))
                                        Text(layer.shortLabel)
                                            .font(.system(size: 12, weight: .medium))
                                    }
                                    .foregroundStyle(activeLayer == layer ? .white : Color.white.opacity(0.68))
                                    .padding(.horizontal, 12)
                                    .padding(.vertical, 7)
                                    .background(
                                        activeLayer == layer
                                        ? AetherTheme.openMeteoAccent.opacity(0.28)
                                        : Color.white.opacity(0.06),
                                        in: Capsule()
                                    )
                                    .overlay(
                                        Capsule().strokeBorder(
                                            activeLayer == layer ? AetherTheme.openMeteoAccent.opacity(0.65) : Color.white.opacity(0.1),
                                            lineWidth: 0.8
                                        )
                                    )
                                }
                            }
                        }
                        .padding(.horizontal, 16)
                    }

                    // Radar Timeline Playback Controls
                    if activeLayer == .radar, let rv = rainViewer, !rv.radarFrames.isEmpty {
                        AetherBezelCard(cornerRadius: 20, padding: 12) {
                            VStack(spacing: 10) {
                                HStack {
                                    Button {
                                        HapticsEngine.impact(.light)
                                        toggleRadarPlayback()
                                    } label: {
                                        Image(systemName: isPlayingRadar ? "pause.fill" : "play.fill")
                                            .font(.system(size: 13, weight: .bold))
                                            .foregroundStyle(.white)
                                            .frame(width: 32, height: 32)
                                            .background(AetherTheme.openMeteoAccent.opacity(0.32), in: Circle())
                                    }

                                    VStack(alignment: .leading, spacing: 2) {
                                        let frame = rv.radarFrames[min(radarFrameIndex, rv.radarFrames.count - 1)]
                                        Text(frame.isNowcast ? "短临外推雷达" : "实况多普勒雷达")
                                            .font(.system(size: 11, weight: .semibold))
                                            .foregroundStyle(frame.isNowcast ? Color(hex: "#FACC15") : AetherTheme.openMeteoAccent)
                                        Text(formatUnixTime(frame.time))
                                            .font(.system(size: 12, weight: .medium, design: .monospaced))
                                            .foregroundStyle(.white)
                                    }

                                    Spacer()

                                    Text("\(radarFrameIndex + 1)/\(rv.radarFrames.count)")
                                        .font(.system(size: 11, design: .monospaced))
                                        .foregroundStyle(Color.white.opacity(0.6))
                                }

                                Slider(
                                    value: Binding(
                                        get: { Double(radarFrameIndex) },
                                        set: { radarFrameIndex = Int($0.rounded()) }
                                    ),
                                    in: 0...Double(max(0, rv.radarFrames.count - 1)),
                                    step: 1
                                )
                                .tint(AetherTheme.openMeteoAccent)
                            }
                        }
                        .padding(.horizontal, 16)
                    }

                    // Scientific Color Legend Bar
                    let legend = WeatherFieldEngine.legend(for: activeLayer)
                    AetherBezelCard(cornerRadius: 20, padding: 14) {
                        VStack(alignment: .leading, spacing: 10) {
                            HStack {
                                Text(legend.title)
                                    .font(.system(size: 13, weight: .semibold))
                                    .foregroundStyle(.white)
                                Spacer()
                                Text(legend.sourceNote)
                                    .font(.system(size: 10))
                                    .foregroundStyle(Color.white.opacity(0.55))
                            }
                            LinearGradient(
                                colors: legend.stops.map { Color(hex: $0.hex) },
                                startPoint: .leading,
                                endPoint: .trailing
                            )
                            .frame(height: 8)
                            .clipShape(Capsule())

                            HStack {
                                ForEach(Array(legend.stops.enumerated()), id: \.offset) { _, s in
                                    Text(s.label)
                                        .font(.system(size: 10, design: .monospaced))
                                        .foregroundStyle(Color.white.opacity(0.72))
                                        .frame(maxWidth: .infinity)
                                }
                            }
                        }
                    }
                    .padding(.horizontal, 16)
                }
            }
            .padding(.top, 8)
            .padding(.bottom, 120)
        }
        .onAppear {
            loadRadarIfNeeded()
            scheduleGridFetch(for: visibleRegion, immediate: true)
        }
        .onDisappear {
            radarTimerTask?.cancel()
            isPlayingRadar = false
        }
    }

    private func loadRadarIfNeeded() {
        guard rainViewer == nil else { return }
        Task {
            if let data = await OpenMeteoService.shared.fetchRainViewerFrames() {
                await MainActor.run {
                    rainViewer = data
                    radarFrameIndex = max(0, data.radarFrames.count - 4)
                }
            }
        }
    }

    private func toggleRadarPlayback() {
        isPlayingRadar.toggle()
        radarTimerTask?.cancel()
        guard isPlayingRadar else { return }
        radarTimerTask = Task {
            while !Task.isCancelled && isPlayingRadar {
                try? await Task.sleep(nanoseconds: 700_000_000)
                await MainActor.run {
                    guard let count = rainViewer?.radarFrames.count, count > 0 else { return }
                    radarFrameIndex = (radarFrameIndex + 1) % count
                }
            }
        }
    }

    private func scheduleGridFetch(for region: MKCoordinateRegion, immediate: Bool = false) {
        gridFetchTask?.cancel()
        let includeAqi = (activeLayer == .aqi)
        gridFetchTask = Task {
            if !immediate {
                try? await Task.sleep(nanoseconds: 550_000_000)
            }
            guard !Task.isCancelled else { return }
            await MainActor.run { isLoadingGrid = true }
            let minLat = region.center.latitude - region.span.latitudeDelta * 0.55
            let maxLat = region.center.latitude + region.span.latitudeDelta * 0.55
            let minLon = region.center.longitude - region.span.longitudeDelta * 0.55
            let maxLon = region.center.longitude + region.span.longitudeDelta * 0.55
            if let grid = await OpenMeteoService.shared.fetchSpatialWeatherGrid(
                minLat: minLat, maxLat: maxLat, minLon: minLon, maxLon: maxLon,
                includeAqi: includeAqi, gridSize: 7
            ), !Task.isCancelled {
                await MainActor.run {
                    spatialGrid = grid
                    isLoadingGrid = false
                    rebuildOverlayCaches()
                }
            } else {
                await MainActor.run { isLoadingGrid = false }
            }
        }
    }

    private func rebuildOverlayCaches() {
        guard let grid = spatialGrid else { return }
        let layer = activeLayer
        let op = layer == .wind ? 0.35 : 0.62
        heatmapImage = WeatherFieldEngine.renderHeatmapImage(grid: grid, layer: layer, width: 120, height: 120, opacity: op)
        if layer == .pressure {
            isobars = WeatherFieldEngine.extractIsobars(grid: grid, stepHpa: 2.0)
            pressureCenters = WeatherFieldEngine.findPressureCenters(grid: grid)
        } else {
            isobars = []
            pressureCenters = []
        }
    }

    private static let radarTimeFormatter: DateFormatter = {
        let df = DateFormatter()
        df.dateFormat = "MM-dd HH:mm"
        return df
    }()

    private func formatUnixTime(_ unix: Int) -> String {
        Self.radarTimeFormatter.string(from: Date(timeIntervalSince1970: TimeInterval(unix)))
    }
}

// MARK: - Native MKMapView Wrapper

private struct AetherMKMapView: UIViewRepresentable {
    let targetCoordinate: CLLocationCoordinate2D
    let locationName: String
    let baseStyle: MapBaseStyleId
    let is3DElevation: Bool
    let tileTemplateURL: String?
    let onRegionDidChange: (MKCoordinateRegion) -> Void
    let onTapCoordinate: (CLLocationCoordinate2D) -> Void

    func makeCoordinator() -> Coordinator {
        Coordinator(onRegionDidChange: onRegionDidChange, onTapCoordinate: onTapCoordinate)
    }

    func makeUIView(context: Context) -> MKMapView {
        let map = MKMapView()
        map.delegate = context.coordinator
        map.overrideUserInterfaceStyle = .dark
        map.showsCompass = true
        map.showsScale = false
        map.pointOfInterestFilter = .excludingAll

        let region = MKCoordinateRegion(
            center: targetCoordinate,
            span: MKCoordinateSpan(latitudeDelta: 12, longitudeDelta: 14)
        )
        map.setRegion(region, animated: false)
        applyConfiguration(to: map)

        let tap = UITapGestureRecognizer(target: context.coordinator, action: #selector(Coordinator.handleTap(_:)))
        map.addGestureRecognizer(tap)
        context.coordinator.mapView = map
        return map
    }

    func updateUIView(_ map: MKMapView, context: Context) {
        context.coordinator.onRegionDidChange = onRegionDidChange
        context.coordinator.onTapCoordinate = onTapCoordinate
        applyConfiguration(to: map)

        // Update observation pin
        let prev = context.coordinator.lastTarget
        if prev == nil || abs(prev!.latitude - targetCoordinate.latitude) > 0.0005 || abs(prev!.longitude - targetCoordinate.longitude) > 0.0005 {
            context.coordinator.lastTarget = targetCoordinate
            map.removeAnnotations(map.annotations)
            let ann = MKPointAnnotation()
            ann.coordinate = targetCoordinate
            ann.title = locationName
            map.addAnnotation(ann)
            let nextRegion = MKCoordinateRegion(center: targetCoordinate, span: map.region.span)
            map.setRegion(nextRegion, animated: true)
        }

        // Update tile overlay if changed
        if context.coordinator.lastTileURL != tileTemplateURL {
            context.coordinator.lastTileURL = tileTemplateURL
            map.removeOverlays(map.overlays)
            if let tpl = tileTemplateURL {
                let overlay = MKTileOverlay(urlTemplate: tpl)
                overlay.canReplaceMapContent = false
                map.addOverlay(overlay, level: .aboveLabels)
            }
        }
    }

    private func applyConfiguration(to map: MKMapView) {
        let elevation: MKMapConfiguration.ElevationStyle = is3DElevation ? .realistic : .flat
        switch baseStyle {
        case .dark:
            let cfg = MKStandardMapConfiguration(elevationStyle: elevation, emphasisStyle: .muted)
            cfg.pointOfInterestFilter = .excludingAll
            map.preferredConfiguration = cfg
        case .satellite:
            map.preferredConfiguration = MKImageryMapConfiguration(elevationStyle: elevation)
        case .hybrid:
            let cfg = MKHybridMapConfiguration(elevationStyle: elevation)
            cfg.pointOfInterestFilter = .excludingAll
            map.preferredConfiguration = cfg
        }
    }

    final class Coordinator: NSObject, MKMapViewDelegate {
        var onRegionDidChange: (MKCoordinateRegion) -> Void
        var onTapCoordinate: (CLLocationCoordinate2D) -> Void
        weak var mapView: MKMapView?
        var lastTarget: CLLocationCoordinate2D?
        var lastTileURL: String?

        init(onRegionDidChange: @escaping (MKCoordinateRegion) -> Void, onTapCoordinate: @escaping (CLLocationCoordinate2D) -> Void) {
            self.onRegionDidChange = onRegionDidChange
            self.onTapCoordinate = onTapCoordinate
        }

        @objc func handleTap(_ gesture: UITapGestureRecognizer) {
            guard let map = mapView else { return }
            let pt = gesture.location(in: map)
            let coord = map.convert(pt, toCoordinateFrom: map)
            onTapCoordinate(coord)
        }

        func mapView(_ mapView: MKMapView, regionDidChangeAnimated animated: Bool) {
            onRegionDidChange(mapView.region)
        }

        func mapView(_ mapView: MKMapView, rendererFor overlay: MKOverlay) -> MKOverlayRenderer {
            if let tile = overlay as? MKTileOverlay {
                let r = MKTileOverlayRenderer(tileOverlay: tile)
                r.alpha = 0.72
                return r
            }
            return MKOverlayRenderer(overlay: overlay)
        }
    }
}

// MARK: - Synchronized Spatial Weather Field Overlay (Zero-Idle Static Canvas + Batched Wind Streamlines)

private struct SpatialWeatherOverlayView: View {
    let grid: SpatialGridData
    let region: MKCoordinateRegion
    let layer: WeatherMapLayerId
    let heatmapImage: CGImage?
    let isobars: [IsobarSegment]
    let centers: [PressureCenter]
    let tempUnit: TempUnit

    @State private var startDate = Date()

    private struct WindSeed {
        let r1: Double
        let r2: Double
        let lonJitter: Double
    }

    private static let windSeeds: [WindSeed] = (0..<180).map { i in
        let s1 = sin(Double(i) * 12.9898) * 43758.5453
        let s2 = sin(Double(i) * 78.233) * 24634.6345
        let r1 = s1 - floor(s1)
        let r2 = s2 - floor(s2)
        return WindSeed(r1: r1, r2: r2, lonJitter: (r1 + Double(i % 7) * 0.13).truncatingRemainder(dividingBy: 1.0))
    }

    private func project(lat: Double, lon: Double, in size: CGSize) -> CGPoint {
        let minLat = region.center.latitude - region.span.latitudeDelta * 0.5
        let maxLat = region.center.latitude + region.span.latitudeDelta * 0.5
        let minLon = region.center.longitude - region.span.longitudeDelta * 0.5
        let maxLon = region.center.longitude + region.span.longitudeDelta * 0.5
        let x = ((lon - minLon) / max(0.0001, maxLon - minLon)) * size.width
        let y = ((maxLat - lat) / max(0.0001, maxLat - minLat)) * size.height
        return CGPoint(x: x, y: y)
    }

    var body: some View {
        if layer == .wind {
            TimelineView(.animation(minimumInterval: 1.0 / 30.0)) { timeline in
                let t = timeline.date.timeIntervalSince(startDate)
                Canvas { ctx, size in
                    drawStaticField(ctx: &ctx, size: size)
                    drawWindStreamlines(ctx: &ctx, size: size, time: t)
                }
            }
        } else {
            // Static layer (Temp / Pressure / Precip / Clouds / Humidity / AQI / UV): 0fps idle cost!
            Canvas { ctx, size in
                drawStaticField(ctx: &ctx, size: size)
            }
        }
    }

    private func drawStaticField(ctx: inout GraphicsContext, size: CGSize) {
        if let img = heatmapImage {
            let topLeft = project(lat: grid.maxLat, lon: grid.minLon, in: size)
            let botRight = project(lat: grid.minLat, lon: grid.maxLon, in: size)
            let rect = CGRect(x: topLeft.x, y: topLeft.y, width: botRight.x - topLeft.x, height: botRight.y - topLeft.y)
            ctx.draw(Image(decorative: img, scale: 1.0), in: rect)
        }

        if layer == .pressure {
            var majorPath = Path()
            var minorPath = Path()
            for seg in isobars {
                let p1 = project(lat: seg.lat1, lon: seg.lon1, in: size)
                let p2 = project(lat: seg.lat2, lon: seg.lon2, in: size)
                if Int(seg.levelHpa.rounded()) % 4 == 0 {
                    majorPath.move(to: p1); majorPath.addLine(to: p2)
                } else {
                    minorPath.move(to: p1); minorPath.addLine(to: p2)
                }
            }
            ctx.stroke(minorPath, with: .color(.white.opacity(0.45)), lineWidth: 1.0)
            ctx.stroke(majorPath, with: .color(.white.opacity(0.85)), lineWidth: 1.8)

            for ctr in centers {
                let pt = project(lat: ctr.lat, lon: ctr.lon, in: size)
                let badgeColor = ctr.isHigh ? Color(hex: "#38BDF8") : Color(hex: "#FB7185")
                let badgeRect = CGRect(x: pt.x - 16, y: pt.y - 16, width: 32, height: 32)
                ctx.fill(Path(ellipseIn: badgeRect), with: .color(Color(hex: "#050810", alpha: 0.85)))
                ctx.stroke(Path(ellipseIn: badgeRect), with: .color(badgeColor), lineWidth: 1.8)
                ctx.draw(
                    Text(ctr.isHigh ? "H" : "L")
                        .font(.system(size: 14, weight: .bold, design: .monospaced))
                        .foregroundStyle(badgeColor),
                    at: pt
                )
                ctx.draw(
                    Text(String(format: "%.0f", ctr.pressureHpa))
                        .font(.system(size: 9, weight: .semibold, design: .monospaced))
                        .foregroundStyle(.white),
                    at: CGPoint(x: pt.x, y: pt.y + 24)
                )
            }
        }

        if layer == .temperature {
            for pt in grid.points where pt.row % 2 == 1 && pt.col % 2 == 1 {
                let pos = project(lat: pt.lat, lon: pt.lon, in: size)
                let pillRect = CGRect(x: pos.x - 20, y: pos.y - 10, width: 40, height: 20)
                ctx.fill(Path(roundedRect: pillRect, cornerRadius: 8), with: .color(Color(hex: "#050810", alpha: 0.72)))
                ctx.draw(
                    Text(WeatherMeta.formatTemp(pt.temperature, unit: tempUnit, decimals: 0))
                        .font(.system(size: 10, weight: .semibold, design: .monospaced))
                        .foregroundStyle(.white),
                    at: pos
                )
            }
        }
    }

    private func drawWindStreamlines(ctx: inout GraphicsContext, size: CGSize, time: Double) {
        let minLat = region.center.latitude - region.span.latitudeDelta * 0.5
        let maxLat = region.center.latitude + region.span.latitudeDelta * 0.5
        let minLon = region.center.longitude - region.span.longitudeDelta * 0.5
        let maxLon = region.center.longitude + region.span.longitudeDelta * 0.5

        var calmPath = Path()
        var strongPath = Path()

        for seed in Self.windSeeds {
            let life = (time * 0.55 + seed.r1 * 3.0).truncatingRemainder(dividingBy: 1.0)
            let baseLat = minLat + seed.r2 * (maxLat - minLat)
            let baseLon = minLon + seed.lonJitter * (maxLon - minLon)
            let vec = WeatherFieldEngine.sampleWindUV(grid: grid, lat: baseLat, lon: baseLon)
            guard vec.speed > 0.4 else { continue }

            let scaleLat = region.span.latitudeDelta * 0.0028 * life
            let scaleLon = region.span.longitudeDelta * 0.0028 * life
            let curLat = baseLat + vec.v * scaleLat
            let curLon = baseLon + vec.u * scaleLon
            let tailLat = curLat - vec.v * (region.span.latitudeDelta * 0.0008)
            let tailLon = curLon - vec.u * (region.span.longitudeDelta * 0.0008)

            let pHead = project(lat: curLat, lon: curLon, in: size)
            let pTail = project(lat: tailLat, lon: tailLon, in: size)
            if vec.speed > 40 {
                strongPath.move(to: pTail); strongPath.addLine(to: pHead)
            } else {
                calmPath.move(to: pTail); calmPath.addLine(to: pHead)
            }
        }

        ctx.stroke(calmPath, with: .color(Color(hex: "#E0F2FE").opacity(0.68)), style: StrokeStyle(lineWidth: 1.35, lineCap: .round))
        ctx.stroke(strongPath, with: .color(Color(hex: "#FACC15").opacity(0.82)), style: StrokeStyle(lineWidth: 1.55, lineCap: .round))
    }
}
