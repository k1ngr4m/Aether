import SwiftUI

public struct ApiSettingsSheet: View {
    @Bindable public var store: ObservatoryStore
    @Environment(\.dismiss) private var dismiss

    @State private var qwHost: String
    @State private var qwKey: String
    @State private var owmKey: String
    @State private var mapboxKey: String
    @State private var waqiKey: String

    @State private var testingQw = false
    @State private var testResult: (ok: Bool, message: String)? = nil

    public init(store: ObservatoryStore) {
        self.store = store
        self._qwHost = State(initialValue: store.apiKeys.qweatherHost)
        self._qwKey = State(initialValue: store.apiKeys.qweather)
        self._owmKey = State(initialValue: store.apiKeys.openWeatherMap)
        self._mapboxKey = State(initialValue: store.apiKeys.mapbox)
        self._waqiKey = State(initialValue: store.apiKeys.waqi)
    }

    public var body: some View {
        NavigationStack {
            ZStack {
                AetherTheme.abyss.ignoresSafeArea()

                Form {
                    // Section 1: Dual-Engine Quick Selector
                    Section {
                        Button {
                            store.changeModel(.qweather)
                        } label: {
                            HStack {
                                Circle().fill(AetherTheme.qweatherAccent).frame(width: 9, height: 9)
                                VStack(alignment: .leading, spacing: 2) {
                                    Text("和风气象 QWeather 全站模式")
                                        .font(.system(size: 14, weight: .semibold))
                                        .foregroundStyle(.white)
                                    Text("8 大免费服务 · 零 Open-Meteo 请求")
                                        .font(.system(size: 11))
                                        .foregroundStyle(Color.white.opacity(0.58))
                                }
                                Spacer()
                                if store.isQWeatherMode {
                                    Image(systemName: "checkmark.circle.fill").foregroundStyle(AetherTheme.qweatherAccent)
                                }
                            }
                        }
                        .listRowBackground(store.isQWeatherMode ? AetherTheme.qweatherAccent.opacity(0.16) : Color.white.opacity(0.055))

                        Picker("Open-Meteo 数值模式", selection: Binding(
                            get: { store.isQWeatherMode ? .bestMatch : store.forecastModel },
                            set: { store.changeModel($0) }
                        )) {
                            ForEach(WeatherMeta.openMeteoModels) { m in
                                Text("\(m.name) (\(m.resolution))").tag(m.id)
                            }
                        }
                        .listRowBackground(Color.white.opacity(0.055))
                    } header: {
                        Text("气象数据引擎与模式切换")
                    }

                    // Section 2: QWeather Keychain Credentials + Connection Test
                    Section {
                        VStack(alignment: .leading, spacing: 4) {
                            Text("专属 API Host（如 xxx.re.qweatherapi.com）")
                                .font(.system(size: 11))
                                .foregroundStyle(Color.white.opacity(0.6))
                            TextField("abc123.re.qweatherapi.com", text: $qwHost)
                                .textInputAutocapitalization(.never)
                                .autocorrectionDisabled()
                                .font(.system(size: 13, design: .monospaced))
                        }
                        .listRowBackground(Color.white.opacity(0.055))

                        VStack(alignment: .leading, spacing: 4) {
                            Text("API Key 或 Ed25519 JWT 凭据")
                                .font(.system(size: 11))
                                .foregroundStyle(Color.white.opacity(0.6))
                            SecureField("输入 X-QW-Api-Key 或 Bearer JWT", text: $qwKey)
                                .textInputAutocapitalization(.never)
                                .autocorrectionDisabled()
                                .font(.system(size: 13, design: .monospaced))
                        }
                        .listRowBackground(Color.white.opacity(0.055))

                        HStack(spacing: 10) {
                            Button {
                                runConnectionTest()
                            } label: {
                                HStack(spacing: 6) {
                                    if testingQw {
                                        ProgressView().scaleEffect(0.8).tint(AetherTheme.qweatherAccent)
                                    } else {
                                        Image(systemName: "antenna.radiowaves.left.and.right")
                                    }
                                    Text("连通性自检")
                                        .font(.system(size: 12.5, weight: .semibold))
                                }
                                .foregroundStyle(AetherTheme.qweatherAccent)
                            }
                            .disabled(testingQw)

                            Spacer()

                            if !qwHost.isEmpty || !qwKey.isEmpty {
                                Button("清空和风配置", role: .destructive) {
                                    qwHost = ""
                                    qwKey = ""
                                    testResult = nil
                                }
                                .font(.system(size: 12))
                            }
                        }
                        .listRowBackground(Color.white.opacity(0.055))

                        if let res = testResult {
                            Text(res.message)
                                .font(.system(size: 11.5))
                                .foregroundStyle(res.ok ? AetherTheme.qweatherAccent : AetherTheme.roseAccent)
                                .listRowBackground(Color.white.opacity(0.04))
                        }
                    } header: {
                        Text("和风天气 QWeather 凭据（iOS Keychain 加密存储）")
                    } footer: {
                        Text("配置有效的专属 API Host 与 Key 后保存，将自动切换为和风全站模式；清空后平滑切回零 Key Open-Meteo 模式。")
                    }

                    // Section 3: Optional Third-Party Extensions
                    Section("可选三方地图与监测站扩展") {
                        TextField("OpenWeatherMap Key（解锁 OWM 全球瓦片）", text: $owmKey)
                            .textInputAutocapitalization(.never)
                            .autocorrectionDisabled()
                            .font(.system(size: 12.5, design: .monospaced))
                            .listRowBackground(Color.white.opacity(0.055))

                        TextField("Mapbox Public Token（可选扩展）", text: $mapboxKey)
                            .textInputAutocapitalization(.never)
                            .autocorrectionDisabled()
                            .font(.system(size: 12.5, design: .monospaced))
                            .listRowBackground(Color.white.opacity(0.055))

                        TextField("WAQI Token（可选扩展）", text: $waqiKey)
                            .textInputAutocapitalization(.never)
                            .autocorrectionDisabled()
                            .font(.system(size: 12.5, design: .monospaced))
                            .listRowBackground(Color.white.opacity(0.055))
                    }

                    // Section 4: Unit Preferences
                    Section("气象度量单位") {
                        Picker("温度单位", selection: Binding(
                            get: { store.units.temp },
                            set: { var u = store.units; u.temp = $0; store.updateUnits(u) }
                        )) {
                            Text("摄氏度 (°C)").tag(TempUnit.celsius)
                            Text("华氏度 (°F)").tag(TempUnit.fahrenheit)
                        }
                        .listRowBackground(Color.white.opacity(0.055))

                        Picker("风速单位", selection: Binding(
                            get: { store.units.wind },
                            set: { var u = store.units; u.wind = $0; store.updateUnits(u) }
                        )) {
                            Text("km/h").tag(WindUnit.kmh)
                            Text("m/s").tag(WindUnit.ms)
                            Text("节 (kt)").tag(WindUnit.kt)
                        }
                        .listRowBackground(Color.white.opacity(0.055))

                        Picker("气压单位", selection: Binding(
                            get: { store.units.pressure },
                            set: { var u = store.units; u.pressure = $0; store.updateUnits(u) }
                        )) {
                            Text("百帕 (hPa)").tag(PressureUnit.hPa)
                            Text("毫米汞柱 (mmHg)").tag(PressureUnit.mmHg)
                        }
                        .listRowBackground(Color.white.opacity(0.055))

                        Picker("降水量单位", selection: Binding(
                            get: { store.units.precip },
                            set: { var u = store.units; u.precip = $0; store.updateUnits(u) }
                        )) {
                            Text("毫米 (mm)").tag(PrecipUnit.mm)
                            Text("英寸 (in)").tag(PrecipUnit.inch)
                        }
                        .listRowBackground(Color.white.opacity(0.055))
                    }

                    // Section 5: Raw Telemetry Matrix Shortcut
                    Section {
                        Button {
                            dismiss()
                            DispatchQueue.main.asyncAfter(deadline: .now() + 0.3) {
                                store.isRawTelemetryPresented = true
                            }
                        } label: {
                            Label(
                                store.isQWeatherMode ? "打开和风全量原始指标矩阵" : "打开 Open-Meteo 140+ 原始指标矩阵",
                                systemImage: "chevron.left.forwardslash.chevron.right"
                            )
                            .foregroundStyle(AetherTheme.engineAccent(isQWeather: store.isQWeatherMode))
                        }
                        .listRowBackground(Color.white.opacity(0.055))
                    }
                }
                .scrollContentBackground(.hidden)
            }
            .navigationTitle("引擎与观测配置")
            .navigationBarTitleDisplayMode(.inline)
            .toolbar {
                ToolbarItem(placement: .topBarLeading) {
                    Button("取消") { dismiss() }
                        .foregroundStyle(Color.white.opacity(0.75))
                }
                ToolbarItem(placement: .topBarTrailing) {
                    Button("保存") {
                        let next = ExternalApiKeys(
                            openWeatherMap: owmKey.trimmingCharacters(in: .whitespacesAndNewlines),
                            mapbox: mapboxKey.trimmingCharacters(in: .whitespacesAndNewlines),
                            qweather: qwKey.trimmingCharacters(in: .whitespacesAndNewlines),
                            qweatherHost: qwHost.trimmingCharacters(in: .whitespacesAndNewlines),
                            waqi: waqiKey.trimmingCharacters(in: .whitespacesAndNewlines)
                        )
                        store.saveApiKeys(next)
                        dismiss()
                    }
                    .fontWeight(.semibold)
                    .foregroundStyle(AetherTheme.engineAccent(isQWeather: store.isQWeatherMode))
                }
            }
        }
        .preferredColorScheme(.dark)
    }

    private func runConnectionTest() {
        testingQw = true
        testResult = nil
        let cfg = QWeatherConfig(apiKey: qwKey, apiHost: qwHost)
        Task {
            let res = await QWeatherService.shared.testConnection(config: cfg)
            await MainActor.run {
                testingQw = false
                testResult = (res.ok, res.message)
                HapticsEngine.notify(res.ok ? .success : .error)
            }
        }
    }
}
