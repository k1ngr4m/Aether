import SwiftUI

@main
public struct AetherApp: App {
    @State private var store = ObservatoryStore()

    public init() {}

    public var body: some Scene {
        WindowGroup {
            ObservatoryRootView(store: store)
                .preferredColorScheme(.dark)
        }
    }
}
