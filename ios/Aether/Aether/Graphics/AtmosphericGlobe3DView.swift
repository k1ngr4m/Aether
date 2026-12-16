import SwiftUI
import SceneKit

/// Pure Native SceneKit + Metal Shader 3D Atmospheric Terminator Globe:
/// - Offline procedural high-res Day & Night Earth textures with bathymetry, continents, graticules & night city lights
/// - Real-time UTC solar declination & subsolar terminator shader + Fresnel atmospheric rim glow
/// - Vertical 1000 / 850 / 500 / 200 hPa pressure-level sounding rings over active coordinates
/// - Inertia drag, pinch zoom, and tap raycast coordinate picker
public struct AtmosphericGlobe3DView: UIViewRepresentable {
    public let latitude: Double
    public let longitude: Double
    public let locationName: String
    public let pressureProfile: [PressureLevelPoint]?
    public let onPickCoordinate: (Double, Double) -> Void

    public init(
        latitude: Double,
        longitude: Double,
        locationName: String,
        pressureProfile: [PressureLevelPoint]? = nil,
        onPickCoordinate: @escaping (Double, Double) -> Void
    ) {
        self.latitude = latitude
        self.longitude = longitude
        self.locationName = locationName
        self.pressureProfile = pressureProfile
        self.onPickCoordinate = onPickCoordinate
    }

    public func makeCoordinator() -> Coordinator {
        Coordinator(onPickCoordinate: onPickCoordinate)
    }

