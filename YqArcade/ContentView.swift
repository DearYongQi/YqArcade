import SwiftUI

struct ContentView: View {
    private var version: String {
        let v = Bundle.main.infoDictionary?["CFBundleShortVersionString"] as? String ?? "1.0"
        let b = Bundle.main.infoDictionary?["CFBundleVersion"] as? String ?? "1"
        return "v\(v) (\(b))"
    }

    var body: some View {
        ZStack {
            Color(.systemBackground).ignoresSafeArea()
            VStack(spacing: 10) {
                Text("YqArcade")
                    .font(.system(size: 34, weight: .semibold, design: .rounded))
                Text(version)
                    .font(.footnote)
                    .foregroundStyle(.secondary)
                Text("空壳已就绪")
                    .font(.caption)
                    .foregroundStyle(.tertiary)
                    .padding(.top, 4)
            }
        }
    }
}

#Preview {
    ContentView()
}
