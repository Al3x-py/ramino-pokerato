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

struct FullGame: PlatformGame {
    func makeCoordinator() -> GameDialogs { GameDialogs() }
    private func game(_ context: Context) -> WKWebView {
        let config = WKWebViewConfiguration()
        let view = WKWebView(frame: .zero, configuration: config)
        view.uiDelegate = context.coordinator
        #if os(iOS)
        view.scrollView.bounces = false
        view.scrollView.contentInsetAdjustmentBehavior = .never
        view.isOpaque = false
        view.backgroundColor = UIColor(red: 0.03, green: 0.11, blue: 0.08, alpha: 1)
        #endif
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
