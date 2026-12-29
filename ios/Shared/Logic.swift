import Foundation
import JavaScriptCore

/// 週の計算や重複の判定は fit/logic.js をそのまま動かす。Web 版と食い違わないように、Swift では書き直さない。
final class Logic {
    struct Failure: Error { let message: String }
    private let js: JSContext

    init() throws {
        guard let url = Bundle.main.url(forResource: "logic", withExtension: "js", subdirectory: "fit")
                ?? Bundle.main.url(forResource: "logic", withExtension: "js"),
              let context = JSContext() else { throw Failure(message: "logic.js がありません") }
        js = context
        let source = try String(contentsOf: url, encoding: .utf8)
            .replacingOccurrences(of: "(?m)^export ", with: "", options: .regularExpression)
        js.evaluateScript(source)
        try check()
    }

    private func check() throws {
        if let e = js.exception { js.exception = nil; throw Failure(message: e.toString()) }
    }

    /// expression の結果を JSON で受け取る。引数はすべて JSON の文字列なので、そのまま式に入れられる
    func json(_ expression: String) throws -> String {
        let value = js.evaluateScript("JSON.stringify(\(expression))")
        try check()
        guard let text = value?.toString(), value?.isString == true else { throw Failure(message: "結果がありません") }
        return text
    }

    func newBand(state: String, workouts: [Workout]) throws -> Set<String> {
        let text = try json("newBand(cleanState(\(state)), \(workouts.json)).map(b => b.mi)")
        return Set(try JSONDecoder().decode([String].self, from: Data(text.utf8)))
    }

    func week(state: String, health: String, today: Date = .now) throws -> Week {
        let text = try json("widgetData(\(state), \(health), \"\(Workout.day(today))\")")
        return try JSONDecoder().decode(Week.self, from: Data(text.utf8))
    }
}

struct Week: Codable {
    struct Day: Codable, Identifiable {
        var label: String, min: Int, today: Bool, future: Bool
        var id: String { label }
    }
    var done: Int, goal: Int, met: Bool, streak: Int, say: String, days: [Day]

    static let empty = Week(done: 0, goal: 3, met: false, streak: 0, say: "まずは1回。1分でも、1回は1回。",
                            days: "月火水木金土日".map { Day(label: String($0), min: 0, today: false, future: false) })
}
