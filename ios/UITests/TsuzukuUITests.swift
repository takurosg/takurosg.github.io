import XCTest

/// 実際の操作どおりに、記録 → ヘルスケア連携 → 再起動しても残る、を確かめる
final class TsuzukuUITests: XCTestCase {
    private let app = XCUIApplication()
    private func shot(_ name: String) {
        try? app.screenshot().pngRepresentation.write(to: URL(filePath: "/tmp/tsuzuku-shots/\(name).png"))
    }

    func testRecordAndHealth() throws {
        continueAfterFailure = false
        app.launchArguments = ["-demoHealth", "-AppleLanguages", "(ja)", "-AppleLocale", "ja_JP"]
        app.launch()
        XCTAssertTrue(app.buttons["ヘルスケアと連携"].waitForExistence(timeout: 30), "画面が出ない")
        shot("1-first")

        app.buttons["記録する"].firstMatch.tap()
        XCTAssertTrue(app.buttons["保存する"].waitForExistence(timeout: 5))
        shot("2-form")
        app.buttons["保存する"].tap()
        XCTAssertTrue(app.buttons["OK"].waitForExistence(timeout: 5))
        shot("3-done")
        app.buttons["OK"].tap()

        app.buttons["ヘルスケアと連携"].tap()
        sleep(3)
        shot("4-permission")
        let all = app.descendants(matching: .any)["UIA.Health.AuthSheet.AllCategoryButton"]
        XCTAssertTrue(all.waitForExistence(timeout: 15), app.debugDescription)
        all.tap()
        app.descendants(matching: .any)["UIA.Health.Allow.Button"].tap()

        // ランニングは追加。ウォーキングは、さっき手で付けた30分に重ねて、33分・2.81kmになる
        let toast = app.staticTexts.containing(NSPredicate(format: "label CONTAINS %@", "1件を追加、1件に数値を補完")).firstMatch
        XCTAssertTrue(toast.waitForExistence(timeout: 20), app.debugDescription)
        shot("5-synced")
        XCTAssertTrue(app.staticTexts.containing(NSPredicate(format: "label CONTAINS %@", "4.02km")).firstMatch.exists)
        XCTAssertTrue(app.staticTexts.containing(NSPredicate(format: "label CONTAINS %@", "2.81km")).firstMatch.exists)

        app.terminate()
        app.launch()
        XCTAssertTrue(app.staticTexts.containing(NSPredicate(format: "label CONTAINS %@", "4.02km")).firstMatch.waitForExistence(timeout: 20), "再起動で消えた")
        XCTAssertFalse(app.buttons["ヘルスケアと連携"].exists)
        app.buttons["設定"].tap()
        sleep(1)
        shot("6-settings")
    }
}
