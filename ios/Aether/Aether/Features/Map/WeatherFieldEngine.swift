import Foundation
import CoreGraphics
import SwiftUI

public struct LayerLegendSpec: Sendable {
    public let id: WeatherMapLayerId
    public let title: String
    public let unit: String
    public let stops: [(label: String, hex: String)]
    public let sourceNote: String
}

public struct IsobarSegment: Sendable {
    public let levelHpa: Double
    public let lat1: Double
    public let lon1: Double
    public let lat2: Double
    public let lon2: Double
}

public struct PressureCenter: Identifiable, Sendable {
    public let id = UUID()
    public let isHigh: Bool
    public let lat: Double
    public let lon: Double
    public let pressureHpa: Double
}

public enum WeatherFieldEngine {
    private struct ColorStop {
        let v: Double
        let r: Double
        let g: Double
        let b: Double
        let a: Double
    }

    private static let colorRamps: [WeatherMapLayerId: [ColorStop]] = [
        .temperature: [
            .init(v: -28, r: 99, g: 102, b: 241, a: 185),
            .init(v: -14, r: 59, g: 130, b: 246, a: 175),
            .init(v: -2,  r: 56, g: 189, b: 248, a: 165),
            .init(v: 10,  r: 45, g: 212, b: 191, a: 160),
            .init(v: 20,  r: 163, g: 230, b: 53, a: 165),
            .init(v: 28,  r: 250, g: 204, b: 21, a: 175),
            .init(v: 35,  r: 249, g: 115, b: 22, a: 185),
            .init(v: 43,  r: 239, g: 68,  b: 68, a: 195)
        ],
        .wind: [
            .init(v: 0,  r: 15,  g: 23,  b: 42,  a: 45),
            .init(v: 10, r: 56,  g: 189, b: 248, a: 95),
            .init(v: 25, r: 52,  g: 211, b: 153, a: 125),
            .init(v: 42, r: 250, g: 204, b: 21,  a: 150),
            .init(v: 65, r: 249, g: 115, b: 22,  a: 170),
            .init(v: 95, r: 239, g: 68,  b: 68,  a: 190)
        ],
        .pressure: [
            .init(v: 985,  r: 129, g: 140, b: 248, a: 160),
            .init(v: 1002, r: 56,  g: 189, b: 248, a: 135),
            .init(v: 1013, r: 45,  g: 212, b: 191, a: 115),
            .init(v: 1024, r: 250, g: 204, b: 21,  a: 140),
            .init(v: 1038, r: 249, g: 115, b: 22,  a: 165)
        ],
        .precipitation: [
            .init(v: 0,   r: 0,   g: 0,   b: 0,   a: 0),
            .init(v: 0.1, r: 56,  g: 189, b: 248, a: 110),
            .init(v: 1.5, r: 37,  g: 99,  b: 235, a: 160),
            .init(v: 5,   r: 168, g: 85,  b: 247, a: 185),
            .init(v: 15,  r: 244, g: 63,  b: 94,  a: 205)
        ],
        .clouds: [
            .init(v: 0,   r: 15,  g: 23,  b: 42,  a: 0),
            .init(v: 25,  r: 148, g: 163, b: 184, a: 60),
            .init(v: 60,  r: 203, g: 213, b: 225, a: 120),
            .init(v: 100, r: 241, g: 245, b: 249, a: 180)
        ],
        .humidity: [
            .init(v: 10, r: 217, g: 119, b: 6,   a: 130),
            .init(v: 40, r: 250, g: 204, b: 21,  a: 110),
            .init(v: 65, r: 56,  g: 189, b: 248, a: 135),
            .init(v: 95, r: 37,  g: 99,  b: 235, a: 175)
        ],
        .aqi: [
            .init(v: 0,   r: 16,  g: 185, b: 129, a: 115),
            .init(v: 50,  r: 52,  g: 211, b: 153, a: 130),
            .init(v: 100, r: 250, g: 204, b: 21,  a: 150),
            .init(v: 150, r: 249, g: 115, b: 22,  a: 170),
            .init(v: 200, r: 239, g: 68,  b: 68,  a: 185),
            .init(v: 300, r: 168, g: 85,  b: 247, a: 200)
        ],
        .uv: [
            .init(v: 0,  r: 15,  g: 23,  b: 42,  a: 20),
            .init(v: 2,  r: 52,  g: 211, b: 153, a: 115),
            .init(v: 5,  r: 250, g: 204, b: 21,  a: 145),
            .init(v: 8,  r: 249, g: 115, b: 22,  a: 170),
            .init(v: 11, r: 217, g: 70,  b: 239, a: 195)
        ]
    ]

