import SwiftUI
import UIKit

// MARK: - Color Hex Utility & Theme Tokens

public extension Color {
    init(hex: String, alpha: Double = 1.0) {
        let cleaned = hex.trimmingCharacters(in: CharacterSet.alphanumerics.inverted)
        var int: UInt64 = 0
        Scanner(string: cleaned).scanHexInt64(&int)
        let r, g, b: Double
        switch cleaned.count {
        case 6:
            r = Double((int >> 16) & 0xFF) / 255.0
            g = Double((int >> 8) & 0xFF) / 255.0
            b = Double(int & 0xFF) / 255.0
        default:
            r = 0.22; g = 0.74; b = 0.97
        }
        self.init(.sRGB, red: r, green: g, blue: b, opacity: alpha)
    }
}

public enum AetherTheme {
    public static let abyss = Color(hex: "#050810")
    public static let surfaceDeep = Color(hex: "#090F1E")
    public static let surfaceCard = Color(hex: "#0B1221")
    public static let openMeteoAccent = Color(hex: "#38BDF8")
    public static let qweatherAccent = Color(hex: "#10B981")
    public static let indigoAccent = Color(hex: "#818CF8")
    public static let amberAccent = Color(hex: "#F59E0B")
    public static let roseAccent = Color(hex: "#FB7185")

    public static func engineAccent(isQWeather: Bool) -> Color {
        isQWeather ? qweatherAccent : openMeteoAccent
    }
}

// MARK: - Haptics Engine

public enum HapticsEngine {
    public static func impact(_ style: UIImpactFeedbackGenerator.FeedbackStyle) {
        let gen = UIImpactFeedbackGenerator(style: style)
        gen.prepare()
        gen.impactOccurred()
    }

    public static func selection() {
        let gen = UISelectionFeedbackGenerator()
        gen.prepare()
        gen.selectionChanged()
    }

    public static func notify(_ type: UINotificationFeedbackGenerator.FeedbackType) {
        let gen = UINotificationFeedbackGenerator()
        gen.prepare()
        gen.notificationOccurred(type)
    }
}

// MARK: - Machined Double-Bezel × iOS Liquid Glass Card

public struct AetherBezelCard<Content: View>: View {
    public let cornerRadius: CGFloat
    public let padding: CGFloat
    public let accentGlow: Color?
    @ViewBuilder public let content: () -> Content

    public init(
        cornerRadius: CGFloat = 24,
        padding: CGFloat = 16,
        accentGlow: Color? = nil,
        @ViewBuilder content: @escaping () -> Content
    ) {
        self.cornerRadius = cornerRadius
        self.padding = padding
        self.accentGlow = accentGlow
        self.content = content
    }

    public var body: some View {
        let innerRadius = max(8, cornerRadius - 4)
        content()
            .padding(padding)
            .frame(maxWidth: .infinity, alignment: .leading)
            .background(
                ZStack {
                    // GPU-safe high-craft translucent obsidian glass (zero live backdrop-blur pass during 120Hz scroll)
                    RoundedRectangle(cornerRadius: innerRadius, style: .continuous)
                        .fill(
                            LinearGradient(
                                colors: [
                                    Color(hex: "#0D162B", alpha: 0.78),
                                    Color(hex: "#070D1B", alpha: 0.90)
                                ],
                                startPoint: .top,
                                endPoint: .bottom
                            )
                        )
                    if let glow = accentGlow {
                        RoundedRectangle(cornerRadius: innerRadius, style: .continuous)
                            .fill(
                                RadialGradient(
                                    colors: [glow.opacity(0.14), .clear],
                                    center: .topTrailing,
                                    startRadius: 8,
                                    endRadius: 170
                                )
                            )
                    }
                    // Inner top specular lip highlight
                    RoundedRectangle(cornerRadius: innerRadius, style: .continuous)
                        .strokeBorder(
                            LinearGradient(
                                colors: [
                                    Color.white.opacity(0.18),
                                    Color.white.opacity(0.04),
                                    Color.white.opacity(0.015)
                                ],
                                startPoint: .top,
                                endPoint: .bottom
                            ),
                            lineWidth: 0.75
                        )
                }
            )
            .padding(3.5)
            .background(
                ZStack {
                    RoundedRectangle(cornerRadius: cornerRadius, style: .continuous)
                        .fill(
                            LinearGradient(
                                colors: [
                                    Color.white.opacity(0.075),
                                    Color.white.opacity(0.018)
                                ],
                                startPoint: .topLeading,
                                endPoint: .bottomTrailing
                            )
                        )
                    RoundedRectangle(cornerRadius: cornerRadius, style: .continuous)
                        .strokeBorder(
                            LinearGradient(
                                colors: [
                                    (accentGlow ?? .white).opacity(accentGlow != nil ? 0.28 : 0.14),
                                    Color.white.opacity(0.045)
                                ],
                                startPoint: .topLeading,
                                endPoint: .bottomTrailing
                            ),
                            lineWidth: 0.85
                        )
                }
            )
    }
}

