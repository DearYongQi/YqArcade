//
//  LocalWebServer.swift
//  YqArcade
//
//  直接复用现成的 GCDWebServer 提供 127.0.0.1 静态服务。
//  WKWebView 内的 freej2me-web + CheerpJ 需要通过 http 上下文加载 .wasm / .jar，
//  因此这里只做“把 App 资源目录映射到 localhost”这一层胶水，不含任何自研运行时。
//

import Foundation

final class LocalWebServer {
    static let shared = LocalWebServer()

    private var server: GCDWebServer?
    private var rootPath: String?

    private(set) var port: UInt = 0

    var baseURL: URL? {
        guard port > 0 else { return nil }
        return URL(string: "http://127.0.0.1:\(port)/")
    }

    @discardableResult
    func start(root: URL) -> URL? {
        if let path = rootPath, path == root.path, port > 0, server != nil {
            return baseURL
        }
        stop()

        let s = GCDWebServer()

        // 目录兜底处理器（静态资源、jar、字体等）
        s.addGETHandler(forBasePath: "/",
                        directoryPath: root.path,
                        indexFilename: nil,
                        cacheAge: 0,
                        allowRangeRequests: true)

        // 关键 MIME 覆盖：CheerpJ 的 .wasm 必须 application/wasm，否则实例化失败
        let overrides: [String: String] = [
            "wasm": "application/wasm",
            "js": "text/javascript; charset=utf-8",
            "html": "text/html; charset=utf-8",
            "css": "text/css; charset=utf-8",
            "json": "application/json",
            "jar": "application/java-archive",
            "sf2": "application/octet-stream"
        ]

        for (ext, mime) in overrides {
            s.addHandler(forMethod: "GET",
                         pathRegex: "/.*\\.\(ext)",
                         request: GCDWebServerRequest.self) { request in
                let rel = String(request.path.dropFirst())
                let full = root.appendingPathComponent(rel)
                guard FileManager.default.fileExists(atPath: full.path) else {
                    return GCDWebServerResponse(statusCode: 404)
                }
                let response = GCDWebServerFileResponse(file: full.path)
                response?.contentType = mime
                response?.cacheControlMaxAge = 0
                response?.setValue("same-origin", forAdditionalHeader: "Cross-Origin-Opener-Policy")
                response?.setValue("require-corp", forAdditionalHeader: "Cross-Origin-Embedder-Policy")
                return response
            }
        }

        do {
            try s.start(options: [
                GCDWebServerOption_Port: 0,
                GCDWebServerOption_BindToLocalhost: true
            ])
        } catch {
            NSLog("[YqArcade] LocalWebServer 启动失败: %@", String(describing: error))
            return nil
        }

        server = s
        rootPath = root.path
        port = s.port
        NSLog("[YqArcade] LocalWebServer 就绪 http://127.0.0.1:\(port)/ root=\(root.path)")
        return baseURL
    }

    func stop() {
        guard let s = server else { return }
        server = nil
        port = 0
        rootPath = nil
        DispatchQueue.global(qos: .utility).async { s.stop() }
    }
}