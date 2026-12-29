import SwiftUI
import WidgetKit

extension Color {
    static let track = Color(red: 0xBF / 255, green: 0x3A / 255, blue: 0x1D / 255)
    static let trackDeep = Color(red: 0x96 / 255, green: 0x29 / 255, blue: 0x0F / 255)
    static let sun = Color(red: 0xFF / 255, green: 0xD2 / 255, blue: 0x3F / 255)
}

/// バンドの形のカプセル7本。60分で満タン
struct Pills: View {
    let week: Week
    var numbers = false
    var labels = true

    var body: some View {
        HStack(spacing: numbers ? 5 : 4) {
            ForEach(week.days) { day in
                VStack(spacing: 3) {
                    GeometryReader { box in
                        ZStack(alignment: .bottom) {
                            Capsule().fill(Color.trackDeep.opacity(day.future ? 0.55 : 1))
                            if day.min > 0 {
                                Capsule().fill(week.met ? Color.sun : .white)
                                    .frame(height: max(box.size.width, box.size.height * min(1, Double(day.min) / 60)))
                                    .overlay {
                                        if numbers {
                                            Text("\(day.min)").font(.system(size: 13, weight: .bold).width(.condensed))
                                                .foregroundStyle(Color(red: 0.36, green: 0.1, blue: 0.03))
                                                .minimumScaleFactor(0.7).lineLimit(1).padding(.horizontal, 1)
                                        }
                                    }
                                    .widgetAccentable()
                            }
                        }
                        .overlay { if day.today { Capsule().inset(by: -2.5).stroke(.white, lineWidth: 1.5) } }
                    }
                    if labels { Text(day.label).font(.system(size: 11, weight: .semibold)) }
                }
                .frame(maxWidth: .infinity)
                .accessibilityElement()
                .accessibilityLabel("\(day.label)曜 \(day.min > 0 ? "\(day.min)分" : "記録なし")")
            }
        }
    }
}

struct Score: View {
    let week: Week
    var size: CGFloat = 52

    var body: some View {
        HStack(alignment: .firstTextBaseline, spacing: 3) {
            Text("\(week.done)").font(.system(size: size, weight: .heavy).width(.condensed))
            Text("/ \(week.goal)日").font(.system(size: size * 0.34, weight: .bold))
        }
        .lineLimit(1)
        .accessibilityElement()
        .accessibilityLabel("今週動いた日 \(week.done)日、目標\(week.goal)日")
    }
}

struct SmallWeek: View {
    let week: Week
    var body: some View {
        VStack(alignment: .leading, spacing: 0) {
            Text(week.streak > 1 ? "\(week.streak)週連続" : "今週動いた日").font(.system(size: 13, weight: .semibold))
            Score(week: week).padding(.top, -2)
            Spacer(minLength: 6)
            Pills(week: week).frame(height: 58)
        }
        .foregroundStyle(.white)
    }
}

struct MediumWeek: View {
    let week: Week
    var body: some View {
        HStack(spacing: 18) {
            VStack(alignment: .leading, spacing: 0) {
                Text("今週動いた日").font(.system(size: 13, weight: .semibold))
                Score(week: week, size: 60).padding(.top, -2)
                Spacer(minLength: 4)
                Text(week.say).font(.system(size: 13, weight: .semibold)).lineLimit(3).minimumScaleFactor(0.85)
                    .fixedSize(horizontal: false, vertical: true)
            }
            .frame(maxWidth: .infinity, alignment: .leading)
            Pills(week: week, numbers: true).frame(width: 182)
        }
        .foregroundStyle(.white)
    }
}

/// ロック画面用
struct CircularWeek: View {
    let week: Week
    var body: some View {
        Gauge(value: Double(min(week.done, week.goal)), in: 0...Double(max(1, week.goal))) {
            Text("日")
        } currentValueLabel: {
            Text("\(week.done)/\(week.goal)")
        }
        .gaugeStyle(.accessoryCircularCapacity)
        .accessibilityLabel("今週 \(week.done)日、目標\(week.goal)日")
    }
}

struct RectangularWeek: View {
    let week: Week
    var body: some View {
        VStack(alignment: .leading, spacing: 5) {
            Text("今週 \(week.done)/\(week.goal)日\(week.streak > 1 ? "・\(week.streak)週連続" : "")").font(.headline).lineLimit(1).minimumScaleFactor(0.7)
            HStack(spacing: 4) {
                ForEach(week.days) { day in
                    Capsule().fill(.primary.opacity(day.min > 0 ? 1 : 0.25)).frame(height: day.today ? 14 : 10)
                }
            }
            .widgetAccentable()
        }
        .frame(maxWidth: .infinity, alignment: .leading)
    }
}
