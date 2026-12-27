import SwiftUI
import WebKit
@MainActor final class GameDialogs: NSObject, WKUIDelegate {
    func webView(_ webView: WKWebView, runJavaScriptConfirmPanelWithMessage message: String,
                 initiatedByFrame frame: WKFrameInfo, completionHandler: @escaping (Bool) -> Void) {
        #if os(macOS)
        let alert = NSAlert()
        alert.messageText = message
        alert.addButton(withTitle: "Annulla")
        alert.addButton(withTitle: "Nuova partita")
        completionHandler(alert.runModal() == .alertSecondButtonReturn)
        #else
        guard let controller = webView.window?.rootViewController else { completionHandler(false); return }
        let alert = UIAlertController(title: "Ramino Pokerato", message: message, preferredStyle: .alert)
        alert.addAction(UIAlertAction(title: "Annulla", style: .cancel) { _ in completionHandler(false) })
        alert.addAction(UIAlertAction(title: "Nuova partita", style: .destructive) { _ in completionHandler(true) })
        controller.present(alert, animated: true)
        #endif
    }
}

#if os(macOS)
typealias PlatformGame = NSViewRepresentable
#else
typealias PlatformGame = UIViewRepresentable
#endif

#if os(iOS)
extension GameDialogs: WKScriptMessageHandler {
    func userContentController(_ controller: WKUserContentController, didReceive message: WKScriptMessage) {
        guard message.frameInfo.isMainFrame,
              message.frameInfo.request.url?.isFileURL == true,
              let event = message.body as? String else { return }
        switch event {
        case "open": UIImpactFeedbackGenerator(style: .medium).impactOccurred()
        case "notify": UIImpactFeedbackGenerator(style: .light).impactOccurred()
        default: break
        }
    }
}

final class LandscapeWebView: WKWebView {
    private var didRequestLandscape = false
    override func didMoveToWindow() {
        super.didMoveToWindow()
        guard !didRequestLandscape, let scene = window?.windowScene else { return }
        didRequestLandscape = true
        if #available(iOS 16.0, *) {
            scene.requestGeometryUpdate(.iOS(interfaceOrientations: .landscape))
        }
    }
}
#endif

struct FullGame: PlatformGame {
    func makeCoordinator() -> GameDialogs { GameDialogs() }
    private func game(_ context: Context) -> WKWebView {
        let config = WKWebViewConfiguration()
        #if os(iOS)
        config.userContentController.add(context.coordinator, name: "raminoHaptic")
        let view = LandscapeWebView(frame: .zero, configuration: config)
        view.scrollView.bounces = false
        view.scrollView.isDirectionalLockEnabled = true
        view.scrollView.contentInsetAdjustmentBehavior = .never
        view.isOpaque = false
        view.backgroundColor = UIColor(red: 0.03, green: 0.11, blue: 0.08, alpha: 1)
        #else
        let view = WKWebView(frame: .zero, configuration: config)
        #endif
        view.uiDelegate = context.coordinator
        if let page = Bundle.main.url(forResource: "index", withExtension: "html", subdirectory: "Game") {
            view.loadFileURL(page, allowingReadAccessTo: page.deletingLastPathComponent())
        }
        return view
    }
    #if os(macOS)
    func makeNSView(context: Context) -> WKWebView { game(context) }
    func updateNSView(_ view: WKWebView, context: Context) {}
    #else
    func makeUIView(context: Context) -> WKWebView { game(context) }
    func updateUIView(_ view: WKWebView, context: Context) {}
    #endif
}
