import SwiftUI
import JavaScriptCore

struct Card: Decodable, Identifiable { let id, label: String }
struct Board: Decodable {
    let title, phase, turn, top, hint, error, winner: String
    let seats, melds: [String]
    let stock: Int
    let opened, undo, locked: Bool
    let cards: [Card]
}

@MainActor final class Match: ObservableObject {
    @Published var board: Board?
    @Published var failure = false
    private let js = JSContext()!
    private let file = URL.applicationSupportDirectory.appending(path: "RaminoPokerato/partita.json")
    var saved: Bool { FileManager.default.fileExists(atPath: file.path) }
    init() {
        guard let url = Bundle.main.url(forResource: "engine", withExtension: "js"),
              let source = try? String(contentsOf: url, encoding: .utf8) else { failure = true; return }
        js.evaluateScript(source)
        failure = js.exception != nil
    }
    func play(_ action: String, _ cards: [String], _ coach: Bool, _ rank: Bool) {
        let savedGame = action == "load" ? (try? String(contentsOf: file, encoding: .utf8)) ?? "" : ""
        let api = js.objectForKeyedSubscript("Ramino")
        let args: [Any] = [action, cards, coach, rank, savedGame]
        guard let json = api?.invokeMethod("play", withArguments: args)?.toString(),
              let next = try? JSONDecoder().decode(Board.self, from: Data(json.utf8)) else {
            failure = true
            return
        }
        board = next
        if action != "refresh", let state = api?.invokeMethod("save", withArguments: [])?.toString() {
            do {
                try FileManager.default.createDirectory(at: file.deletingLastPathComponent(), withIntermediateDirectories: true)
                try state.write(to: file, atomically: true, encoding: .utf8)
            } catch { failure = true }
        }
    }
}

struct Table: View {
    @StateObject private var match = Match()
    @AppStorage("coach") private var coach = false
    @AppStorage("rank") private var rank = false
    @State private var selected = Set<String>()
    @State private var loading = true
    @State private var deal = ""
    @State private var replacing = ""
    @State private var revision = 0
    @Environment(\.scenePhase) private var scene
    private let gold = Color(red: 0.96, green: 0.81, blue: 0.49)

    func send(_ action: String) {
        match.play(action, Array(selected), coach, rank)
        if action != "refresh", match.board?.error == "" { selected.removeAll() }
        if action != "refresh" { revision += 1 }
    }
    func start(_ mode: String) {
        if match.saved { replacing = mode } else { deal = mode }
    }
    var body: some View {
        ZStack {
            RadialGradient(colors: [Color(red: 0.08, green: 0.32, blue: 0.24), Color(red: 0.015, green: 0.08, blue: 0.06)], center: .center, startRadius: 0, endRadius: 530).ignoresSafeArea()
            if let board = match.board {
                game(board)
            } else {
                VStack(spacing: 14) {
                    Image(systemName: "suit.spade.fill").font(.largeTitle).foregroundStyle(gold)
                    Text("ROYAL MONTE CARLO").tracking(4).font(.caption.bold())
                    Text("Ramino Pokerato").font(.system(size: 36, weight: .bold, design: .serif)).foregroundStyle(gold)
                    if loading || !deal.isEmpty {
                        ProgressView(loading ? "Caricamento" : "Prepariamo il tavolo…")
                        if !deal.isEmpty { Button("Annulla") { deal = "" } }
                    } else {
                        if match.saved { Button("Riprendi partita") { send("load") } }
                        HStack {
                            Button("Partita · 8 mani") { start("new8") }.buttonStyle(.borderedProminent)
                            Button("Veloce · 4 mani") { start("new4") }
                        }
                        Toggle("Coach", isOn: $coach).toggleStyle(.switch).fixedSize()
                    }
                }
            }
        }
        .frame(maxWidth: .infinity, maxHeight: .infinity)
        .preferredColorScheme(.dark).tint(.mint).buttonStyle(.bordered)
        .alert("Sostituire la partita salvata?", isPresented: Binding(get: { !replacing.isEmpty }, set: { if !$0 { replacing = "" } })) {
            Button("Nuova partita", role: .destructive) { deal = replacing }
            Button("Annulla", role: .cancel) {}
        }
        .alert("Errore di caricamento o salvataggio", isPresented: $match.failure) { Button("OK") {} }
        .task { try? await Task.sleep(for: .seconds(1.15)); loading = false }
        .task(id: deal) {
            guard !deal.isEmpty else { return }
            do { try await Task.sleep(for: .seconds(3.2)) } catch { return }
            send(deal)
            deal = ""
        }
        .task(id: revision) {
            guard let b = match.board, scene == .active, b.error.isEmpty else { return }
            guard b.phase == "BOT" || b.phase == "BUY" else { return }
            do { try await Task.sleep(for: .milliseconds(b.phase == "BUY" ? 7500 : 850)) } catch { return }
            send(b.phase == "BUY" ? "PASS_BUY" : "tick")
        }
        .onChange(of: scene) { _ in revision += 1 }
    }