    public static func legend(for layer: WeatherMapLayerId) -> LayerLegendSpec {
        switch layer {
        case .radar:
            return .init(id: layer, title: "全球实时降水雷达 (dBZ)", unit: "dBZ", stops: [("微雨", "#38bdf8"), ("小雨", "#2563eb"), ("中雨", "#22c55e"), ("大雨", "#facc15"), ("暴雨", "#f97316"), ("强对流", "#ef4444")], sourceNote: "RainViewer 实时多普勒雷达")
        case .wind:
            return .init(id: layer, title: "10m 风场流线与风速", unit: "km/h", stops: [("0", "#1e293b"), ("15", "#38bdf8"), ("30", "#34d399"), ("50", "#facc15"), ("75", "#f97316"), ("100+", "#ef4444")], sourceNote: "Open-Meteo 实时矢量风场")
        case .temperature:
            return .init(id: layer, title: "近地面 2m 气温热力场", unit: "°C", stops: [("-25°", "#6366f1"), ("-10°", "#3b82f6"), ("0°", "#38bdf8"), ("12°", "#2dd4bf"), ("24°", "#facc15"), ("35°+", "#ef4444")], sourceNote: "Open-Meteo 格点双线性插值")
        case .pressure:
            return .init(id: layer, title: "海平面气压与 2 hPa 等压线", unit: "hPa", stops: [("985", "#818cf8"), ("1000", "#38bdf8"), ("1013", "#2dd4bf"), ("1024", "#facc15"), ("1038", "#f97316")], sourceNote: "Marching-Squares 等压线与 H/L 中心")
        case .precipitation:
            return .init(id: layer, title: "当前小时降水强度", unit: "mm/h", stops: [("0.1", "#38bdf8"), ("1.5", "#2563eb"), ("5", "#a855f7"), ("15+", "#f43f5e")], sourceNote: "Open-Meteo 格点实况降水")
        case .clouds:
            return .init(id: layer, title: "总云量覆盖率", unit: "%", stops: [("0%", "#0f172a"), ("30%", "#64748b"), ("65%", "#cbd5e1"), ("100%", "#f8fafc")], sourceNote: "Open-Meteo 总云量分布")
        case .humidity:
            return .init(id: layer, title: "相对湿度场", unit: "%", stops: [("15%", "#d97706"), ("45%", "#facc15"), ("70%", "#38bdf8"), ("95%", "#2563eb")], sourceNote: "Open-Meteo 2m 相对湿度")
        case .aqi:
            return .init(id: layer, title: "空气质量指数 (US AQI)", unit: "AQI", stops: [("优 25", "#10b981"), ("良 75", "#facc15"), ("轻 125", "#f97316"), ("中 175", "#ef4444"), ("重 250+", "#a855f7")], sourceNote: "Open-Meteo 空气质量空间场")
        case .uv:
            return .init(id: layer, title: "紫外线指数 (UV Index)", unit: "UV", stops: [("0", "#1e293b"), ("3", "#34d399"), ("6", "#facc15"), ("8", "#f97316"), ("11+", "#d946ef")], sourceNote: "Open-Meteo 实时紫外辐射场")
        case .owmPrecip:
            return .init(id: layer, title: "OWM 全球降水瓦片", unit: "mm", stops: [("微", "#38bdf8"), ("中", "#2563eb"), ("强", "#a855f7")], sourceNote: "OpenWeatherMap 扩展图层")
        case .owmClouds:
            return .init(id: layer, title: "OWM 全球云图瓦片", unit: "%", stops: [("少云", "#64748b"), ("厚云", "#f8fafc")], sourceNote: "OpenWeatherMap 扩展图层")
        case .owmTemp:
            return .init(id: layer, title: "OWM 全球温度瓦片", unit: "°C", stops: [("冷", "#3b82f6"), ("暖", "#facc15"), ("热", "#ef4444")], sourceNote: "OpenWeatherMap 扩展图层")
        }
    }

    // MARK: - Bilinear Spatial Field Sampling

    public static func value(of point: SpatialGridPoint, for layer: WeatherMapLayerId) -> Double {
        switch layer {
        case .temperature: return point.temperature
        case .wind: return point.windSpeed
        case .pressure: return point.pressure
        case .precipitation: return point.precipitation
        case .clouds: return point.clouds
        case .humidity: return point.humidity
        case .aqi: return point.aqi ?? 0
        case .uv: return point.uv
        default: return point.temperature
        }
    }

