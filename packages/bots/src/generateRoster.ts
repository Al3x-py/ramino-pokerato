import { writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import type { BotArchetype, BotAvatarConfig, BotProfile } from '@ramino/shared';
import { createRngState, nextFloat, nextInt, type RngState } from '@ramino/engine';

const FIRST_NAMES = [
  'Alessandro', 'Lorenzo', 'Matteo', 'Leonardo', 'Francesco', 'Gabriele', 'Riccardo', 'Tommaso',
  'Edoardo', 'Andrea', 'Davide', 'Federico', 'Marco', 'Luca', 'Stefano', 'Simone',
  'Filippo', 'Michele', 'Giorgio', 'Antonio', 'Vincenzo', 'Salvatore', 'Giuseppe', 'Pietro',
  'Enrico', 'Claudio', 'Roberto', 'Nicola', 'Daniele', 'Fabio',
  'Sofia', 'Giulia', 'Aurora', 'Alice', 'Ginevra', 'Emma', 'Giorgia', 'Greta',
  'Beatrice', 'Anna', 'Chiara', 'Martina', 'Sara', 'Francesca', 'Elena', 'Federica',
  'Valentina', 'Camilla', 'Alessia', 'Elisa', 'Ilaria', 'Silvia', 'Marta', 'Veronica',
  'Roberta', 'Claudia', 'Paola', 'Cristina', 'Teresa', 'Lucia'
];

const LAST_NAMES = [
  'Rossi', 'Russo', 'Ferrari', 'Esposito', 'Bianchi', 'Romano', 'Colombo', 'Ricci',
  'Marino', 'Greco', 'Bruno', 'Gallo', 'Conti', 'De Luca', 'Mancini', 'Costa',
  'Giordano', 'Rizzo', 'Lombardi', 'Moretti', 'Barbieri', 'Fontana', 'Santoro', 'Mariani',
  'Rinaldi', 'Caruso', 'Ferrara', 'Gallucci', 'Martini', 'Leone', 'Longo', 'Gentile',
  'Martinelli', 'Vitale', 'Lombardo', 'Serra', 'Coppola', 'De Santis', 'D’Angelo', 'Marchetti',
  'Parisi', 'Villa', 'Conte', 'Ferraro', 'Ferri', 'Fabbri', 'Bianco', 'Marini',
  'Grasso', 'Valentini', 'Messina', 'Sala', 'De Angelis', 'Gatti', 'Pellegrini', 'Palumbo',
  'Sanna', 'Farina', 'Rizzi', 'Monti'
];

const CITIES = [
  'Milano', 'Roma', 'Napoli', 'Torino', 'Palermo', 'Genova', 'Bologna', 'Firenze',
  'Bari', 'Catania', 'Venezia', 'Verona', 'Trieste', 'Padova', 'Perugia', 'Cagliari',
  'Ancona', 'Pescara', 'Trento', 'Aosta', 'Lecce', 'Bergamo', 'Brescia', 'Parma',
  'Modena', 'Reggio Emilia', 'Siena', 'Pisa', 'Salerno', 'Messina', 'Siracusa', 'Sassari',
  'Bolzano', 'Udine', 'Como', 'Rimini', 'L’Aquila', 'Potenza', 'Matera', 'Catanzaro'
];

interface ArchetypeSpec {
  archetype: BotArchetype;
  eloRange: [number, number];
  skill: [number, number];
  memory: [number, number];
  aggressiveness: [number, number];
  buyTendency: [number, number];
  riskTolerance: [number, number];
  discardStrategy: [number, number];
  jokerHoarding: [number, number];
  speed: [number, number];
  tiltFactor: [number, number];
  bios: string[];
}

const ARCHETYPES: ArchetypeSpec[] = [
  {
    archetype: 'PRINCIPIANTE',
    eloRange: [820, 1060],
    skill: [0.15, 0.35],
    memory: [0.1, 0.25],
    aggressiveness: [0.25, 0.5],
    buyTendency: [0.2, 0.45],
    riskTolerance: [0.2, 0.45],
    discardStrategy: [0.1, 0.3],
    jokerHoarding: [0.2, 0.45],
    speed: [0.65, 0.9],
    tiltFactor: [0.4, 0.75],
    bios: [
      'Impara le 8 aperture una partita dopo l’altra.',
      'Gioca per divertirsi con gli amici del bar.',
      'A volte dimentica la scala colore ma sorride sempre.'
    ]
  },
  {
    archetype: 'PRUDENTE',
    eloRange: [1040, 1340],
    skill: [0.42, 0.62],
    memory: [0.45, 0.68],
    aggressiveness: [0.15, 0.35],
    buyTendency: [0.12, 0.3],
    riskTolerance: [0.08, 0.25],
    discardStrategy: [0.55, 0.75],
    jokerHoarding: [0.3, 0.5],
    speed: [0.4, 0.7],
    tiltFactor: [0.05, 0.2],
    bios: [
      'Scarica subito figure e Assi per proteggere la classifica.',
      'Apre appena possibile e dorme sonni tranquilli.',
      'Odia le penalità da mancata apertura.'
    ]
  },
  {
    archetype: 'ACCUMULATORE',
    eloRange: [1120, 1440],
    skill: [0.45, 0.65],
    memory: [0.35, 0.58],
    aggressiveness: [0.6, 0.85],
    buyTendency: [0.58, 0.78],
    riskTolerance: [0.7, 0.95],
    discardStrategy: [0.3, 0.5],
    jokerHoarding: [0.75, 0.95],
    speed: [0.45, 0.75],
    tiltFactor: [0.25, 0.5],
    bios: [
      'Tiene 16 carte in mano convinto del miracolo.',
      'Non molla un Jolly nemmeno sotto minaccia.',
      'Costruisce castelli di combinazioni fino all’ultimo giro.'
    ]
  },
  {
    archetype: 'COMPRATORE_SERIALE',
    eloRange: [1180, 1560],
    skill: [0.5, 0.72],
    memory: [0.5, 0.75],
    aggressiveness: [0.5, 0.75],
    buyTendency: [0.82, 0.98],
    riskTolerance: [0.65, 0.9],
    discardStrategy: [0.35, 0.58],
    jokerHoarding: [0.4, 0.65],
    speed: [0.8, 0.98],
    tiltFactor: [0.35, 0.6],
    bios: [
      'Premere COMPRO è la sua passione più grande.',
      'Esaurisce sempre tutti e 3 gli acquisti prima di metà mano.',
      'Vede una carta scartata e sente già l’odore della scala.'
    ]
  },
  {
    archetype: 'DIFENSORE',
    eloRange: [1320, 1700],
    skill: [0.62, 0.8],
    memory: [0.78, 0.98],
    aggressiveness: [0.22, 0.42],
    buyTendency: [0.2, 0.42],
    riskTolerance: [0.2, 0.38],
    discardStrategy: [0.82, 0.99],
    jokerHoarding: [0.5, 0.72],
    speed: [0.35, 0.6],
    tiltFactor: [0.05, 0.18],
    bios: [
      'Ricorda ogni scarto degli ultimi dieci turni.',
      'Non regala mai la carta giusta al giocatore successivo.',
      'Difesa di ferro e sangue freddo al tavolo.'
    ]
  },
  {
    archetype: 'CHIUSORE_IN_MANO',
    eloRange: [1420, 1850],
    skill: [0.68, 0.86],
    memory: [0.6, 0.82],
    aggressiveness: [0.85, 0.99],
    buyTendency: [0.45, 0.68],
    riskTolerance: [0.75, 0.96],
    discardStrategy: [0.55, 0.78],
    jokerHoarding: [0.8, 0.97],
    speed: [0.3, 0.55],
    tiltFactor: [0.2, 0.4],
    bios: [
      'Colleziona tutto in silenzio per raddoppiare il tavolo.',
      'Il suo incubo? Vedere gli altri aprire in fretta.',
      'Specialista assoluto della Mano 8.'
    ]
  },
  {
    archetype: 'BLUFFATORE',
    eloRange: [1360, 1760],
    skill: [0.58, 0.78],
    memory: [0.65, 0.85],
    aggressiveness: [0.62, 0.84],
    buyTendency: [0.42, 0.72],
    riskTolerance: [0.6, 0.82],
    discardStrategy: [0.6, 0.82],
    jokerHoarding: [0.55, 0.8],
    speed: [0.5, 0.8],
    tiltFactor: [0.28, 0.55],
    bios: [
      'Scarta carte false per depistare la lettura degli avversari.',
      'Ama le finte e le chiusure improvvise.',
      'Non sai mai cosa stia davvero raccogliendo.'
    ]
  },
  {
    archetype: 'CALCOLATORE',
    eloRange: [1620, 2040],
    skill: [0.78, 0.92],
    memory: [0.85, 0.99],
    aggressiveness: [0.42, 0.62],
    buyTendency: [0.38, 0.6],
    riskTolerance: [0.32, 0.52],
    discardStrategy: [0.78, 0.94],
    jokerHoarding: [0.62, 0.84],
    speed: [0.22, 0.48],
    tiltFactor: [0.02, 0.12],
    bios: [
      'Conta outs e probabilità esatte su 108 carte.',
      'Compra solo quando il valore atteso è positivo.',
      'Precisione matematica dalla Mano 1 alla Mano 8.'
    ]
  },
  {
    archetype: 'IMPREVEDIBILE',
    eloRange: [1150, 1740],
    skill: [0.38, 0.74],
    memory: [0.3, 0.7],
    aggressiveness: [0.2, 0.95],
    buyTendency: [0.2, 0.9],
    riskTolerance: [0.25, 0.9],
    discardStrategy: [0.25, 0.75],
    jokerHoarding: [0.15, 0.9],
    speed: [0.4, 0.95],
    tiltFactor: [0.6, 0.96],
    bios: [
      'Alterna colpi da maestro a mosse completamente folli.',
      'Dopo una mano persa accelera e rischia tutto.',
      'Impossibile leggere il suo stile.'
    ]
  },
  {
    archetype: 'SQUALO',
    eloRange: [1920, 2360],
    skill: [0.9, 1.0],
    memory: [0.92, 1.0],
    aggressiveness: [0.52, 0.72],
    buyTendency: [0.42, 0.65],
    riskTolerance: [0.35, 0.55],
    discardStrategy: [0.9, 1.0],
    jokerHoarding: [0.7, 0.9],
    speed: [0.2, 0.45],
    tiltFactor: [0.0, 0.08],
    bios: [
      'Leggenda del circolo: non perdona mezzo errore.',
      'Simula ogni scenario prima di toccare una carta.',
      'Se lo batti meriti la medaglia Ammazzasquali.'
    ]
  }
];

const SKINS = ['#f6d5b8', '#eac09d', '#d8a47f', '#b97e57', '#8d5a3b', '#f2cfb6'];
const HAIRS = ['#1c1917', '#3f2a1d', '#6b4423', '#a16207', '#71717a', '#991b1b', '#d4d4d8'];
const BGS = ['#064e3b', '#0f766e', '#1e3a8a', '#312e81', '#581c87', '#831843', '#7c2d12', '#1f2937'];
const SHIRTS = ['#fbbf24', '#10b981', '#38bdf8', '#f43f5e', '#e2e8f0', '#a78bfa', '#fb923c'];
const ACCESSORIES: BotAvatarConfig['accessory'][] = ['none', 'glasses', 'sunglasses', 'hat', 'earring', 'bowtie', 'scarf'];
const EXPRESSIONS: BotAvatarConfig['expression'][] = ['calm', 'smile', 'smirk', 'focused', 'bold'];

function randRange(rng: RngState, [min, max]: [number, number]): { val: number; rng: RngState } {
  const { value, state } = nextFloat(rng);
  return { val: Number((min + value * (max - min)).toFixed(3)), rng: state };
}

function pick<T>(rng: RngState, arr: readonly T[]): { val: T; rng: RngState } {
  const { value, state } = nextInt(rng, arr.length);
  return { val: arr[value]!, rng: state };
}

export function generateBotRoster(seed = 'ramino-300-bots-v1'): BotProfile[] {
  let rng = createRngState(seed);
  const usedNames = new Set<string>();
  const bots: BotProfile[] = [];
  let seq = 1;

  for (const spec of ARCHETYPES) {
    for (let i = 0; i < 30; i++) {
      let fullName = '';
      for (let attempt = 0; attempt < 50; attempt++) {
        const fn = pick(rng, FIRST_NAMES);
        rng = fn.rng;
        const ln = pick(rng, LAST_NAMES);
        rng = ln.rng;
        const candidate = `${fn.val} ${ln.val}`;
        if (!usedNames.has(candidate)) {
          fullName = candidate;
          usedNames.add(candidate);
          break;
        }
      }
      if (!fullName) fullName = `Giocatore ${seq}`;

      const city = pick(rng, CITIES); rng = city.rng;
      const bio = pick(rng, spec.bios); rng = bio.rng;
      const elo = randRange(rng, spec.eloRange); rng = elo.rng;
      const skill = randRange(rng, spec.skill); rng = skill.rng;
      const memory = randRange(rng, spec.memory); rng = memory.rng;
      const aggressiveness = randRange(rng, spec.aggressiveness); rng = aggressiveness.rng;
      const buyTendency = randRange(rng, spec.buyTendency); rng = buyTendency.rng;
      const riskTolerance = randRange(rng, spec.riskTolerance); rng = riskTolerance.rng;
      const discardStrategy = randRange(rng, spec.discardStrategy); rng = discardStrategy.rng;
      const jokerHoarding = randRange(rng, spec.jokerHoarding); rng = jokerHoarding.rng;
      const speed = randRange(rng, spec.speed); rng = speed.rng;
      const tiltFactor = randRange(rng, spec.tiltFactor); rng = tiltFactor.rng;

      const skin = pick(rng, SKINS); rng = skin.rng;
      const hair = pick(rng, HAIRS); rng = hair.rng;
      const bg = pick(rng, BGS); rng = bg.rng;
      const shirt = pick(rng, SHIRTS); rng = shirt.rng;
      const accessory = pick(rng, ACCESSORIES); rng = accessory.rng;
      const hairStyle = nextInt(rng, 5); rng = hairStyle.state;
      const expression = pick(rng, EXPRESSIONS); rng = expression.rng;
      const games = nextInt(rng, 180); rng = games.state;
      const gamesPlayed = 18 + games.value;
      const winRate = 0.14 + skill.val * 0.34;
      const wins = Math.max(1, Math.min(gamesPlayed - 1, Math.round(gamesPlayed * winRate)));

      bots.push({
        id: `bot-${String(seq).padStart(3, '0')}`,
        name: fullName,
        city: city.val,
        archetype: spec.archetype,
        bio: bio.val,
        avatar: {
          seed: seq * 97 + 13,
          skin: skin.val,
          hair: hair.val,
          bg: bg.val,
          shirt: shirt.val,
          accessory: accessory.val,
          hairStyle: hairStyle.value,
          expression: expression.val
        },
        elo: Math.round(elo.val),
        gamesPlayed,
        wins,
        skill: skill.val,
        memory: memory.val,
        aggressiveness: aggressiveness.val,
        buyTendency: buyTendency.val,
        riskTolerance: riskTolerance.val,
        discardStrategy: discardStrategy.val,
        jokerHoarding: jokerHoarding.val,
        speed: speed.val,
        tiltFactor: tiltFactor.val
      });
      seq++;
    }
  }

  return bots;
}

const isMain = process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1];
if (isMain) {
  const roster = generateBotRoster();
  const outPath = join(dirname(fileURLToPath(import.meta.url)), '..', 'roster.json');
  writeFileSync(outPath, JSON.stringify(roster, null, 2), 'utf8');
  console.log(`Generated ${roster.length} unique bots -> ${outPath}`);
}