    func game(_ b: Board) -> some View {
        VStack(spacing: 6) {
            HStack {
                Button { selected.removeAll(); match.board = nil; revision += 1 } label: { Image(systemName: "house") }
                Spacer()
                Text(b.title).bold().foregroundStyle(gold)
                Spacer()
                Button(coach ? "Coach ON" : "Coach OFF") { coach.toggle(); send("refresh") }
                Button { rank.toggle(); send("refresh") } label: { Image(systemName: "arrow.up.arrow.down") }
            }
            ScrollView(.horizontal, showsIndicators: false) {
                HStack(spacing: 12) {
                    ForEach(b.seats, id: \.self) { seat in
                        Text(seat).font(.caption.bold()).foregroundStyle(!b.turn.isEmpty && seat.hasPrefix(b.turn + " ·") ? gold : .white)
                    }
                }
            }.fixedSize(horizontal: false, vertical: true)
            HStack {
                VStack {
                    Text("Mazzo   \(b.stock)    ·    Scarto   \(b.top)").font(.headline)
                    if b.phase == "BOT" { Text("\(b.turn) sta giocando…").font(.caption) }
                }
                if !b.melds.isEmpty {
                    ScrollView { ForEach(b.melds.indices, id: \.self) { i in Text(b.melds[i]).bold() } }
                }
            }.frame(maxWidth: .infinity, maxHeight: .infinity)
            .background(.black.opacity(0.17), in: RoundedRectangle(cornerRadius: 18))
            if !b.error.isEmpty || !b.hint.isEmpty {
                Text(b.error.isEmpty ? b.hint : b.error).font(.callout).foregroundStyle(gold).lineLimit(2)
            }
            GeometryReader { geo in
                let step = max(31, min(58, (geo.size.width - 54) / CGFloat(max(1,b.cards.count - 1))))
                ScrollView(.horizontal, showsIndicators: false) {
                    HStack(spacing: step - 54) {
                        ForEach(b.cards) { c in
                            Button {
                                if !selected.insert(c.id).inserted { selected.remove(c.id) }
                            } label: {
                                Text(c.label.count == 1 ? c.label : String(c.label.dropLast()) + "\n" + String(c.label.suffix(1))).font(.system(size: 19, weight: .bold, design: .serif))
                                    .foregroundStyle(c.label.contains("♥") || c.label.contains("♦") ? Color.red : Color.black)
                                    .padding(4).frame(width: 54, height: 74, alignment: .topLeading)
                                    .background(selected.contains(c.id) ? gold : .white, in: RoundedRectangle(cornerRadius: 6))
                                    .overlay(RoundedRectangle(cornerRadius: 6).stroke(.black.opacity(0.3)))
                            }.buttonStyle(.plain).offset(y: selected.contains(c.id) ? -11 : 0)
                        }
                    }.padding(.top, 12).frame(minWidth: geo.size.width)
                }
            }.frame(height: 88)
            ScrollView(.horizontal, showsIndicators: false) {
                HStack {
                    switch b.phase {
                    case "DRAW":
                        Button("Pesca") { send("DRAW_STOCK") }
                        Button("Raccogli \(b.top)") { send("DRAW_DISCARD") }
                    case "PRIORITY":
                        Button("Raccogli \(b.top)") { send("CLAIM_DISCARD_AS_TURN_DRAW") }
                        Button("Lascio") { send("PASS_DISCARD_PRIORITY") }
                    case "BUY":
                        Button("Compro \(b.top) + 1") { send("REQUEST_BUY") }
                        Button("Passo") { send("PASS_BUY") }
                    case "PLAY":
                        if b.locked { Text("Apertura fatta · Scarta") } else if b.opened {
                            Button("Cala") { send("PLAY_MELD") }.disabled(selected.count < 3)
                            Button("Lega") { send("ATTACH_CARDS") }.disabled(selected.count != 1)
                            Button("Scambia jolly") { send("REPLACE_JOKER") }.disabled(selected.count != 1)
                        } else { Button("Apri") { send("OPEN_HAND") } }
                        Button("Scarta") { send("DISCARD") }.disabled(selected.count != 1)
                        if b.undo { Button("Annulla") { send("RESET_TURN") } }
                    case "HAND_END": Button("Prossima mano") { send("START_NEXT_HAND") }
                    case "MATCH_END": Text("Partita conclusa · Vince \(b.winner)")
                    default: if !b.error.isEmpty { Button("Riprova") { send("tick") } }
                    }
                }.controlSize(.large)
            }.frame(height: 46)
        }.padding(.horizontal, 12).padding(.vertical, 4)
    }
}

@main struct RaminoApp: App {
    var body: some Scene {
        WindowGroup {
            #if os(macOS)
            FullGame().frame(minWidth: 800, minHeight: 550)
            #else
            FullGame().ignoresSafeArea().statusBarHidden(true)
            #endif
        }
        #if os(macOS)
        .defaultSize(width: 1220, height: 780)
        .commands { CommandGroup(replacing: .newItem) {} }
        #endif
        #if os(macOS)
        Window("Tavolo classico offline", id: "classic") {
            Table().frame(minWidth: 760, minHeight: 420)
        }
        #endif
    }
}
