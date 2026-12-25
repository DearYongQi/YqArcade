//
//  GamePlayerView.swift
//  YqArcade
//
//  WKWebView 承载现成的 freej2me-web 前端（player.html + src/main.js + libjs/libmedia/libmidi），
//  底层 Java 运行时由 CheerpJ（WASM）提供。本文件不含任何自研 JVM / 解释器逻辑。
//

import SwiftUI
import WebKit

struct GameWebView: UIViewRepresentable {
    let url: URL

    func makeUIView(context: Context) -> WKWebView {
        let cfg = WKWebViewConfiguration()
        cfg.allowsInlineMediaPlayback = true
        cfg.mediaTypesRequiringUserActionForPlayback = []
        cfg.preferences.javaScriptCanOpenWindowsAutomatically = true
        cfg.allowsAirPlayForMediaPlayback = false
        cfg.suppressesIncrementalRendering = false

        let web = WKWebView(frame: .zero, configuration: cfg)
        web.navigationDelegate = context.coordinator
        web.scrollView.bounces = false
        web.scrollView.isScrollEnabled = false
        web.scrollView.contentInsetAdjustmentBehavior = .never
        web.isOpaque = true
        web.backgroundColor = .black
        web.scrollView.backgroundColor = .black
        web.allowsBackForwardNavigationGestures = false
        web.allowsLinkPreview = false
        web.load(URLRequest(url: url, cachePolicy: .reloadIgnoringLocalCacheData))
        return web
    }

    func updateUIView(_ uiView: WKWebView, context: Context) {}

    func makeCoordinator() -> Coordinator { Coordinator() }

    final class Coordinator: NSObject, WKNavigationDelegate {
        func webView(_ webView: WKWebView,
                     didFailProvisionalNavigation navigation: WKNavigation!,
                     withError error: Error) {
            NSLog("[YqArcade] webView 加载失败: %@", error.localizedDescription)
        }
    }
}

/// J2ME 运行时页面地址构造：全部指向本机 127.0.0.1，保证与 CheerpJ 同源。
struct J2MEPage {
    let url: URL

    init?(base: URL, jarRelativePath: String) {
        let jarURL = base.appendingPathComponent(jarRelativePath)
        guard var comps = URLComponents(url: base.appendingPathComponent("web/j2me/player.html"),
                                        resolvingAgainstBaseURL: false) else { return nil }
        comps.queryItems = [
            URLQueryItem(name: "rom", value: jarURL.absoluteString),
            URLQueryItem(name: "mobile", value: "1")
        ]
        guard let final = comps.url else { return nil }
        self.url = final
    }
}