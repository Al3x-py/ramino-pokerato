import { useState } from 'react';
import { createDeck, DEFAULT_RULES, validateOpeningGroups } from '@ramino/engine';
import { haptic, playTone } from '../audio';
import { useGameStore } from '../store';
import './Maestro.css';

const lessons = [
  [1,'Pesca','Draw','Tocca il mazzo coperto. Inizia il tuo turno con una carta in più.','Tap the deck. Start your turn with an extra card.'],
  [2,'Apri il Full','Open a full house','Coppia, Doppia Coppia, Tris, Full, Scala 40 (≥40), Poker, Scala Colore (5), Chiusura in mano. Apri senza Jolly. Tocca i cinque Re. Nel Full e nella Doppia Coppia puoi ripetere il valore, con semi diversi in ogni gruppo.','Pair, two pair, three of a kind, full house, straight 40 (≥40), four of a kind, straight flush (5), hand close. Open naturally. Tap the kings. Full house and two pair can repeat ranks with distinct suits within each group.'],
  [3,'Scarta','Discard','Dopo aver aperto puoi solo scartare. Niente appoggi. Finché non aprono tutti, niente figure o Assi in Coppia e Doppia Coppia, né 5 o 10 in Scala Colore. Un Jolly scartato non si prende né si compra. Scarta la Donna.','After opening, only discard. No playable attachments. Until all open, keep faces and aces in pair and two pair, and 5s and 10s in straight flush. Nobody may take or buy a discarded Joker. Discard the queen.'],
  [4,'COMPRO!','BUY!','Luca ha scartato il 2♥. Sei fuori turno. Tocca COMPRO a destra per prenderlo insieme a una carta di penalità.','Luca discarded 2♥. Out of turn, tap BUY on the right to take it plus a penalty card.'],
  [5,'Pesca','Draw','Hai preso anche il 3♣ di penalità. Ora è di nuovo il tuo turno. Pesca dal mazzo.','You also received 3♣ as a penalty. It’s your turn again. Draw from the deck.'],
  [5,'Cala','Meld','Dal giro dopo l’apertura puoi calare altre combinazioni. Tocca la scala di cuori.','On turns after opening you may play more melds. Tap the heart run.'],
  [5,'Appoggia','Extend','Tocca il 6♥ per allungare la scala sul tavolo.','Tap 6♥ to extend the run on the table.'],
  [5,'Scambia','Swap','Il Jolly vale 10♠. Toccando il tuo 10♠ lo sostituisci e recuperi il Jolly.','The Joker stands for 10♠. Tap your 10♠ to swap and retrieve the Joker.'],
  [5,'Cala il tris','Play three of a kind','Usa il 2♥ comprato per calare il tris di 2.','Play your three twos including the 2♥ you bought.'],
  [5,'Cala la scala','Play the run','Usa il Jolly al posto del 5♣. Ti resta una sola carta.','Use the Joker in place of 5♣. You’ll have one card left.'],
  [6,'Chiudi','Go out','Scarta il 5♦ e vinci la mano di prova.','Discard 5♦ to win this practice hand.'],
  [6,'Al tavolo','Play','Mano vinta! Nelle partite vere guadagni XP e trofei. La prova non costa fiche.','You won! Real matches earn XP and trophies. Practice costs no chips.']
] as const;

const kings = ['K♠','K♥','K♦','K♣','K♠'];
const actions = [['▧'],kings,['Q♣'],['COMPRO!'],['▧'],['7♥','8♥','9♥'],['6♥'],['10♠'],['2♦','2♣','2♥'],['3♣','4♣','★'],['5♦'],[]];
const deck = createDeck();
const full = ['d0-S-13','d0-H-13','d0-D-13','d0-C-13','d1-S-13'].map(id => deck.find(c => c.id === id)!);