    public static func sampleBilinear(grid: SpatialGridData, layer: WeatherMapLayerId, lat: Double, lon: Double) -> Double {
        guard grid.rows >= 2, grid.cols >= 2, grid.points.count == grid.rows * grid.cols else { return 0 }
        let latSpan = max(0.0001, grid.maxLat - grid.minLat)
        let lonSpan = max(0.0001, grid.maxLon - grid.minLon)
        let fy = max(0, min(Double(grid.rows - 1), (lat - grid.minLat) / latSpan * Double(grid.rows - 1)))
        let fx = max(0, min(Double(grid.cols - 1), (lon - grid.minLon) / lonSpan * Double(grid.cols - 1)))

        let r0 = min(grid.rows - 2, Int(floor(fy)))
        let c0 = min(grid.cols - 2, Int(floor(fx)))
        let ty = fy - Double(r0)
        let tx = fx - Double(c0)

        let v00 = value(of: grid.points[r0 * grid.cols + c0], for: layer)
        let v10 = value(of: grid.points[r0 * grid.cols + c0 + 1], for: layer)
        let v01 = value(of: grid.points[(r0 + 1) * grid.cols + c0], for: layer)
        let v11 = value(of: grid.points[(r0 + 1) * grid.cols + c0 + 1], for: layer)

        let top = v00 * (1 - tx) + v10 * tx
        let bot = v01 * (1 - tx) + v11 * tx
        return top * (1 - ty) + bot * ty
    }

    public static func sampleWindUV(grid: SpatialGridData, lat: Double, lon: Double) -> (u: Double, v: Double, speed: Double) {
        guard grid.rows >= 2, grid.cols >= 2, grid.points.count == grid.rows * grid.cols else { return (0, 0, 0) }
        let latSpan = max(0.0001, grid.maxLat - grid.minLat)
        let lonSpan = max(0.0001, grid.maxLon - grid.minLon)
        let fy = max(0, min(Double(grid.rows - 1), (lat - grid.minLat) / latSpan * Double(grid.rows - 1)))
        let fx = max(0, min(Double(grid.cols - 1), (lon - grid.minLon) / lonSpan * Double(grid.cols - 1)))
        let r0 = min(grid.rows - 2, Int(floor(fy)))
        let c0 = min(grid.cols - 2, Int(floor(fx)))
        let ty = fy - Double(r0)
        let tx = fx - Double(c0)

        let p00 = grid.points[r0 * grid.cols + c0]
        let p10 = grid.points[r0 * grid.cols + c0 + 1]
        let p01 = grid.points[(r0 + 1) * grid.cols + c0]
        let p11 = grid.points[(r0 + 1) * grid.cols + c0 + 1]

        let u = (p00.u * (1 - tx) + p10.u * tx) * (1 - ty) + (p01.u * (1 - tx) + p11.u * tx) * ty
        let v = (p00.v * (1 - tx) + p10.v * tx) * (1 - ty) + (p01.v * (1 - tx) + p11.v * tx) * ty
        return (u, v, hypot(u, v))
    }

    // MARK: - RGBA Color Sampling & Bilinear Heatmap CGImage

    public static func sampleRGBA(layer: WeatherMapLayerId, val: Double, opacity: Double = 0.72) -> (UInt8, UInt8, UInt8, UInt8) {
        let stops = colorRamps[layer] ?? colorRamps[.temperature]!
        if val <= stops[0].v {
            let c = stops[0]
            return (UInt8(c.r), UInt8(c.g), UInt8(c.b), UInt8(min(255, max(0, c.a * opacity))))
        }
        let last = stops[stops.count - 1]
        if val >= last.v {
            return (UInt8(last.r), UInt8(last.g), UInt8(last.b), UInt8(min(255, max(0, last.a * opacity))))
        }
        for i in 0..<(stops.count - 1) {
            let a = stops[i]
            let b = stops[i + 1]
            if val >= a.v && val <= b.v {
                let t = (val - a.v) / max(0.0001, b.v - a.v)
                let r = a.r + (b.r - a.r) * t
                let g = a.g + (b.g - a.g) * t
                let bl = a.b + (b.b - a.b) * t
                let al = (a.a + (b.a - a.a) * t) * opacity
                return (UInt8(r), UInt8(g), UInt8(bl), UInt8(min(255, max(0, al))))
            }
        }
        return (56, 189, 248, UInt8(140 * opacity))
    }

