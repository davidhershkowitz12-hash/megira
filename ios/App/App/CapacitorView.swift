import SwiftUI
import Capacitor
import CoreLocation
import WeatherKit
import EventKit

public struct CapacitorView: UIViewControllerRepresentable {
    public func makeUIViewController(context: Context) -> CAPBridgeViewController {
        MegiraBridgeViewController()
    }

    public func updateUIViewController(_ vc: CAPBridgeViewController, context: Context) {}
}

// התוספים המקומיים של מגירה נרשמים כאן. הם בקובץ הזה כדי שלא נצטרך לערוך את project.pbxproj.
class MegiraBridgeViewController: CAPBridgeViewController {
    override func capacitorDidLoad() {
        bridge?.registerPluginInstance(WeatherPlugin())
        bridge?.registerPluginInstance(DeviceCalendarPlugin())
    }
}

// מזג אוויר במיקום הנוכחי, מ-WeatherKit של Apple. המיקום מעוגל לכקילומטר ולא נשמר.
@objc(WeatherPlugin)
public class WeatherPlugin: CAPPlugin, CAPBridgedPlugin, CLLocationManagerDelegate {
    public let identifier = "WeatherPlugin"
    public let jsName = "Weather"
    public let pluginMethods: [CAPPluginMethod] = [
        CAPPluginMethod(name: "current", returnType: CAPPluginReturnPromise)
    ]

    private var manager: CLLocationManager?
    private var pending: [CAPPluginCall] = []
    private var fetching = false

    @objc func current(_ call: CAPPluginCall) {
        DispatchQueue.main.async {
            self.pending.append(call)
            if self.pending.count > 1 { return } // בקשה כבר רצה, והיא תענה לכולן
            let m = self.manager ?? CLLocationManager()
            self.manager = m
            m.delegate = self
            m.desiredAccuracy = kCLLocationAccuracyKilometer
            self.proceed(m)
        }
    }

    private func proceed(_ m: CLLocationManager) {
        switch m.authorizationStatus {
        case .notDetermined: m.requestWhenInUseAuthorization()
        case .denied, .restricted: fail("denied")
        default: m.requestLocation()
        }
    }

    public func locationManagerDidChangeAuthorization(_ m: CLLocationManager) {
        if !pending.isEmpty && !fetching && m.authorizationStatus != .notDetermined { proceed(m) }
    }

    public func locationManager(_ m: CLLocationManager, didFailWithError error: Error) {
        if !fetching { fail("location") }
    }

    public func locationManager(_ m: CLLocationManager, didUpdateLocations locations: [CLLocation]) {
        guard let loc = locations.last, !pending.isEmpty, !fetching else { return }
        fetching = true
        let round = { (v: Double) in (v * 100).rounded() / 100 }
        let place = CLLocation(latitude: round(loc.coordinate.latitude), longitude: round(loc.coordinate.longitude))
        Task {
            do {
                let service = WeatherService.shared
                let (now, daily) = try await service.weather(for: place, including: .current, .daily)
                let attribution = try await service.attribution
                var result: [String: Any] = [
                    "temp": now.temperature.converted(to: .celsius).value,
                    "condition": now.condition.rawValue,
                    "legal": attribution.legalPageURL.absoluteString,
                    "mark": await Self.dataURL(attribution.combinedMarkLightURL),
                    "markDark": await Self.dataURL(attribution.combinedMarkDarkURL)
                ]
                if let today = daily.forecast.first {
                    result["high"] = today.highTemperature.converted(to: .celsius).value
                    result["low"] = today.lowTemperature.converted(to: .celsius).value
                }
                let payload = result // סגור שרץ במקביל לא יכול ללכוד var
                await MainActor.run { self.finish(payload) }
            } catch {
                await MainActor.run { self.fail("weather", error) }
            }
        }
    }

    private static func dataURL(_ url: URL) async -> String {
        guard let (data, _) = try? await URLSession.shared.data(from: url) else { return "" }
        return "data:image/png;base64," + data.base64EncodedString()
    }

    private func finish(_ result: [String: Any]) {
        let calls = pending
        pending = []
        fetching = false
        calls.forEach { $0.resolve(result) }
    }

    private func fail(_ code: String, _ error: Error? = nil) {
        let calls = pending
        pending = []
        fetching = false
        calls.forEach { $0.reject(error?.localizedDescription ?? code, code, error) }
    }
}

// היומנים שבאייפון (EventKit), לקריאה בלבד. כולל כל חשבון שמחובר באייפון: Google, iCloud, Outlook.
@objc(DeviceCalendarPlugin)
public class DeviceCalendarPlugin: CAPPlugin, CAPBridgedPlugin {
    public let identifier = "DeviceCalendarPlugin"
    public let jsName = "DeviceCalendar"
    public let pluginMethods: [CAPPluginMethod] = [
        CAPPluginMethod(name: "events", returnType: CAPPluginReturnPromise)
    ]

    private let store = EKEventStore()

    @objc func events(_ call: CAPPluginCall) {
        let from = Date(timeIntervalSince1970: call.getDouble("from", 0) / 1000)
        let to = Date(timeIntervalSince1970: call.getDouble("to", 0) / 1000)
        let read = {
            let found = self.store.events(matching: self.store.predicateForEvents(withStart: from, end: to, calendars: nil))
            let list: [[String: Any]] = found.compactMap { e in
                guard e.status != .canceled, let start = e.startDate, let end = e.endDate else { return nil }
                return [
                    // מופעים של אירוע חוזר חולקים מזהה, ולכן מוסיפים את שעת ההתחלה
                    "id": "\(e.calendarItemIdentifier)|\(Int64(start.timeIntervalSince1970))",
                    "title": e.title ?? "",
                    "start": start.timeIntervalSince1970 * 1000,
                    "end": end.timeIntervalSince1970 * 1000,
                    "allDay": e.isAllDay,
                    "location": e.location ?? "",
                    "notes": e.notes ?? ""
                ]
            }
            call.resolve(["events": list])
        }
        switch EKEventStore.authorizationStatus(for: .event) {
        case .fullAccess:
            DispatchQueue.global(qos: .userInitiated).async(execute: read)
        case .notDetermined:
            store.requestFullAccessToEvents { granted, error in
                if granted { self.store.reset(); read() } else { call.reject("denied", "denied", error) }
            }
        default:
            call.reject("denied", "denied")
        }
    }
}
