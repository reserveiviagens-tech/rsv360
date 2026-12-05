import { BookDeck3D } from "./BookDeck3D";
import { demoTickets } from "./data/tickets";

export function App() {
  return (
    <main className="deck-demo">
      <header className="deck-demo-header">
        <span className="deck-demo-mark">R</span>
        <span>RSV360°</span>
        <span className="deck-demo-divider" aria-hidden="true" />
        <span className="deck-demo-label">Baralho Deck Livro 3D</span>
      </header>
      <BookDeck3D items={demoTickets} />
      <footer className="deck-demo-footer">
        Demonstração independente do carrossel RSV360°
      </footer>
    </main>
  );
}
