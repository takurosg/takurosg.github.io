import SwiftUI
import WidgetKit

struct WeekEntry: TimelineEntry { let date: Date; let week: Week }

struct WeekProvider: TimelineProvider {
    func placeholder(in context: Context) -> WeekEntry { WeekEntry(date: .now, week: .empty) }

    func getSnapshot(in context: Context, completion: @escaping (WeekEntry) -> Void) {
        Task { completion(await entry()) }
    }

    func getTimeline(in context: Context, completion: @escaping (Timeline<WeekEntry>) -> Void) {
        Task {
            let now = await entry()
            // 次は30分後か、日付が変わったとき
            let midnight = Calendar.current.nextDate(after: .now, matching: DateComponents(hour: 0, minute: 1), matchingPolicy: .nextTime)!
            completion(Timeline(entries: [now], policy: .after(min(midnight, .now.addingTimeInterval(30 * 60)))))
        }
    }

    private func entry() async -> WeekEntry {
        if Store.linked, let found = try? await Health.workouts(days: 8) {
            Store.lastHealth = found.map(Health.basic).json
        }
        let week = try? Logic().week(state: Store.read(), health: Store.linked ? Store.lastHealth : "[]")
        return WeekEntry(date: .now, week: week ?? .empty)
    }
}

struct WeekWidgetView: View {
    @Environment(\.widgetFamily) private var family
    let entry: WeekEntry

    var body: some View {
        switch family {
        case .accessoryCircular: CircularWeek(week: entry.week).containerBackground(.clear, for: .widget)
        case .accessoryRectangular: RectangularWeek(week: entry.week).containerBackground(.clear, for: .widget)
        case .systemMedium: MediumWeek(week: entry.week).containerBackground(Color.track, for: .widget)
        default: SmallWeek(week: entry.week).containerBackground(Color.track, for: .widget)
        }
    }
}

@main
struct TsuzukuWidget: Widget {
    var body: some WidgetConfiguration {
        StaticConfiguration(kind: "week", provider: WeekProvider()) { WeekWidgetView(entry: $0) }
            .configurationDisplayName("今週のつづく")
            .description("今週動いた日と、目標までの残りを表示します。")
            .supportedFamilies([.systemSmall, .systemMedium, .accessoryCircular, .accessoryRectangular])
    }
}
