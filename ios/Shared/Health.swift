import Foundation
import HealthKit

/// fit/logic.js の記録と同じ形
struct Workout: Codable {
    var date: String, at: Double, type: String, name: String?, min: Double
    var km: Double?, kcal: Double?, hr: Double?, steps: Double?
    var mi: String

    static func day(_ d: Date) -> String {
        let c = Calendar(identifier: .gregorian).dateComponents([.year, .month, .day], from: d)
        return String(format: "%04d-%02d-%02d", c.year!, c.month!, c.day!)
    }
}

extension Array where Element == Workout {
    var json: String { (try? JSONEncoder().encode(self)).flatMap { String(data: $0, encoding: .utf8) } ?? "[]" }
}

/// ヘルスケアは読むだけ。書き込みはしない。
enum Health {
    static let store = HKHealthStore()
    static let read: Set<HKObjectType> = [
        HKObjectType.workoutType(), HKQuantityType(.distanceWalkingRunning), HKQuantityType(.distanceCycling),
        HKQuantityType(.distanceSwimming), HKQuantityType(.activeEnergyBurned), HKQuantityType(.heartRate), HKQuantityType(.stepCount),
    ]

    static func authorize() async throws {
        #if DEBUG
        if Demo.on { return try await Demo.seed() }
        #endif
        try await store.requestAuthorization(toShare: [], read: read)
    }

    static func workouts(days: Int) async throws -> [HKWorkout] {
        let from = Calendar.current.date(byAdding: .day, value: -days, to: .now)
        return try await HKSampleQueryDescriptor(
            predicates: [.workout(HKQuery.predicateForSamples(withStart: from, end: nil))],
            sortDescriptors: [SortDescriptor(\.startDate)]
        ).result(for: store).filter { $0.duration >= 60 }
    }

    static func basic(_ w: HKWorkout) -> Workout {
        let (type, name) = kind(w.workoutActivityType)
        let start = w.startDate.timeIntervalSince1970
        return Workout(date: Workout.day(w.startDate), at: start * 1000, type: type, name: name, min: w.duration / 60,
                       mi: "\(Int(start))-health")
    }

    /// 距離・消費カロリー・平均心拍・歩数。運動の記録に付いていなければ、その時間帯の測定値から求める
    static func detailed(_ w: HKWorkout) async -> Workout {
        var item = basic(w)
        let distance: HKQuantityTypeIdentifier? = switch item.type {
        case "walk", "run": .distanceWalkingRunning
        case "bike": .distanceCycling
        case "swim": .distanceSwimming
        default: nil
        }
        if let distance { item.km = await value(w, .init(distance), .meter()).map { $0 / 1000 } }
        item.kcal = await value(w, .init(.activeEnergyBurned), .kilocalorie())
        item.hr = await value(w, .init(.heartRate), .count().unitDivided(by: .minute()))
        if item.type == "walk" || item.type == "run" { item.steps = await value(w, .init(.stepCount), .count()) }
        return item
    }

    private static func value(_ w: HKWorkout, _ type: HKQuantityType, _ unit: HKUnit) async -> Double? {
        let average = type.aggregationStyle != .cumulative
        func pick(_ s: HKStatistics?) -> Double? {
            (average ? s?.averageQuantity() : s?.sumQuantity())?.doubleValue(for: unit)
        }
        if let v = pick(w.statistics(for: type)), v > 0 { return v }
        let range = HKQuery.predicateForSamples(withStart: w.startDate, end: w.endDate, options: .strictStartDate)
        let s = try? await HKStatisticsQueryDescriptor(
            predicate: .quantitySample(type: type, predicate: range),
            options: average ? .discreteAverage : .cumulativeSum
        ).result(for: store)
        return pick(s ?? nil).flatMap { $0 > 0 ? $0 : nil }
    }

    static func kind(_ t: HKWorkoutActivityType) -> (String, String?) {
        switch t {
        case .walking, .hiking: ("walk", nil)
        case .running: ("run", nil)
        case .cycling: ("bike", nil)
        case .swimming: ("swim", nil)
        case .traditionalStrengthTraining, .functionalStrengthTraining, .coreTraining: ("gym", nil)
        case .yoga, .flexibility, .pilates, .cooldown, .mindAndBody: ("yoga", nil)
        case .highIntensityIntervalTraining: ("other", "HIIT")
        case .elliptical: ("other", "エリプティカル")
        case .rowing: ("other", "ローイング")
        case .stairClimbing, .stairs, .stepTraining: ("other", "階段・ステップ")
        case .jumpRope: ("other", "なわとび")
        case .cardioDance, .socialDance: ("other", "ダンス")
        case .badminton: ("other", "バドミントン")
        case .tennis: ("other", "テニス")
        case .tableTennis: ("other", "卓球")
        case .soccer: ("other", "サッカー")
        case .basketball: ("other", "バスケットボール")
        case .volleyball: ("other", "バレーボール")
        case .baseball: ("other", "野球")
        case .golf: ("other", "ゴルフ")
        case .climbing: ("other", "クライミング")
        case .boxing, .kickboxing, .martialArts: ("other", "格闘技")
        case .snowboarding, .downhillSkiing, .crossCountrySkiing: ("other", "スキー・スノーボード")
        default: ("other", nil)
        }
    }
}
