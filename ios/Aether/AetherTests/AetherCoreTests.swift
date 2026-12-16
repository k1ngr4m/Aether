import XCTest
@testable import Aether

final class AetherCoreTests: XCTestCase {

    // MARK: - Coordinate Parsing

    func testCoordinateParsingVariants() {
        let c1 = WeatherMeta.parseCoordinatesInput("39.9042, 116.4074")
        XCTAssertNotNil(c1)
        XCTAssertEqual(c1!.lat, 39.9042, accuracy: 0.0001)
        XCTAssertEqual(c1!.lon, 116.4074, accuracy: 0.0001)

        let c2 = WeatherMeta.parseCoordinatesInput("18.185°N, 109.642°E")
        XCTAssertNotNil(c2)
        XCTAssertEqual(c2!.lat, 18.185, accuracy: 0.0001)
        XCTAssertEqual(c2!.lon, 109.642, accuracy: 0.0001)

        let c3 = WeatherMeta.parseCoordinatesInput("33.8688°S，151.2093°W")
        XCTAssertNotNil(c3)
        XCTAssertEqual(c3!.lat, -33.8688, accuracy: 0.0001)
        XCTAssertEqual(c3!.lon, -151.2093, accuracy: 0.0001)

        XCTAssertNil(WeatherMeta.parseCoordinatesInput("95.0, 116.4"))
        XCTAssertNil(WeatherMeta.parseCoordinatesInput("北京"))
    }

    // MARK: - Units & Scales

    func testUnitConversions() {
        XCTAssertEqual(WeatherMeta.formatTemp(0, unit: .fahrenheit, decimals: 1), "32.0°")
        XCTAssertEqual(WeatherMeta.formatTemp(25.0, unit: .celsius, decimals: 1), "25.0°")
        XCTAssertEqual(WeatherMeta.formatWind(36.0, unit: .ms), "10.0 m/s")
        XCTAssertEqual(WeatherMeta.formatPressure(1013.2, unit: .hPa), "1013.2 hPa")
        XCTAssertEqual(WeatherMeta.formatPrecip(25.4, unit: .inch), "1.00 in")
    }

    func testWmoAndQWeatherCodeMapping() {
        XCTAssertEqual(WeatherMeta.qweatherCodeToWmo("100"), 0)
        XCTAssertEqual(WeatherMeta.qweatherCodeToWmo("302"), 95)
        XCTAssertEqual(WeatherMeta.qweatherCodeToWmo("402"), 75)
        XCTAssertTrue(WeatherMeta.isQWeatherNightCode("150"))
        XCTAssertFalse(WeatherMeta.isQWeatherNightCode("100"))

        let nightClear = WeatherMeta.wmoMeta(code: 0, isDay: 0)
        XCTAssertEqual(nightClear.scene, .clearNight)
        XCTAssertEqual(nightClear.sfSymbol, "moon.stars.fill")
    }

    // MARK: - QWeather Host & Auth Helpers

    func testQWeatherConfigAndAuthHeaders() {
        let apiCfg = QWeatherConfig(apiKey: "my_api_key_123", apiHost: "abc.re.qweatherapi.com/")
        XCTAssertTrue(apiCfg.isConfigured)
        XCTAssertEqual(apiCfg.normalizedHost, "https://abc.re.qweatherapi.com")
        XCTAssertFalse(apiCfg.isJwt)
        let h1 = QWeatherService.authHeader(for: apiCfg)
        XCTAssertEqual(h1.field, "X-QW-Api-Key")
        XCTAssertEqual(h1.value, "my_api_key_123")

        let jwtCfg = QWeatherConfig(apiKey: "eyJhbGciOiJFZERTQSJ9.eyJzdWIiOiIxMjMifQ.sigXYZ", apiHost: "https://xyz.qweatherapi.com")
        XCTAssertTrue(jwtCfg.isJwt)
        let h2 = QWeatherService.authHeader(for: jwtCfg)
        XCTAssertEqual(h2.field, "Authorization")
        XCTAssertTrue(h2.value.hasPrefix("Bearer "))

        XCTAssertEqual(QWeatherService.fmtCoord(39.9042), "39.9")
        XCTAssertEqual(QWeatherService.fmtLonLat(lon: 116.4074, lat: 39.9042), "116.41,39.9")
    }

    // MARK: - Spatial Weather Field & Marching Squares Isobars

    func testBilinearInterpolationAndIsobarExtraction() {
        var points: [SpatialGridPoint] = []
        let rows = 5, cols = 5
        for r in 0..<rows {
            for c in 0..<cols {
                let lat = 30.0 + Double(r) * 2.0
                let lon = 110.0 + Double(c) * 2.0
                let pressure = 1004.0 + Double(r) * 2.5 + Double(c) * 1.5
                points.append(SpatialGridPoint(
                    lat: lat, lon: lon, row: r, col: c,
                    temperature: 10.0 + Double(r) * 2.0,
                    windSpeed: 15.0, windDir: 180.0, u: 0.0, v: 15.0,
                    pressure: pressure, precipitation: 0, clouds: 20, humidity: 50,
                    uv: 3, aqi: 40, weatherCode: 0
                ))
            }
        }
        let grid = SpatialGridData(
            rows: rows, cols: cols, minLat: 30, maxLat: 38, minLon: 110, maxLon: 118,
            points: points, fetchedAt: Date()
        )

        let midTemp = WeatherFieldEngine.sampleBilinear(grid: grid, layer: .temperature, lat: 34.0, lon: 114.0)
        XCTAssertEqual(midTemp, 14.0, accuracy: 0.01)

        let isobars = WeatherFieldEngine.extractIsobars(grid: grid, stepHpa: 2.0)
        XCTAssertFalse(isobars.isEmpty, "Marching-Squares should produce 2 hPa isobar segments across gradient")

        let centers = WeatherFieldEngine.findPressureCenters(grid: grid)
        XCTAssertEqual(centers.count, 2)
        XCTAssertTrue(centers.contains(where: { $0.isHigh }))
        XCTAssertTrue(centers.contains(where: { !$0.isHigh }))

        let img = WeatherFieldEngine.renderHeatmapImage(grid: grid, layer: .temperature, width: 32, height: 32)
        XCTAssertNotNil(img)
    }
}
