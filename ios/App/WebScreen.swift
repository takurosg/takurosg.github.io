import SwiftUI
import WebKit
import WidgetKit

struct WebView: UIViewRepresentable {
    let screen: WebScreen
    func makeUIView(context: Context) -> WKWebView { screen.web }
    func updateUIView(_ view: WKWebView, context: Context) {}
}

/// 画面は fit/ の Web アプリをそのまま使う。ここは保存・ヘルスケア・共有をつなぐだけ。
@MainActor
final class WebScreen: NSObject, WKScriptMessageHandler, WKNavigationDelegate, WKUIDelegate {
    let web: WKWebView
    private var ready = false, syncing = false

    override init() {
        let config = WKWebViewConfiguration()
        config.setURLSchemeHandler(BundledFiles(), forURLScheme: "tsuzuku")
        web = WKWebView(frame: .zero, configuration: config)
        super.init()
        config.userContentController.add(self, name: "host")
        web.navigationDelegate = self
        web.uiDelegate = self
        web.isOpaque = false
        web.backgroundColor = .clear
        web.scrollView.contentInsetAdjustmentBehavior = .never
        #if DEBUG
        web.isInspectable = true
        #endif
        load()
    }

    private func load() {
        ready = false
        let users = web.configuration.userContentController
        users.removeAllUserScripts()
        users.addUserScript(WKUserScript(source: """
            window.__host = { linked: \(Store.linked), state: \(Store.read()),
              post: (name, body) => webkit.messageHandlers.host.postMessage({ name, body }) };
            """, injectionTime: .atDocumentStart, forMainFrameOnly: true))
        web.load(URLRequest(url: URL(string: "tsuzuku://app/index.html")!))
    }

    func becameActive() {
        WidgetCenter.shared.reloadAllTimelines() // 日付が変わっているかもしれない
        if ready { Task { await sync(manual: false) } }
    }

    func userContentController(_ controller: WKUserContentController, didReceive message: WKScriptMessage) {
        guard let body = message.body as? [String: String], let name = body["name"], let text = body["body"] else { return }
        switch name {
        case "ready": ready = true; Task { await sync(manual: false) }
        case "save":
            do { try Store.write(text); WidgetCenter.shared.reloadAllTimelines() }
            catch { toast("保存できませんでした。iPhoneの空き容量を確認してください") }
        case "health": Task { await link() }
        case "export": export(text)
        default: break
        }
    }

    // MARK: ヘルスケア

    private func link() async {
        do {
            try await Health.authorize()
            Store.linked = true
            await sync(manual: true)
        } catch { toast("ヘルスケアと連携できませんでした：\(error.localizedDescription)") }
    }

    private func sync(manual: Bool) async {
        guard Store.linked, !syncing else { return }
        syncing = true
        defer { syncing = false }
        do {
            let found = try await Health.workouts(days: 365)
            let new = try Logic().newBand(state: Store.read(), workouts: found.map(Health.basic))
            var items: [Workout] = []
            for w in found where new.contains(Health.basic(w).mi) { items.append(await Health.detailed(w)) }
            _ = try await web.evaluateJavaScript("tsuzuku.receive(\(items.json), \(manual)); null")
        } catch { if manual { toast("ヘルスケアを読めませんでした：\(error.localizedDescription)") } }
    }

    private func toast(_ text: String) {
        guard let data = try? JSONEncoder().encode(text), let json = String(data: data, encoding: .utf8) else { return }
        web.evaluateJavaScript("tsuzuku.toast(\(json))")
    }

    private func export(_ json: String) {
        let file = URL.temporaryDirectory.appending(path: "tsuzuku-\(Workout.day(.now)).json")
        guard (try? Data(json.utf8).write(to: file)) != nil else { return toast("書き出せませんでした") }
        let sheet = UIActivityViewController(activityItems: [file], applicationActivities: nil)
        web.window?.rootViewController?.present(sheet, animated: true)
    }

    // MARK: WebKit

    func webViewWebContentProcessDidTerminate(_ webView: WKWebView) { load() }

    func webView(_ webView: WKWebView, decidePolicyFor action: WKNavigationAction) async -> WKNavigationActionPolicy {
        action.request.url?.scheme == "tsuzuku" ? .allow : .cancel
    }

    func webView(_ webView: WKWebView, runJavaScriptConfirmPanelWithMessage message: String, initiatedByFrame frame: WKFrameInfo) async -> Bool {
        await withCheckedContinuation { answer in
            guard let top = webView.window?.rootViewController else { return answer.resume(returning: false) }
            let alert = UIAlertController(title: nil, message: message, preferredStyle: .alert)
            alert.addAction(UIAlertAction(title: "やめる", style: .cancel) { _ in answer.resume(returning: false) })
            alert.addAction(UIAlertAction(title: "消す", style: .destructive) { _ in answer.resume(returning: true) })
            top.present(alert, animated: true)
        }
    }
}

/// アプリに入っている fit/ のファイルを返す。通信はしない。
final class BundledFiles: NSObject, WKURLSchemeHandler {
    private let types = ["html": "text/html", "js": "text/javascript", "css": "text/css", "png": "image/png",
                         "woff2": "font/woff2", "webmanifest": "application/manifest+json"]

    func webView(_ webView: WKWebView, start task: WKURLSchemeTask) {
        guard let url = task.request.url, let root = Bundle.main.url(forResource: "fit", withExtension: nil),
              let type = types[url.pathExtension], let data = try? Data(contentsOf: root.appending(path: url.lastPathComponent)) else {
            return task.didFailWithError(URLError(.fileDoesNotExist))
        }
        task.didReceive(HTTPURLResponse(url: url, statusCode: 200, httpVersion: nil, headerFields: [
            "Content-Type": type.hasPrefix("text/") ? "\(type); charset=utf-8" : type, "Content-Length": "\(data.count)",
        ])!)
        task.didReceive(data)
        task.didFinish()
    }

    func webView(_ webView: WKWebView, stop task: WKURLSchemeTask) {}
}
