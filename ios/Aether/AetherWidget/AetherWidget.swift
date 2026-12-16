import WidgetKit
import SwiftUI

struct AetherWidgetEntry: TimelineEntry {
    let date: Date
    let snapshot: AetherWidgetSnapshot
}

struct AetherWidgetProvider: TimelineProvider {
    func placeholder(in context: Context) -> AetherWidgetEntry {
        AetherWidgetEntry(date: Date(), snapshot: .placeholder)
    }

    func getSnapshot(in context: Context, completion: @escaping (AetherWidgetEntry) -> Void) {
        let snap = AetherSharedContainer.load() ?? .placeholder
        completion(AetherWidgetEntry(date: Date(), snapshot: snap))
    }

    func getTimeline(in context: Context, completion: @escaping (Timeline<AetherWidgetEntry>) -> Void) {
        let snap = AetherSharedContainer.load() ?? .placeholder
        let entry = AetherWidgetEntry(date: Date(), snapshot: snap)
        let next = Calendar.current.date(byAdding: .minute, value: 30, to: Date()) ?? Date().addingTimeInterval(1800)
        completion(Timeline(entries: [entry], policy: .after(next)))
    }
}

struct AetherWidgetEntryView: View {
    @Environment(\.widgetFamily) private var family
    let entry: AetherWidgetEntry

    private var snap: AetherWidgetSnapshot { entry.snapshot }

    private var accentColor: Color {
        snap.isQWeather
            ? Color(red: 16/255, green: 185/255, blue: 129/255)
            : Color(red: 56/255, green: 189/255, blue: 248/255)
    }

    private var backgroundGradient: LinearGradient {
        LinearGradient(
            colors: [
                Color(red: 5/255, green: 12/255, blue: 26/255),
                Color(red: 11/255, green: 26/255, blue: 52/255),
                Color(red: 5/255, green: 8/255, blue: 16/255)
            ],
            startPoint: .topLeading,
            endPoint: .bottomTrailing
        )
    }

    var body: some View {
        switch family {
        case .systemSmall:
            smallView
        case .systemMedium:
            mediumView
        case .accessoryCircular:
            accessoryCircularView
        case .accessoryRectangular:
            accessoryRectangularView
        case .accessoryInline:
            accessoryInlineView
        default:
            smallView
        }
    }

    private var smallView: some View {
        VStack(alignment: .leading, spacing: 6) {
            HStack {
                Text(snap.cityName)
                    .font(.system(size: 13, weight: .semibold))
                    .foregroundStyle(.white)
                    .lineLimit(1)
                Spacer()
                Circle()
                    .fill(accentColor)
                    .frame(width: 6, height: 6)
            }

            HStack(alignment: .firstTextBaseline, spacing: 4) {
                Text(String(format: "%.0f°", snap.tempC))
                    .font(.system(size: 42, weight: .thin, design: .rounded))
                    .monospacedDigit()
                    .foregroundStyle(.white)
                Spacer()
                Image(systemName: snap.symbolName)
                    .symbolRenderingMode(.multicolor)
                    .font(.system(size: 24))
            }

            Spacer(minLength: 0)

            Text(snap.conditionText)
                .font(.system(size: 11.5, weight: .medium))
                .foregroundStyle(.white.opacity(0.85))
                .lineLimit(1)

            HStack(spacing: 6) {
                if let hi = snap.highC, let lo = snap.lowC {
                    Text(String(format: "↑%.0f° ↓%.0f°", hi, lo))
                        .font(.system(size: 10, design: .monospaced))
                        .foregroundStyle(.white.opacity(0.65))
                }
                Spacer()
                Text(snap.engineLabel)
                    .font(.system(size: 9, weight: .semibold, design: .monospaced))
                    .foregroundStyle(accentColor)
            }
        }
        .padding(14)
        .containerBackground(for: .widget) { backgroundGradient }
    }

