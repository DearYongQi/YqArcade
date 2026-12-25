import SwiftUI
import WebKit

/// 模拟器前端地址：Mac 上 WebPreview 的局域网服务
/// 换网络后改这里即可（Mac IP + serve.py 端口）
private let kAppURL = "http://192.168.2.107:9000/index.html"

struct WebView: UIViewRepresentable {
    let urlString: String

    func makeUIView(context: Context) -> WKWebView {
        let cfg = WKWebViewConfiguration()
        cfg.allowsInlineMediaPlayback = true
        cfg.mediaTypesRequiringUserActionForPlayback = []
        cfg.preferences.javaScriptCanOpenWindowsAutomatically = true
        cfg.setValue(true, forKey: "allowUniversalAccessFromFileURLs")

        let web = WKWebView(frame: .zero, configuration: cfg)
        web.navigationDelegate = context.coordinator
        web.allowsBackForwardNavigationGestures = false
        web.scrollView.bounces = false
        web.scrollView.contentInsetAdjustmentBehavior = .never
        web.isOpaque = false
        web.backgroundColor = UIColor(red: 0.04, green: 0.05, blue: 0.09, alpha: 1)
        web.scrollView.backgroundColor = web.backgroundColor
        web.allowsLinkPreview = false

        if let url = URL(string: urlString) {
            web.load(URLRequest(url: url))
        }
        return web
    }

    func updateUIView(_ uiView: WKWebView, context: Context) {}

    func makeCoordinator() -> Coordinator { Coordinator() }

    final class Coordinator: NSObject, WKNavigationDelegate {
        func webView(_ webView: WKWebView,
                     didFailProvisionalNavigation navigation: WKNavigation!,
                     withError error: Error) {
            show(webView, error.localizedDescription)
        }

        func webView(_ webView: WKWebView, didFail navigation: WKNavigation!, withError error: Error) {
            show(webView, error.localizedDescription)
        }

        private func show(_ webView: WKWebView, _ msg: String) {
            let html = """
            <html><head><meta name="viewport" content="width=device-width,initial-scale=1">
            <style>body{margin:0;height:100vh;display:flex;align-items:center;justify-content:center;
            background:#0a0d17;color:#dfe6ff;font:15px -apple-system;text-align:center;padding:24px;line-height:1.6}
            b{color:#4fd8ff}</style></head><body><div>
            <div style="font-size:17px;font-weight:600;margin-bottom:10px">连不上模拟器服务</div>
            <div style="opacity:.7">\(msg)</div>
            <div style="margin-top:14px;opacity:.6;font-size:13px">请在 Mac 上运行 WebPreview 的 serve.py，<br>并确认与本机在同一 Wi-Fi。</div>
            <div style="margin-top:16px;opacity:.5;font-size:12px"><b>\(kAppURL)</b></div>
            </div></body></html>
            """
            webView.loadHTMLString(html, baseURL: nil)
        }
    }
}

struct ContentView: View {
    var body: some View {
        ZStack {
            Color(red: 0.04, green: 0.05, blue: 0.09).ignoresSafeArea()
            WebView(urlString: kAppURL)
                .ignoresSafeArea(.all)
        }
        .preferredColorScheme(.dark)
        .statusBarHidden(true)
    }
}

#Preview {
    ContentView()
}