// MARK: - Section Header

public struct AetherSectionHeader: View {
    public let title: String
    public let subtitle: String?
    public let icon: String
    public let accent: Color

    public init(title: String, subtitle: String? = nil, icon: String, accent: Color = AetherTheme.openMeteoAccent) {
        self.title = title
        self.subtitle = subtitle
        self.icon = icon
        self.accent = accent
    }

    public var body: some View {
        HStack(spacing: 10) {
            ZStack {
                RoundedRectangle(cornerRadius: 10, style: .continuous)
                    .fill(accent.opacity(0.16))
                    .frame(width: 32, height: 32)
                    .overlay(
                        RoundedRectangle(cornerRadius: 10, style: .continuous)
                            .strokeBorder(accent.opacity(0.35), lineWidth: 0.75)
                    )
                Image(systemName: icon)
                    .font(.system(size: 14, weight: .semibold))
                    .foregroundStyle(accent)
            }
            VStack(alignment: .leading, spacing: 2) {
                Text(title)
                    .font(.system(size: 15, weight: .semibold))
                    .foregroundStyle(.white)
                if let sub = subtitle {
                    Text(sub)
                        .font(.system(size: 11))
                        .foregroundStyle(Color.white.opacity(0.58))
                }
            }
            Spacer()
        }
    }
}

// MARK: - Glowing Weather Glyph

public struct AetherWeatherGlyph: View {
    public let symbolName: String
    public let size: CGFloat

    public init(symbolName: String, size: CGFloat = 24) {
        self.symbolName = symbolName
        self.size = size
    }

    public var body: some View {
        Image(systemName: symbolName)
            .symbolRenderingMode(.multicolor)
            .font(.system(size: size, weight: .medium))
    }
}

// MARK: - Precision Sun Arc Progress Card

public struct AetherSunArcView: View {
    public let sunriseLabel: String
    public let sunsetLabel: String
    public let progress: Double // 0..1
    public let daylightHint: String?
    public let accent: Color

    public init(
        sunriseLabel: String,
        sunsetLabel: String,
        progress: Double,
        daylightHint: String? = nil,
        accent: Color = AetherTheme.openMeteoAccent
    ) {
        self.sunriseLabel = sunriseLabel
        self.sunsetLabel = sunsetLabel
        self.progress = min(1, max(0, progress))
        self.daylightHint = daylightHint
        self.accent = accent
    }

    public var body: some View {
        VStack(spacing: 10) {
            HStack {
                Label("太阳运行轨迹与日照时长", systemImage: "sun.horizon.fill")
                    .font(.system(size: 12, weight: .medium))
                    .foregroundStyle(Color.white.opacity(0.75))
                Spacer()
                if let hint = daylightHint {
                    Text(hint)
                        .font(.system(size: 11, design: .monospaced))
                        .foregroundStyle(Color.white.opacity(0.55))
                }
            }

            HStack(alignment: .bottom, spacing: 12) {
                VStack(alignment: .leading, spacing: 2) {
                    Text("日出")
                        .font(.system(size: 10))
                        .foregroundStyle(Color.white.opacity(0.5))
                    Text(sunriseLabel)
                        .font(.system(size: 14, weight: .semibold, design: .monospaced))
                        .foregroundStyle(Color(hex: "#FCD34D"))
                }

                Canvas { ctx, size in
                    let w = size.width
                    let h = size.height
                    let padX: CGFloat = 10
                    let baseY = h - 6

                    // Horizon dashed line
                    var horizon = Path()
                    horizon.move(to: CGPoint(x: padX, y: baseY))
                    horizon.addLine(to: CGPoint(x: w - padX, y: baseY))
                    ctx.stroke(horizon, with: .color(.white.opacity(0.14)), style: StrokeStyle(lineWidth: 1, dash: [3, 3]))

                    // Full arc track
                    let p0 = CGPoint(x: padX, y: baseY)
                    let p2 = CGPoint(x: w - padX, y: baseY)
                    let ctrl = CGPoint(x: w * 0.5, y: -h * 0.55)
                    var fullArc = Path()
                    fullArc.move(to: p0)
                    fullArc.addQuadCurve(to: p2, control: ctrl)
                    ctx.stroke(fullArc, with: .color(.white.opacity(0.16)), style: StrokeStyle(lineWidth: 2, lineCap: .round))

                    // Active elapsed arc
                    let steps = max(2, Int(progress * 40))
                    var activeArc = Path()
                    for i in 0...steps {
                        let t = (Double(i) / 40.0)
                        if t > progress { break }
                        let pt = quadPoint(p0: p0, p1: ctrl, p2: p2, t: t)
                        if i == 0 { activeArc.move(to: pt) } else { activeArc.addLine(to: pt) }
                    }
                    ctx.stroke(
                        activeArc,
                        with: .linearGradient(
                            Gradient(colors: [Color(hex: "#F59E0B"), Color(hex: "#FDE047"), accent]),
                            startPoint: p0,
                            endPoint: p2
                        ),
                        style: StrokeStyle(lineWidth: 2.5, lineCap: .round)
                    )

                    // Sun glowing orb
                    let sunPt = quadPoint(p0: p0, p1: ctrl, p2: p2, t: progress)
                    let haloRect = CGRect(x: sunPt.x - 10, y: sunPt.y - 10, width: 20, height: 20)
                    ctx.fill(Path(ellipseIn: haloRect), with: .color(Color(hex: "#FDE047").opacity(0.28)))
                    let coreRect = CGRect(x: sunPt.x - 4.5, y: sunPt.y - 4.5, width: 9, height: 9)
                    ctx.fill(Path(ellipseIn: coreRect), with: .color(Color(hex: "#FEF08A")))
                }
                .frame(height: 46)

                VStack(alignment: .trailing, spacing: 2) {
                    Text("日落")
                        .font(.system(size: 10))
                        .foregroundStyle(Color.white.opacity(0.5))
                    Text(sunsetLabel)
                        .font(.system(size: 14, weight: .semibold, design: .monospaced))
                        .foregroundStyle(Color(hex: "#FB923C"))
                }
            }
        }
    }