    private var mediumView: some View {
        HStack(spacing: 14) {
            VStack(alignment: .leading, spacing: 6) {
                HStack(spacing: 5) {
                    Circle().fill(accentColor).frame(width: 6, height: 6)
                    Text(snap.cityName)
                        .font(.system(size: 14, weight: .semibold))
                        .foregroundStyle(.white)
                        .lineLimit(1)
                }

                HStack(alignment: .center, spacing: 8) {
                    Text(String(format: "%.1f°", snap.tempC))
                        .font(.system(size: 36, weight: .thin, design: .rounded))
                        .monospacedDigit()
                        .foregroundStyle(.white)
                    Image(systemName: snap.symbolName)
                        .symbolRenderingMode(.multicolor)
                        .font(.system(size: 24))
                }

                Text(snap.conditionText)
                    .font(.system(size: 12, weight: .medium))
                    .foregroundStyle(.white.opacity(0.85))

                Spacer(minLength: 0)

                HStack(spacing: 8) {
                    if let aqi = snap.aqiValue {
                        Text("AQI \(aqi)")
                            .font(.system(size: 10, weight: .semibold, design: .monospaced))
                            .foregroundStyle(accentColor)
                    }
                    Text(String(format: "风 %.0f km/h", snap.windKmh))
                        .font(.system(size: 10, design: .monospaced))
                        .foregroundStyle(.white.opacity(0.65))
                }
            }
            .frame(maxWidth: 145, alignment: .leading)

            VStack(alignment: .leading, spacing: 8) {
                HStack {
                    Text("未来逐时")
                        .font(.system(size: 10, weight: .semibold))
                        .foregroundStyle(.white.opacity(0.6))
                    Spacer()
                    Text(snap.engineLabel)
                        .font(.system(size: 9.5, weight: .semibold, design: .monospaced))
                        .foregroundStyle(accentColor)
                        .padding(.horizontal, 6)
                        .padding(.vertical, 2)
                        .background(accentColor.opacity(0.16), in: Capsule())
                }

                HStack(spacing: 4) {
                    ForEach(snap.hourly.prefix(4)) { h in
                        VStack(spacing: 5) {
                            Text(h.timeLabel)
                                .font(.system(size: 9, design: .monospaced))
                                .foregroundStyle(.white.opacity(0.6))
                            Image(systemName: h.symbolName)
                                .symbolRenderingMode(.multicolor)
                                .font(.system(size: 15))
                            Text(String(format: "%.0f°", h.tempC))
                                .font(.system(size: 11.5, weight: .semibold, design: .monospaced))
                                .foregroundStyle(.white)
                        }
                        .frame(maxWidth: .infinity)
                        .padding(.vertical, 6)
                        .background(Color.white.opacity(0.06), in: RoundedRectangle(cornerRadius: 10, style: .continuous))
                    }
                }
            }
        }
        .padding(14)
        .containerBackground(for: .widget) { backgroundGradient }
    }

    private var accessoryCircularView: some View {
        ZStack {
            AccessoryWidgetBackground()
            VStack(spacing: 1) {
                Image(systemName: snap.symbolName)
                    .font(.system(size: 14))
                Text(String(format: "%.0f°", snap.tempC))
                    .font(.system(size: 16, weight: .semibold, design: .rounded))
                    .monospacedDigit()
            }
        }
        .containerBackground(for: .widget) { Color.clear }
    }

    private var accessoryRectangularView: some View {
        VStack(alignment: .leading, spacing: 2) {
            HStack {
                Text(snap.cityName).font(.system(size: 12, weight: .bold))
                Spacer()
                Text(snap.engineLabel).font(.system(size: 9, design: .monospaced))
            }
            HStack(spacing: 5) {
                Image(systemName: snap.symbolName).font(.system(size: 13))
                Text(String(format: "%.1f° · %@", snap.tempC, snap.conditionText))
                    .font(.system(size: 12, weight: .semibold))
            }
            if let hi = snap.highC, let lo = snap.lowC {
                Text(String(format: "↑%.0f° ↓%.0f° · 湿%d%%", hi, lo, snap.humidity))
                    .font(.system(size: 10, design: .monospaced))
                    .foregroundStyle(.secondary)
            }
        }
        .containerBackground(for: .widget) { Color.clear }
    }

    private var accessoryInlineView: some View {
        Label(
            String(format: "%@ %.0f° %@", snap.cityName, snap.tempC, snap.conditionText),
            systemImage: snap.symbolName
        )
        .containerBackground(for: .widget) { Color.clear }
    }
}

@main
struct AetherWidgetBundle: WidgetBundle {
    var body: some Widget {
        AetherWeatherWidget()
    }
}

struct AetherWeatherWidget: Widget {
    let kind: String = "AetherWeatherWidget"

    var body: some WidgetConfiguration {
        StaticConfiguration(kind: kind, provider: AetherWidgetProvider()) { entry in
            AetherWidgetEntryView(entry: entry)
        }
        .configurationDisplayName("Aether 苍穹实况")
        .description("实时展示当前观测站实况气温、逐时预报与和风/Open-Meteo 双引擎状态。")
        .supportedFamilies([
            .systemSmall,
            .systemMedium,
            .accessoryCircular,
            .accessoryRectangular,
            .accessoryInline
        ])
    }
}
