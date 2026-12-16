import SwiftUI

public struct WeatherSkyView: View {
    public let sceneType: SkySceneType
    public let cloudCover: Double
    public let windSpeedKmh: Double

    public init(sceneType: SkySceneType, cloudCover: Double, windSpeedKmh: Double) {
        self.sceneType = sceneType
        self.cloudCover = cloudCover
        self.windSpeedKmh = windSpeedKmh
    }

    private var sceneIndex: Float {
        switch sceneType {
        case .clearDay: return 0
        case .goldenHour: return 1
        case .cloudy: return 2
        case .rain: return 3
        case .thunderstorm: return 4
        case .snow: return 5
        case .fog: return 6
        case .clearNight: return 7
        }
    }

    public var body: some View {
        ZStack {
            // 1. Downsampled GPU Metal Sky Leaf (0.35x pixel grid -> ~8x less GPU load, linear upscaled)
            DownsampledMetalSkyLeaf(
                sceneIndex: sceneIndex,
                cloudCover: Float(cloudCover),
                windSpeed: Float(windSpeedKmh)
            )

            // 2. Crisp Vector Twinkling Starfield (only active in clear-night / golden-hour)
            if sceneType == .clearNight || sceneType == .goldenHour {
                StarfieldOverlayCanvas(opacity: sceneType == .clearNight ? 0.88 : 0.32)
            }

            // 3. Real-time Rain / Snow particle overlay (only active when precipitating)
            if sceneType == .rain || sceneType == .thunderstorm || sceneType == .snow {
                PrecipitationOverlayCanvas(
                    isSnow: sceneType == .snow,
                    isStorm: sceneType == .thunderstorm,
                    windSpeedKmh: windSpeedKmh
                )
            }

            // 4. Static Readability Gradient Vignette (never rebuilt by TimelineView)
            LinearGradient(
                stops: [
                    .init(color: Color(hex: "#040812", alpha: 0.26), location: 0.0),
                    .init(color: Color(hex: "#040812", alpha: 0.46), location: 0.45),
                    .init(color: Color(hex: "#04070E", alpha: 0.90), location: 1.0)
                ],
                startPoint: .top,
                endPoint: .bottom
            )
        }
        .ignoresSafeArea()
        .allowsHitTesting(false)
    }
}

/// Renders the smooth Rayleigh + Mie + FBM cloud Metal shader at 0.35x resolution (20fps),
/// keeping the iPhone 14 Pro Max GPU almost idle so foreground scrolling locks at 120Hz ProMotion.
private struct DownsampledMetalSkyLeaf: View {
    let sceneIndex: Float
    let cloudCover: Float
    let windSpeed: Float
    @State private var startDate = Date()

    private let renderScale: CGFloat = 0.35

    var body: some View {
        GeometryReader { geo in
            let lowW = max(64, geo.size.width * renderScale)
            let lowH = max(64, geo.size.height * renderScale)
            TimelineView(.animation(minimumInterval: 1.0 / 20.0)) { timeline in
                let elapsed = Float(timeline.date.timeIntervalSince(startDate))
                Rectangle()
                    .fill(AetherTheme.abyss)
                    .colorEffect(
                        ShaderLibrary.atmosphericSky(
                            .float2(Float(lowW), Float(lowH)),
                            .float(elapsed),
                            .float(sceneIndex),
                            .float(cloudCover),
                            .float(windSpeed)
                        )
                    )
                    .frame(width: lowW, height: lowH)
                    .drawingGroup(opaque: true)
                    .scaleEffect(1.0 / renderScale, anchor: .topLeading)
            }
        }
    }
}

/// Lightweight 45-star crisp twinkling field (12fps) for night & twilight skies
private struct StarfieldOverlayCanvas: View {
    let opacity: Double
    @State private var startDate = Date()

    private struct StarSeed {
        let x: Double
        let y: Double
        let radius: Double
        let speed: Double
        let phase: Double
    }

