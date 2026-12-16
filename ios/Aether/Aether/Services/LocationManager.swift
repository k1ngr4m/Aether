import Foundation
import CoreLocation

@MainActor
public final class LocationManager: NSObject, CLLocationManagerDelegate {
    private let manager = CLLocationManager()
    private var continuation: CheckedContinuation<CLLocationCoordinate2D, Error>?

    public enum LocationError: LocalizedError {
        case denied
        case timeout
        case unavailable

        public var errorDescription: String? {
            switch self {
            case .denied: return "未获得定位权限，请在系统设置中允许 Aether 使用位置，或在搜索栏输入城市/经纬度"
            case .timeout: return "定位请求超时，请检查定位服务或直接地图选点"
            case .unavailable: return "当前设备暂无法获取 GPS 坐标"
            }
        }
    }

    public override init() {
        super.init()
        manager.delegate = self
        manager.desiredAccuracy = kCLLocationAccuracyHundredMeters
    }

    public func requestCurrentCoordinate() async throws -> CLLocationCoordinate2D {
        let status = manager.authorizationStatus
        if status == .denied || status == .restricted {
            throw LocationError.denied
        }

        return try await withCheckedThrowingContinuation { cont in
            self.continuation = cont
            if status == .notDetermined {
                manager.requestWhenInUseAuthorization()
            } else {
                manager.requestLocation()
            }

            Task { @MainActor [weak self] in
                try? await Task.sleep(nanoseconds: 8_000_000_000)
                if let pending = self?.continuation {
                    self?.continuation = nil
                    pending.resume(throwing: LocationError.timeout)
                }
            }
        }
    }

    public nonisolated func locationManagerDidChangeAuthorization(_ manager: CLLocationManager) {
        Task { @MainActor in
            guard self.continuation != nil else { return }
            switch manager.authorizationStatus {
            case .authorizedWhenInUse, .authorizedAlways:
                manager.requestLocation()
            case .denied, .restricted:
                let c = self.continuation
                self.continuation = nil
                c?.resume(throwing: LocationError.denied)
            default:
                break
            }
        }
    }

    public nonisolated func locationManager(_ manager: CLLocationManager, didUpdateLocations locations: [CLLocation]) {
        Task { @MainActor in
            guard let c = self.continuation else { return }
            self.continuation = nil
            if let coord = locations.last?.coordinate {
                c.resume(returning: coord)
            } else {
                c.resume(throwing: LocationError.unavailable)
            }
        }
    }

    public nonisolated func locationManager(_ manager: CLLocationManager, didFailWithError error: Error) {
        Task { @MainActor in
            guard let c = self.continuation else { return }
            self.continuation = nil
            c.resume(throwing: LocationError.unavailable)
        }
    }
}