function Portrait() {
  return <svg viewBox="0 0 96 96" aria-hidden="true">
    <circle cx="48" cy="48" r="46" fill="#18443a" stroke="#d7ae60" strokeWidth="3" />
    <path d="M16 79Q20 62 48 62T80 79Q50 108 16 79" fill="#161c22"/>
    <path d="M32 63L48 91 64 63" fill="#fff3d3"/>
    <path d="M36 72L60 82V72L36 82" fill="#b84837"/>
    <rect x="25" y="13" width="46" height="55" rx="22" fill="#edb584"/>
    <path fill="#fff1d4" d="M25 42Q10 10 46 8T71 42L64 25Q42 29 37 19L29 32ZM48 49Q38 44 31 56Q40 59 48 53Q56 59 65 56Q58 44 48 49"/>
    <g fill="none" stroke="#382a20" strokeWidth="2"><circle cx="37" cy="38" r="8"/><circle cx="59" cy="38" r="8"/><path d="M45 37H51M43 59Q48 63 53 59"/></g>
    <circle cx="37" cy="38" r="2"/><circle cx="59" cy="38" r="2"/>
  </svg>;
}
function faces(cards: string[]) {
  return cards.map((c,i) => <b key={i} className={/[♥♦]/.test(c) ? 'red' : ''}>{c}</b>);
}

export default function Maestro({locale,onExit}:{locale:string;onExit:(done:boolean)=>void}) {
  const [index, setIndex] = useState(0);
  const en = locale === 'en';
  const [step,itTitle,enTitle,itText,enText] = lessons[index]!;
  const won = index === lessons.length - 1;
  const target = actions[index]!;
  const hand = [
    ...(index < 2 ? kings.slice(0,index ? 5 : 4) : []),
    ...(index < 3 ? ['Q♣'] : []),
    ...(index < 6 ? actions[5]! : []), ...(index < 7 ? ['6♥'] : []),
    ...(index < 8 ? ['10♠'] : []), ...(index < 9 ? actions[8]!.slice(0,index < 4 ? 2 : 3) : []),
    ...(index < 10 ? ['4♣', ...(index >= 4 ? ['3♣'] : []), ...(index >= 8 ? ['★'] : [])] : []),
    ...(index >= 5 && !won ? ['5♦'] : [])
  ];
  const onTable = [
    ...(index >= 2 ? kings : []),
    ...(index >= 5 ? [index >= 8 ? '10♠' : '★','J♠','Q♠'] : []),
    ...(index >= 7 ? ['6♥'] : []), ...(index >= 6 ? actions[5]! : []),
    ...(index >= 9 ? actions[8]! : []), ...(index >= 10 ? actions[9]! : [])
  ];
  function play() {
    if (won) return onExit(true);
    if (index === 1 && !validateOpeningGroups('FULL_HOUSE',[full.slice(0,3),full.slice(3)],DEFAULT_RULES)) return;
    const prefs = useGameStore.getState();
    playTone(index === 10 ? 'win' : index === 3 ? 'buy' : 'card',prefs.soundOn);
    haptic(12,prefs.hapticsOn);
    setIndex(index+1);
  }
  return <main className="maestro" data-testid="maestro" data-step={step}>
    <header><Portrait/><section aria-live="polite">
      <strong>{en ? 'Club Master' : 'Maestro del Circolo'} · {step}/6</strong>
      <p>{en ? enText : itText}</p>
    </section>
    {step >= 4 && !won && <button className="btn btn-ghost" data-testid="skip-tutorial" onClick={()=>onExit(false)}>{en ? 'Skip tutorial' : 'Salta Tutorial'} ›</button>}</header>
    <div className="lesson-board">{won
      ? <div role="status">🏆 {en ? 'Victory · Practice XP' : 'Vittoria · XP di prova'}<i /></div>
      : <>{faces(onTable)}{index === 3 && <span> · Luca → 2♥</span>}</>}</div>
    <footer>
      <div className="lesson-hand">{faces(hand.filter(c=>!target.includes(c)))}</div>
      <button key={index} data-testid="lesson-action" className="lesson-action" onClick={play}>
        {index !== 3 && faces(target)}<span>{en ? enTitle : itTitle}</span>
      </button>
    </footer>
  </main>;
}
