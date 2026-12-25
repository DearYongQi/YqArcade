import SwiftUI
import WebKit

/// 资源根目录：优先 bundle 内 Resources/（folder reference 原样拷贝），否则退回 bundle 根。
enum AppResources {
    static var root: URL {
        if let res = Bundle.main.resourceURL {
            let nested = res.appendingPathComponent("Resources")
            if FileManager.default.fileExists(atPath: nested.appendingPathComponent("roms").path) {
                return nested
            }
            return res
        }
        return URL(fileURLWithPath: NSTemporaryDirectory())
    }

    static func roms(for platform: String) -> [String] {
        let dir = root.appendingPathComponent("roms/\(platform)")
        let items = (try? FileManager.default.contentsOfDirectory(atPath: dir.path)) ?? []
        return items
            .filter { ["jar", "jad"].contains(($0 as NSString).pathExtension.lowercased()) }
            .sorted()
    }
}

struct ContentView: View {
    @State private var page: URL?
    @State private var starting = false

    private let roms = AppResources.roms(for: "j2me")

    var body: some View {
        ZStack {
            Color.black.ignoresSafeArea()

            if let page {
                GameWebView(url: page).ignoresSafeArea()
            } else {
                library
            }
        }
        .preferredColorScheme(.dark)
        .statusBarHidden(true)
    }

    private var library: some View {
        VStack(alignment: .leading, spacing: 18) {
            HStack {
                VStack(alignment: .leading, spacing: 4) {
                    Text("JAVA 游戏").font(.system(size: 26, weight: .heavy)).foregroundColor(.white)
                    Text("\(roms.count) 个 MIDlet  |  freej2me + CheerpJ")
                        .font(.system(size: 12)).foregroundColor(.white.opacity(0.45))
                }
                Spacer()
                if starting { ProgressView().tint(.white) }
            }
            .padding(.horizontal, 20)
            .padding(.top, 24)

            if roms.isEmpty {
                Text("Resources/roms/j2me 下没有 jar")
                    .font(.system(size: 14)).foregroundColor(.white.opacity(0.5))
                    .padding(.horizontal, 20)
            } else {
                ScrollView {
                    VStack(spacing: 10) {
                        ForEach(roms, id: \.self) { name in
                            Button { launch(name) } label: {
                                HStack {
                                    Text(name).font(.system(size: 15, weight: .medium)).foregroundColor(.white)
                                    Spacer()
                                    Image(systemName: "play.fill").foregroundColor(.cyan)
                                }
                                .padding(.horizontal, 16).padding(.vertical, 14)
                                .background(Color.white.opacity(0.06))
                                .cornerRadius(12)
                            }
                            .disabled(starting)
                        }
                    }
                    .padding(.horizontal, 20)
                    .padding(.bottom, 32)
                }
            }
        }
    }

    private func launch(_ jarName: String) {
        guard !starting else { return }
        starting = true
        let root = AppResources.root
        DispatchQueue.global(qos: .userInitiated).async {
            let base = LocalWebServer.shared.start(root: root)
            DispatchQueue.main.async {
                starting = false
                guard let base,
                      let j2mePage = J2MEPage(base: base, jarRelativePath: "roms/j2me/\(jarName)") else {
                    return
                }
                page = j2mePage.url
            }
        }
    }
}

#Preview {
    ContentView()
}