    private static let stars: [StarSeed] = (0..<48).map { i in
        let s1 = sin(Double(i) * 12.9898 + 1.23) * 43758.5453
        let s2 = sin(Double(i) * 78.233 + 4.56) * 24634.6345
        let r1 = s1 - floor(s1)
        let r2 = s2 - floor(s2)
        return StarSeed(
            x: r1,
            y: r2 * 0.52,
            radius: 0.75 + (Double(i % 3) * 0.4),
            speed: 1.4 + r1 * 2.4,
            phase: r2 * 20.0
        )
    }

    var body: some View {
        TimelineView(.animation(minimumInterval: 1.0 / 12.0)) { timeline in
            let t = timeline.date.timeIntervalSince(startDate)
            Canvas { ctx, size in
                for s in Self.stars {
                    let twinkle = 0.45 + 0.55 * sin(t * s.speed + s.phase)
                    let elevFade = max(0, 1.0 - s.y / 0.55)
                    let a = opacity * twinkle * elevFade
                    let rect = CGRect(
                        x: s.x * size.width - s.radius,
                        y: s.y * size.height - s.radius,
                        width: s.radius * 2,
                        height: s.radius * 2
                    )
                    ctx.fill(Path(ellipseIn: rect), with: .color(Color(hex: "#E0F2FE").opacity(a)))
                }
            }
        }
    }
}

private struct PrecipitationOverlayCanvas: View {
    let isSnow: Bool
    let isStorm: Bool
    let windSpeedKmh: Double
    @State private var startDate = Date()

    private struct DropSeed {
        let r1: Double
        let r2: Double
        let depth: Double
    }

    private static let seeds: [DropSeed] = (0..<90).map { i in
        let s1 = sin(Double(i) * 12.9898 + 4.1414) * 43758.5453
        let s2 = sin(Double(i) * 78.233 + 1.618) * 24634.6345
        let r1 = s1 - floor(s1)
        let r2 = s2 - floor(s2)
        return DropSeed(r1: r1, r2: r2, depth: 0.45 + 0.55 * r2)
    }

    var body: some View {
        TimelineView(.animation(minimumInterval: 1.0 / 60.0)) { timeline in
            let time = timeline.date.timeIntervalSince(startDate)
            Canvas { ctx, size in
                let count = isSnow ? 60 : (isStorm ? 90 : 65)
                let windTilt = min(22.0, windSpeedKmh * 0.35)

                if isSnow {
                    for i in 0..<count {
                        let s = Self.seeds[i]
                        let fallSpeed = 36.0 + 38.0 * s.depth
                        let y = (s.r2 * size.height + time * fallSpeed).truncatingRemainder(dividingBy: size.height + 20) - 10
                        let sway = sin(time * (1.2 + s.r1 * 1.4) + Double(i)) * 18.0
                        let drift = (time * windTilt * 0.6).truncatingRemainder(dividingBy: size.width + 40)
                        var x = (s.r1 * size.width + sway + drift).truncatingRemainder(dividingBy: size.width)
                        if x < 0 { x += size.width }
                        let radius = 1.4 + 2.2 * s.depth
                        let rect = CGRect(x: x - radius, y: y - radius, width: radius * 2, height: radius * 2)
                        ctx.fill(Path(ellipseIn: rect), with: .color(.white.opacity(0.28 + 0.42 * s.depth)))
                    }
                } else {
                    var rainPath = Path()
                    for i in 0..<count {
                        let s = Self.seeds[i]
                        let fallSpeed = (460.0 + 340.0 * s.depth) * (isStorm ? 1.25 : 1.0)
                        let y = (s.r2 * size.height + time * fallSpeed).truncatingRemainder(dividingBy: size.height + 40) - 20
                        let dx = windTilt * 0.9 * s.depth
                        let x = (s.r1 * size.width + time * windTilt * 3.0).truncatingRemainder(dividingBy: size.width + 30) - 15
                        let len = 14.0 + 18.0 * s.depth
                        rainPath.move(to: CGPoint(x: x, y: y))
                        rainPath.addLine(to: CGPoint(x: x + dx * 0.35, y: y + len))
                    }
                    ctx.stroke(rainPath, with: .color(Color(hex: "#BAE6FD").opacity(0.28)), lineWidth: 1.0)
                }
            }
        }
    }
}