    public func makeUIView(context: Context) -> SCNView {
        let view = SCNView()
        view.backgroundColor = .clear
        view.antialiasingMode = .multisampling4X
        view.allowsCameraControl = true
        view.autoenablesDefaultLighting = false
        view.defaultCameraController.interactionMode = .orbitTurntable
        view.defaultCameraController.inertiaEnabled = true
        view.defaultCameraController.maximumVerticalAngle = 82
        view.defaultCameraController.minimumVerticalAngle = -82

        let scene = SCNScene()
        view.scene = scene

        // Camera
        let cameraNode = SCNNode()
        cameraNode.camera = SCNCamera()
        cameraNode.camera?.fieldOfView = 38
        cameraNode.camera?.zNear = 0.1
        cameraNode.camera?.zFar = 100
        cameraNode.position = Self.cameraPosition(forLat: latitude, lon: longitude, distance: 3.45)
        cameraNode.look(at: SCNVector3Zero)
        scene.rootNode.addChildNode(cameraNode)
        view.pointOfView = cameraNode

        // Subtle starfield background spheres
        let starsNode = Self.makeStarfieldNode()
        scene.rootNode.addChildNode(starsNode)

        // Earth Sphere with Procedural Day/Night Maps + Terminator Shader
        let earthGeo = SCNSphere(radius: 1.0)
        earthGeo.segmentCount = 96
        let (dayImg, nightImg) = Self.generateProceduralEarthTextures()
        let earthMat = SCNMaterial()
        earthMat.diffuse.contents = dayImg
        earthMat.emission.contents = nightImg
        earthMat.specular.contents = UIColor(red: 0.25, green: 0.55, blue: 0.85, alpha: 0.45)
        earthMat.shininess = 0.18
        earthMat.lightingModel = .blinn

        let sunDir = Self.computeSubsolarVector()
        earthMat.setValue(NSValue(scnVector3: sunDir), forKey: "sunDirection")
        earthMat.shaderModifiers = [
            .fragment: """
            uniform vec3 sunDirection;
            vec3 worldN = normalize((u_inverseViewTransform * vec4(_surface.normal, 0.0)).xyz);
            float ndl = dot(worldN, normalize(sunDirection));
            float dayMask = smoothstep(-0.14, 0.18, ndl);
            float twilight = exp(-pow(ndl * 6.5, 2.0)) * 0.45;
            vec3 dayCol = _surface.diffuse.rgb * (0.45 + 0.72 * max(ndl, 0.0));
            vec3 nightCol = _surface.emission.rgb * 1.35;
            vec3 rimColor = vec3(0.22, 0.74, 0.97);
            float fresnel = pow(1.0 - max(dot(normalize(_surface.normal), normalize(_surface.view)), 0.0), 3.0);
            vec3 combined = mix(nightCol, dayCol, dayMask)
                + vec3(0.98, 0.52, 0.22) * twilight
                + rimColor * fresnel * (0.28 + 0.35 * dayMask);
            _output.color = vec4(combined, 1.0);
            """
        ]
        earthGeo.materials = [earthMat]

        let earthNode = SCNNode(geometry: earthGeo)
        earthNode.name = "AetherEarth"
        scene.rootNode.addChildNode(earthNode)

        // Outer Atmospheric Fresnel Halo Shell
        let atmoGeo = SCNSphere(radius: 1.045)
        atmoGeo.segmentCount = 64
        let atmoMat = SCNMaterial()
        atmoMat.diffuse.contents = UIColor(red: 0.22, green: 0.74, blue: 0.97, alpha: 0.24)
        atmoMat.isDoubleSided = false
        atmoMat.blendMode = .add
        atmoMat.writesToDepthBuffer = false
        atmoMat.lightingModel = .constant
        atmoMat.shaderModifiers = [
            .fragment: """
            float rim = pow(1.0 - max(dot(normalize(_surface.normal), normalize(_surface.view)), 0.0), 2.8);
            _output.color = vec4(0.22, 0.74, 0.97, rim * 0.55);
            """
        ]
        atmoGeo.materials = [atmoMat]
        scene.rootNode.addChildNode(SCNNode(geometry: atmoGeo))

        // Global Jet Stream Equatorial / Mid-Latitude Ribbons
        for latBand in [35.0, -35.0] {
            let ring = SCNTorus(ringRadius: CGFloat(cos(latBand * .pi / 180.0) * 1.035), pipeRadius: 0.0028)
            let mat = SCNMaterial()
            mat.diffuse.contents = UIColor(red: 0.22, green: 0.74, blue: 0.97, alpha: 0.35)
            mat.lightingModel = .constant
            ring.materials = [mat]
            let n = SCNNode(geometry: ring)
            n.position = SCNVector3(0, Float(sin(latBand * .pi / 180.0) * 1.035), 0)
            scene.rootNode.addChildNode(n)
        }

        // Dynamic Marker Anchor Group
        let markerGroup = SCNNode()
        markerGroup.name = "AnchorMarkerGroup"
        scene.rootNode.addChildNode(markerGroup)
        context.coordinator.earthNode = earthNode
        context.coordinator.markerGroup = markerGroup
        context.coordinator.scnView = view

        Self.updateMarkerGroup(markerGroup, lat: latitude, lon: longitude, profile: pressureProfile)

        // Tap gesture for raycast coordinate picking
        let tap = UITapGestureRecognizer(target: context.coordinator, action: #selector(Coordinator.handleTap(_:)))
        view.addGestureRecognizer(tap)

        return view
    }

    public func updateUIView(_ uiView: SCNView, context: Context) {
        context.coordinator.onPickCoordinate = onPickCoordinate
        if let group = context.coordinator.markerGroup {
            Self.updateMarkerGroup(group, lat: latitude, lon: longitude, profile: pressureProfile)
        }
        if context.coordinator.lastLat != latitude || context.coordinator.lastLon != longitude {
            context.coordinator.lastLat = latitude
            context.coordinator.lastLon = longitude
            if let cam = uiView.pointOfView {
                let targetPos = Self.cameraPosition(forLat: latitude, lon: longitude, distance: 3.45)
                SCNTransaction.begin()
                SCNTransaction.animationDuration = 0.65
                cam.position = targetPos
                cam.look(at: SCNVector3Zero)
                SCNTransaction.commit()
            }
        }
    }

    // MARK: - Coordinate Math

    private static func latLonToVec3(lat: Double, lon: Double, radius: Double) -> SCNVector3 {
        let phi = (90.0 - lat) * .pi / 180.0
        let theta = (lon + 180.0) * .pi / 180.0
        // SceneKit UV sphere standard orientation matches (-sin(phi)*cos(theta), cos(phi), sin(phi)*sin(theta))
        let x = -radius * sin(phi) * cos(theta)
        let y = radius * cos(phi)
        let z = radius * sin(phi) * sin(theta)
        return SCNVector3(Float(x), Float(y), Float(z))
    }

    private static func vec3ToLatLon(_ v: SCNVector3) -> (lat: Double, lon: Double) {
        let len = max(0.0001, sqrt(Double(v.x * v.x + v.y * v.y + v.z * v.z)))
        let nx = Double(v.x) / len
        let ny = max(-1.0, min(1.0, Double(v.y) / len))
        let nz = Double(v.z) / len
        let lat = 90.0 - acos(ny) * 180.0 / .pi
        let theta = atan2(nz, -nx)
        var lon = theta * 180.0 / .pi - 180.0
        if lon < -180 { lon += 360 }
        if lon > 180 { lon -= 360 }
        return ((lat * 10000).rounded() / 10000, (lon * 10000).rounded() / 10000)
    }

    private static func cameraPosition(forLat lat: Double, lon: Double, distance: Double) -> SCNVector3 {
        latLonToVec3(lat: max(-65, min(65, lat * 0.75)), lon: lon, radius: distance)
    }

    private static func computeSubsolarVector() -> SCNVector3 {
        let now = Date()
        var cal = Calendar(identifier: .gregorian)
        cal.timeZone = TimeZone(secondsFromGMT: 0)!
        let dayOfYear = Double(cal.ordinality(of: .day, in: .year, for: now) ?? 172)
        let decDeg = -23.44 * cos(2.0 * .pi / 365.0 * (dayOfYear + 10.0))
        let comps = cal.dateComponents([.hour, .minute], from: now)
        let utcHours = Double(comps.hour ?? 12) + Double(comps.minute ?? 0) / 60.0
        let subsolarLon = (12.0 - utcHours) * 15.0
        return latLonToVec3(lat: decDeg, lon: subsolarLon, radius: 1.0)
    }

    // MARK: - Vertical Pressure-Level Sounding Rings & Beacon

    private static func updateMarkerGroup(_ group: SCNNode, lat: Double, lon: Double, profile: [PressureLevelPoint]?) {
        group.childNodes.forEach { $0.removeFromParentNode() }

        let surfacePos = latLonToVec3(lat: lat, lon: lon, radius: 1.012)
        let normal = SCNVector3(surfacePos.x, surfacePos.y, surfacePos.z)

        // Glowing surface beacon
        let dot = SCNSphere(radius: 0.022)
        let dotMat = SCNMaterial()
        dotMat.diffuse.contents = UIColor(red: 0.22, green: 0.74, blue: 0.97, alpha: 1.0)
        dotMat.emission.contents = UIColor(red: 0.45, green: 0.88, blue: 1.0, alpha: 1.0)
        dot.materials = [dotMat]
        let dotNode = SCNNode(geometry: dot)
        dotNode.position = surfacePos
        group.addChildNode(dotNode)

        // Vertical sounding spire + 1000 / 850 / 500 / 200 hPa altitude rings
        let levels = [1000, 850, 500, 200]
        let colors: [UIColor] = [
            UIColor(red: 0.22, green: 0.74, blue: 0.97, alpha: 0.85),
            UIColor(red: 0.20, green: 0.83, blue: 0.60, alpha: 0.85),
            UIColor(red: 0.98, green: 0.80, blue: 0.08, alpha: 0.85),
            UIColor(red: 0.75, green: 0.52, blue: 0.99, alpha: 0.90)
        ]

        let pillarHolder = SCNNode()
        pillarHolder.position = surfacePos
        // Align +Y axis of pillarHolder along surface outward normal
        let up = SCNVector3(0, 1, 0)
        let len = sqrt(normal.x * normal.x + normal.y * normal.y + normal.z * normal.z)
        let nVec = SCNVector3(normal.x / len, normal.y / len, normal.z / len)
        let cross = SCNVector3(
            up.y * nVec.z - up.z * nVec.y,
            up.z * nVec.x - up.x * nVec.z,
            up.x * nVec.y - up.y * nVec.x
        )
        let dotVal = max(-1.0, min(1.0, up.x * nVec.x + up.y * nVec.y + up.z * nVec.z))
        let angle = acos(dotVal)
        let crossLen = sqrt(cross.x * cross.x + cross.y * cross.y + cross.z * cross.z)
        if crossLen > 0.0001 {
            pillarHolder.rotation = SCNVector4(cross.x / crossLen, cross.y / crossLen, cross.z / crossLen, angle)
        } else if dotVal < 0 {
            pillarHolder.rotation = SCNVector4(1, 0, 0, Float.pi)
        }

        let spire = SCNCylinder(radius: 0.0035, height: 0.26)
        let spireMat = SCNMaterial()
        spireMat.diffuse.contents = UIColor(red: 0.56, green: 0.85, blue: 1.0, alpha: 0.65)
        spireMat.lightingModel = .constant
        spire.materials = [spireMat]
        let spireNode = SCNNode(geometry: spire)
        spireNode.position = SCNVector3(0, 0.13, 0)
        pillarHolder.addChildNode(spireNode)

        for (i, lvl) in levels.enumerated() {
            let h = Float(0.04 + Double(i) * 0.068)
            let wind = profile?.first(where: { $0.levelHpa == lvl })?.windSpeed ?? Double(20 + i * 25)
            let radius = CGFloat(0.032 + min(0.055, wind * 0.0006))
            let ring = SCNTorus(ringRadius: radius, pipeRadius: 0.0035)
            let rMat = SCNMaterial()
            rMat.diffuse.contents = colors[i]
            rMat.lightingModel = .constant
            ring.materials = [rMat]
            let rNode = SCNNode(geometry: ring)
            rNode.position = SCNVector3(0, h, 0)
            pillarHolder.addChildNode(rNode)
        }

        group.addChildNode(pillarHolder)
    }

    // MARK: - Starfield & Procedural Day/Night Earth Texture Generator

    private static func makeStarfieldNode() -> SCNNode {
        let parent = SCNNode()
        for i in 0..<80 {
            let a = Double(i) * 2.39996
            let y = 1.0 - (Double(i) / 79.0) * 2.0
            let r = sqrt(max(0, 1.0 - y * y))
            let dist = 12.0 + Double(i % 5) * 2.0
            let star = SCNSphere(radius: 0.03)
            let mat = SCNMaterial()
            mat.diffuse.contents = UIColor(white: 0.9, alpha: 0.65)
            mat.lightingModel = .constant
            star.materials = [mat]
            let node = SCNNode(geometry: star)
            node.position = SCNVector3(Float(cos(a) * r * dist), Float(y * dist), Float(sin(a) * r * dist))
            parent.addChildNode(node)
        }
        return parent
    }

    private static func generateProceduralEarthTextures() -> (UIImage, UIImage) {
        let size = CGSize(width: 1024, height: 512)
        let continents: [[(Double, Double)]] = [
            [(70, 28), (68, 60), (73, 105), (70, 145), (66, 172), (58, 162), (52, 141),
             (40, 129), (35, 121), (22, 114), (10, 106), (1, 103), (8, 98), (21, 90),
             (8, 77), (24, 67), (26, 56), (13, 44), (30, 34), (37, 27), (41, 29),
             (44, 14), (36, -6), (43, -9), (48, -4), (54, 8), (60, 5), (70, 20)],
            [(44, 145), (41, 141), (35, 140), (31, 130), (34, 131), (39, 140)],
            [(58, -5), (58, -2), (51, 1), (50, -5), (54, -4)],
            [(5, 95), (-6, 106), (-8, 116), (-6, 115), (1, 104)],
            [(6, 116), (1, 118), (-3, 115), (1, 109)],
            [(-1, 131), (-9, 147), (-6, 147), (-2, 138)],
            [(35, -6), (37, 10), (32, 24), (31, 32), (12, 44), (11, 51), (-1, 41),
             (-15, 40), (-26, 33), (-34, 20), (-29, 16), (-17, 12), (-5, 12), (5, 9),
             (5, -8), (15, -17), (28, -13)],
            [(-12, 49), (-25, 47), (-25, 44), (-15, 46)],
            [(70, -162), (71, -125), (68, -95), (60, -64), (47, -53), (41, -70),
             (30, -81), (25, -81), (29, -90), (21, -97), (15, -88), (8, -78),
             (15, -93), (23, -106), (32, -117), (48, -125), (60, -148), (64, -166)],
            [(82, -32), (76, -18), (60, -44), (68, -54), (78, -68)],
            [(11, -74), (10, -62), (0, -50), (-6, -35), (-23, -43), (-35, -54),
             (-54, -68), (-52, -75), (-38, -73), (-18, -71), (-5, -81), (5, -77)],
            [(-12, 131), (-12, 142), (-25, 153), (-38, 149), (-35, 136), (-34, 115),
             (-22, 114), (-15, 124)],
            [(-35, 173), (-41, 176), (-46, 167), (-41, 172)],
            [(-72, -180), (-68, -60), (-70, 0), (-67, 70), (-71, 150), (-74, 180), (-89, 180), (-89, -180)]
        ]

        let cities: [(Double, Double)] = [
            (39.9, 116.4), (31.2, 121.5), (22.5, 114.1), (35.7, 139.7), (37.5, 127.0),
            (1.35, 103.8), (28.6, 77.2), (19.0, 72.8), (51.5, -0.1), (48.8, 2.3),
            (52.5, 13.4), (55.7, 37.6), (40.7, -74.0), (34.0, -118.2), (37.8, -122.4),
            (-23.5, -46.6), (-33.9, 151.2), (30.0, 31.2), (25.2, 55.3), (41.0, 29.0)
        ]

        func toPt(_ lat: Double, _ lon: Double) -> CGPoint {
            CGPoint(x: ((lon + 180.0) / 360.0) * size.width, y: ((90.0 - lat) / 180.0) * size.height)
        }

        let dayRenderer = UIGraphicsImageRenderer(size: size)
        let dayImg = dayRenderer.image { ctx in
            let cg = ctx.cgContext
            let grad = CGGradient(
                colorsSpace: CGColorSpaceCreateDeviceRGB(),
                colors: [
                    UIColor(red: 0.09, green: 0.25, blue: 0.42, alpha: 1).cgColor,
                    UIColor(red: 0.06, green: 0.20, blue: 0.36, alpha: 1).cgColor,
                    UIColor(red: 0.07, green: 0.24, blue: 0.44, alpha: 1).cgColor,
                    UIColor(red: 0.09, green: 0.27, blue: 0.45, alpha: 1).cgColor
                ] as CFArray,
                locations: [0, 0.25, 0.55, 1.0]
            )!
            cg.drawLinearGradient(grad, start: .zero, end: CGPoint(x: 0, y: size.height), options: [])

            // Graticule
            cg.setStrokeColor(UIColor(red: 0.56, green: 0.82, blue: 0.98, alpha: 0.12).cgColor)
            cg.setLineWidth(0.7)
            for lat in stride(from: -60.0, through: 60.0, by: 30.0) {
                let y = ((90.0 - lat) / 180.0) * size.height
                cg.move(to: CGPoint(x: 0, y: y)); cg.addLine(to: CGPoint(x: size.width, y: y))
            }
            for lon in stride(from: -150.0, through: 150.0, by: 30.0) {
                let x = ((lon + 180.0) / 360.0) * size.width
                cg.move(to: CGPoint(x: x, y: 0)); cg.addLine(to: CGPoint(x: x, y: size.height))
            }
            cg.strokePath()

            // Landmasses
            cg.setFillColor(UIColor(red: 0.15, green: 0.36, blue: 0.53, alpha: 1).cgColor)
            cg.setStrokeColor(UIColor(red: 0.49, green: 0.83, blue: 0.99, alpha: 0.82).cgColor)
            cg.setLineWidth(1.4)
            for poly in continents {
                cg.beginPath()
                for (i, c) in poly.enumerated() {
                    let p = toPt(c.0, c.1)
                    if i == 0 { cg.move(to: p) } else { cg.addLine(to: p) }
                }
                cg.closePath()
                cg.drawPath(using: .fillStroke)
            }
        }

        let nightRenderer = UIGraphicsImageRenderer(size: size)
        let nightImg = nightRenderer.image { ctx in
            let cg = ctx.cgContext
            cg.setFillColor(UIColor(red: 0.02, green: 0.047, blue: 0.106, alpha: 1).cgColor)
            cg.fill(CGRect(origin: .zero, size: size))

            cg.setFillColor(UIColor(red: 0.05, green: 0.106, blue: 0.20, alpha: 1).cgColor)
            cg.setStrokeColor(UIColor(red: 0.22, green: 0.74, blue: 0.97, alpha: 0.34).cgColor)
            cg.setLineWidth(1.1)
            for poly in continents {
                cg.beginPath()
                for (i, c) in poly.enumerated() {
                    let p = toPt(c.0, c.1)
                    if i == 0 { cg.move(to: p) } else { cg.addLine(to: p) }
                }
                cg.closePath()
                cg.drawPath(using: .fillStroke)
            }

            // Glowing golden city light clusters on night side
            for (lat, lon) in cities {
                let p = toPt(lat, lon)
                let glow = CGRect(x: p.x - 8, y: p.y - 8, width: 16, height: 16)
                cg.setFillColor(UIColor(red: 1.0, green: 0.76, blue: 0.32, alpha: 0.28).cgColor)
                cg.fillEllipse(in: glow)
                let core = CGRect(x: p.x - 2.2, y: p.y - 2.2, width: 4.4, height: 4.4)
                cg.setFillColor(UIColor(red: 1.0, green: 0.91, blue: 0.62, alpha: 0.95).cgColor)
                cg.fillEllipse(in: core)
            }
        }

        return (dayImg, nightImg)
    }

    // MARK: - Coordinator

    public final class Coordinator: NSObject {
        public var onPickCoordinate: (Double, Double) -> Void
        weak var earthNode: SCNNode?
        weak var markerGroup: SCNNode?
        weak var scnView: SCNView?
        var lastLat: Double = .nan
        var lastLon: Double = .nan

        init(onPickCoordinate: @escaping (Double, Double) -> Void) {
            self.onPickCoordinate = onPickCoordinate
        }

        @objc func handleTap(_ gesture: UITapGestureRecognizer) {
            guard let view = scnView else { return }
            let loc = gesture.location(in: view)
            let hits = view.hitTest(loc, options: [.searchMode: SCNHitTestSearchMode.closest.rawValue])
            if let hit = hits.first(where: { $0.node.name == "AetherEarth" }) {
                let coord = AtmosphericGlobe3DView.vec3ToLatLon(hit.localCoordinates)
                HapticsEngine.impact(.rigid)
                onPickCoordinate(coord.lat, coord.lon)
            }
        }
    }
}
