import HealthKit
import SwiftUI
import XCTest
@testable import Tsuzuku

final class TsuzukuTests: XCTestCase {
    private func item(_ daysAgo: Int, _ min: Double, type: String = "walk", mi: Int = 0) -> Workout {
        let d = Calendar.current.date(byAdding: .day, value: -daysAgo, to: today)!
        return Workout(date: Workout.day(d), at: d.timeIntervalSince1970 * 1000, type: type, name: nil, min: min, mi: "\(1_700_000_000 + mi)-health")
    }
    private let today = Calendar.current.date(from: DateComponents(year: 2026, month: 12, day: 31, hour: 12))! // 木曜

    func testWeekUsesSharedLogic() throws {
        let state = #"{"goals":[{"from":"2026-12-28","days":3}],"items":[{"date":"2026-12-28","type":"walk","min":30}]}"#
        let week = try Logic().week(state: state, health: [item(1, 25, type: "run", mi: 9000), item(0, 20, mi: 99000)].json, today: today)
        XCTAssertEqual([week.done, week.goal], [3, 3])
        XCTAssertTrue(week.met)
        XCTAssertEqual(week.days.map(\.min), [30, 0, 25, 20, 0, 0, 0])
        XCTAssertEqual(try Logic().week(state: "null", health: "[]", today: today).done, 0)
    }

    func testKnownWorkoutsAreNotReadAgain() throws {
        let known = item(0, 20, mi: 0), other = item(0, 20, mi: 5000)
        let new = try Logic().newBand(state: #"{"items":[{"date":"2026-12-31","type":"walk","min":20,"mi":"1700000060-outdoor_walking"}]}"#, workouts: [known, other])
        XCTAssertEqual(new, [other.mi])
    }

    func testActivityNames() {
        XCTAssertEqual(Health.kind(.running).0, "run")
        XCTAssertEqual(Health.kind(.traditionalStrengthTraining).0, "gym")
        XCTAssertEqual(Health.kind(.badminton).1, "バドミントン")
    }

    func testSharedFolderAndPrivacyText() throws {
        XCTAssertNotNil(FileManager.default.containerURL(forSecurityApplicationGroupIdentifier: Store.group), "App Group が使えない")
        XCTAssertNotNil(Bundle.main.object(forInfoDictionaryKey: "NSHealthShareUsageDescription"))
        XCTAssertNotNil(Bundle.main.url(forResource: "app", withExtension: "js", subdirectory: "fit"))
    }

    @MainActor func testDrawWidgets() throws {
        let days = [30, 0, 20, 45, 0, 0, 0].enumerated().map { Week.Day(label: Array("月火水木金土日").map(String.init)[$0], min: $1, today: $0 == 3, future: $0 > 3) }
        let on = Week(done: 2, goal: 3, met: false, streak: 6, say: "あと1日で目標達成。6週連続中です。", days: days.map { var d = $0; if d.today { d.min = 0 }; return d })
        let met = Week(done: 3, goal: 3, met: true, streak: 7, say: "目標達成。7週連続です。", days: days)
        func home<V: View>(_ v: V, _ w: CGFloat) -> some View { v.padding(16).frame(width: w, height: 158).background(Color.track).clipShape(.rect(cornerRadius: 24)) }
        let sheet = VStack(spacing: 16) {
            HStack(spacing: 16) { home(SmallWeek(week: on), 158); home(SmallWeek(week: .empty), 158) }
            home(MediumWeek(week: on), 338)
            home(MediumWeek(week: met), 338)
            RectangularWeek(week: on).frame(width: 160, height: 60).padding(12).background(.black).foregroundStyle(.white).environment(\.colorScheme, .dark)
        }.padding(20).background(Color.gray)
        let r = ImageRenderer(content: sheet)
        r.scale = 2
        let png = try XCTUnwrap(r.uiImage?.pngData())
        try png.write(to: URL(filePath: "/tmp/tsuzuku-shots/widgets.png"))
    }
}