    public static func renderHeatmapImage(
        grid: SpatialGridData,
        layer: WeatherMapLayerId,
        width: Int = 140,
        height: Int = 140,
        opacity: Double = 0.68
    ) -> CGImage? {
        var bytes = [UInt8](repeating: 0, count: width * height * 4)
        for py in 0..<height {
            // Top of image is maxLat, bottom is minLat
            let lat = grid.maxLat - (grid.maxLat - grid.minLat) * (Double(py) / Double(max(1, height - 1)))
            for px in 0..<width {
                let lon = grid.minLon + (grid.maxLon - grid.minLon) * (Double(px) / Double(max(1, width - 1)))
                let v = sampleBilinear(grid: grid, layer: layer, lat: lat, lon: lon)
                let (r, g, b, a) = sampleRGBA(layer: layer, val: v, opacity: opacity)
                let idx = (py * width + px) * 4
                bytes[idx] = r
                bytes[idx + 1] = g
                bytes[idx + 2] = b
                bytes[idx + 3] = a
            }
        }
        let colorSpace = CGColorSpaceCreateDeviceRGB()
        guard let provider = CGDataProvider(data: Data(bytes) as CFData) else { return nil }
        return CGImage(
            width: width,
            height: height,
            bitsPerComponent: 8,
            bitsPerPixel: 32,
            bytesPerRow: width * 4,
            space: colorSpace,
            bitmapInfo: CGBitmapInfo(rawValue: CGImageAlphaInfo.last.rawValue),
            provider: provider,
            decode: nil,
            shouldInterpolate: true,
            intent: .defaultIntent
        )
    }

    // MARK: - Marching-Squares 2 hPa Isobar Extraction & H/L Centers

    public static func extractIsobars(grid: SpatialGridData, stepHpa: Double = 2.0) -> [IsobarSegment] {
        guard grid.rows >= 2, grid.cols >= 2, grid.points.count == grid.rows * grid.cols else { return [] }
        // Upsample to fine 25x25 grid for smooth contours
        let n = 25
        var field = Array(repeating: Array(repeating: 1013.25, count: n), count: n)
        var minP = Double.greatestFiniteMagnitude
        var maxP = -Double.greatestFiniteMagnitude

        for r in 0..<n {
            let lat = grid.minLat + (grid.maxLat - grid.minLat) * Double(r) / Double(n - 1)
            for c in 0..<n {
                let lon = grid.minLon + (grid.maxLon - grid.minLon) * Double(c) / Double(n - 1)
                let p = sampleBilinear(grid: grid, layer: .pressure, lat: lat, lon: lon)
                field[r][c] = p
                minP = min(minP, p)
                maxP = max(maxP, p)
            }
        }

        let startLvl = ceil(minP / stepHpa) * stepHpa
        let endLvl = floor(maxP / stepHpa) * stepHpa
        guard startLvl <= endLvl else { return [] }

        var segments: [IsobarSegment] = []
        let dLat = (grid.maxLat - grid.minLat) / Double(n - 1)
        let dLon = (grid.maxLon - grid.minLon) / Double(n - 1)

        var level = startLvl
        while level <= endLvl + 0.001 {
            for r in 0..<(n - 1) {
                for c in 0..<(n - 1) {
                    let v00 = field[r][c]
                    let v10 = field[r][c + 1]
                    let v11 = field[r + 1][c + 1]
                    let v01 = field[r + 1][c]

                    var pts: [(Double, Double)] = []
                    let lat0 = grid.minLat + Double(r) * dLat
                    let lat1 = lat0 + dLat
                    let lon0 = grid.minLon + Double(c) * dLon
                    let lon1 = lon0 + dLon

                    // Bottom edge (00 -> 10)
                    if (v00 < level) != (v10 < level) {
                        let t = (level - v00) / (v10 - v00)
                        pts.append((lat0, lon0 + t * dLon))
                    }
                    // Right edge (10 -> 11)
                    if (v10 < level) != (v11 < level) {
                        let t = (level - v10) / (v11 - v10)
                        pts.append((lat0 + t * dLat, lon1))
                    }
                    // Top edge (01 -> 11)
                    if (v01 < level) != (v11 < level) {
                        let t = (level - v01) / (v11 - v01)
                        pts.append((lat1, lon0 + t * dLon))
                    }
                    // Left edge (00 -> 01)
                    if (v00 < level) != (v01 < level) {
                        let t = (level - v00) / (v01 - v00)
                        pts.append((lat0 + t * dLat, lon0))
                    }

                    if pts.count >= 2 {
                        segments.append(IsobarSegment(
                            levelHpa: level,
                            lat1: pts[0].0, lon1: pts[0].1,
                            lat2: pts[1].0, lon2: pts[1].1
                        ))
                    }
                }
            }
            level += stepHpa
        }
        return segments
    }

    public static func findPressureCenters(grid: SpatialGridData) -> [PressureCenter] {
        guard !grid.points.isEmpty else { return [] }
        var high = grid.points[0]
        var low = grid.points[0]
        for pt in grid.points {
            if pt.pressure > high.pressure { high = pt }
            if pt.pressure < low.pressure { low = pt }
        }
        guard high.pressure - low.pressure >= 1.2 else { return [] }
        return [
            PressureCenter(isHigh: true, lat: high.lat, lon: high.lon, pressureHpa: high.pressure),
            PressureCenter(isHigh: false, lat: low.lat, lon: low.lon, pressureHpa: low.pressure)
        ]
    }
}