    private func quadPoint(p0: CGPoint, p1: CGPoint, p2: CGPoint, t: Double) -> CGPoint {
        let u = 1.0 - t
        let x = u * u * p0.x + 2 * u * t * p1.x + t * t * p2.x
        let y = u * u * p0.y + 2 * u * t * p1.y + t * t * p2.y
        return CGPoint(x: x, y: y)
    }
}

// MARK: - Precision Miniature Wind Compass

public struct AetherWindCompass: View {
    public let degrees: Double
    public let accent: Color

    public init(degrees: Double, accent: Color = AetherTheme.openMeteoAccent) {
        self.degrees = degrees
        self.accent = accent
    }

    public var body: some View {
        ZStack {
            Circle()
                .fill(Color.white.opacity(0.05))
                .overlay(Circle().strokeBorder(Color.white.opacity(0.14), lineWidth: 1))
            Text("N")
                .font(.system(size: 7, weight: .bold, design: .monospaced))
                .foregroundStyle(Color.white.opacity(0.5))
                .offset(y: -13)
            Image(systemName: "location.north.fill")
                .font(.system(size: 13, weight: .bold))
                .foregroundStyle(accent)
                .rotationEffect(.degrees(degrees + 180))
                .shadow(color: accent.opacity(0.5), radius: 4)
        }
        .frame(width: 36, height: 36)
    }
}

// MARK: - Shimmer Skeleton

public struct AetherSkeletonBlock: View {
    public let height: CGFloat
    public let cornerRadius: CGFloat
    @State private var phase: CGFloat = -1

    public init(height: CGFloat = 110, cornerRadius: CGFloat = 20) {
        self.height = height
        self.cornerRadius = cornerRadius
    }

    public var body: some View {
        RoundedRectangle(cornerRadius: cornerRadius, style: .continuous)
            .fill(Color.white.opacity(0.05))
            .overlay(
                GeometryReader { geo in
                    LinearGradient(
                        colors: [.clear, Color.white.opacity(0.09), .clear],
                        startPoint: .leading,
                        endPoint: .trailing
                    )
                    .frame(width: geo.size.width * 0.6)
                    .offset(x: phase * geo.size.width)
                }
                .clipShape(RoundedRectangle(cornerRadius: cornerRadius, style: .continuous))
            )
            .frame(height: height)
            .onAppear {
                withAnimation(.linear(duration: 1.5).repeatForever(autoreverses: false)) {
                    phase = 1.4
                }
            }
    }
}

// MARK: - Pill Tag

public struct AetherBadgePill: View {
    public let text: String
    public let color: Color

    public init(_ text: String, color: Color = AetherTheme.openMeteoAccent) {
        self.text = text
        self.color = color
    }

    public var body: some View {
        Text(text)
            .font(.system(size: 10.5, weight: .semibold, design: .monospaced))
            .lineLimit(1)
            .fixedSize(horizontal: true, vertical: false)
            .foregroundStyle(color)
            .padding(.horizontal, 9)
            .padding(.vertical, 4)
            .background(color.opacity(0.15), in: Capsule())
            .overlay(Capsule().strokeBorder(color.opacity(0.35), lineWidth: 0.7))
    }
}
