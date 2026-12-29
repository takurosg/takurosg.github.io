#if DEBUG
import Foundation
import HealthKit

/// シミュレータでの動作確認用。起動引数 -demoHealth のときだけ、ヘルスケアに運動を2件書く。製品版には入らない。
enum Demo {
    static let on = ProcessInfo.processInfo.arguments.contains("-demoHealth")

    static func seed() async throws {
        let km = HKQuantityType(.distanceWalkingRunning), kcal = HKQuantityType(.activeEnergyBurned), hr = HKQuantityType(.heartRate)
        try await Health.store.requestAuthorization(toShare: [HKObjectType.workoutType(), km, kcal, hr], read: Health.read)
        // 1件目は測定値つき。2件目は運動だけで、距離などは時間帯の測定値から拾えるかを見る
        try await add(.running, hoursAgo: 0.8, minutes: 25, attach: true, [(km, .meter(), 4020), (kcal, .kilocalorie(), 281), (hr, .count().unitDivided(by: .minute()), 148)])
        try await add(.walking, hoursAgo: 1.5, minutes: 33, attach: false, [(km, .meter(), 2810), (kcal, .kilocalorie(), 140), (hr, .count().unitDivided(by: .minute()), 104)])
    }

    private static func add(_ type: HKWorkoutActivityType, hoursAgo: Double, minutes: Double, attach: Bool,
                            _ values: [(HKQuantityType, HKUnit, Double)]) async throws {
        let start = Date.now.addingTimeInterval(-hoursAgo * 3600), end = start.addingTimeInterval(minutes * 60)
        let samples = values.map { HKQuantitySample(type: $0.0, quantity: HKQuantity(unit: $0.1, doubleValue: $0.2), start: start, end: end) }
        let config = HKWorkoutConfiguration()
        config.activityType = type
        let builder = HKWorkoutBuilder(healthStore: Health.store, configuration: config, device: nil)
        try await builder.beginCollection(at: start)
        if attach { try await builder.addSamples(samples) } else { try await Health.store.save(samples) }
        try await builder.endCollection(at: end)
        try await builder.finishWorkout()
    }
}
#endif
