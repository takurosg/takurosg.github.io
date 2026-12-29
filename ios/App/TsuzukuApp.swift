import SwiftUI

@main
struct TsuzukuApp: App {
    @Environment(\.scenePhase) private var phase
    @State private var screen = WebScreen()

    var body: some Scene {
        WindowGroup {
            WebView(screen: screen).ignoresSafeArea().background(Color.track)
        }
        .onChange(of: phase) { _, now in
            if now == .active { screen.becameActive() }
        }
    }
}
