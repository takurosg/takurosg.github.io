import Foundation

/// 記録の保存場所。アプリとウィジェットが同じフォルダを読む。書くのはアプリだけ。
enum Store {
    static let group = "group.io.github.takurosg.tsuzuku"

    static let folder: URL = FileManager.default.containerURL(forSecurityApplicationGroupIdentifier: group)
        ?? URL.applicationSupportDirectory
    static var stateFile: URL { folder.appending(path: "state.json") }
    private static var defaults: UserDefaults { UserDefaults(suiteName: group) ?? .standard }

    /// JSON の文字列。まだ何もなければ "null"
    static func read() -> String { (try? String(contentsOf: stateFile, encoding: .utf8)) ?? "null" }

    static func write(_ json: String) throws {
        try FileManager.default.createDirectory(at: folder, withIntermediateDirectories: true)
        // ロック中でもウィジェットが読めるように、最初のロック解除以降は読める保護にする
        try Data(json.utf8).write(to: stateFile, options: [.atomic, .completeFileProtectionUntilFirstUserAuthentication])
    }

    static var linked: Bool {
        get { defaults.bool(forKey: "healthLinked") }
        set { defaults.set(newValue, forKey: "healthLinked") }
    }

    /// ロック中はヘルスケアを読めないので、ウィジェットは最後に読めた内容を使う
    static var lastHealth: String {
        get { defaults.string(forKey: "lastHealth") ?? "[]" }
        set { defaults.set(newValue, forKey: "lastHealth") }
    }
}
