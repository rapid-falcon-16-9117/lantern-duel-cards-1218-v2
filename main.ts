// Lantern Rot — entrypoint.
// Writes a deterministic dossier (full catalogs, rules, balance simulation)
// to $MAKEFUN_OUTPUT_DIR/entry.txt (or /output/entry.txt). No dependencies.
// Run: node main.ts   (Node 22+ strips the erasable types below.)

import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

// ---------------------------------------------------------------- tables

type Suit = { name: string; glyph: string; atk: number; hp: number; hue: number };
const SUITS: Suit[] = [
  { name: "Ember", glyph: "◆", atk: 1, hp: -1, hue: 18 },
  { name: "Tide", glyph: "≈", atk: 0, hp: 1, hue: 205 },
  { name: "Thorn", glyph: "✿", atk: 0, hp: 0, hue: 130 },
  { name: "Stone", glyph: "⬢", atk: -1, hp: 2, hue: 40 },
  { name: "Mist", glyph: "☁", atk: 0, hp: 0, hue: 265 },
  { name: "Star", glyph: "✦", atk: 1, hp: 0, hue: 48 },
];

type Trait = { name: string; atk: number; hp: number; cost: number; note: string };
const TRAITS: Trait[] = [
  { name: "Ashen", atk: 2, hp: -1, cost: 0, note: "burns brighter, dies sooner" },
  { name: "Gilded", atk: 0, hp: 1, cost: 1, note: "polished and pricey" },
  { name: "Hollow", atk: 1, hp: -2, cost: -1, note: "cheap, brittle, hungry" },
  { name: "Verdant", atk: 0, hp: 2, cost: 0, note: "roots deep, rots slow" },
  { name: "Iron", atk: 0, hp: 3, cost: 1, note: "a door with opinions" },
  { name: "Velvet", atk: 1, hp: 1, cost: 1, note: "soft hands, sharp nails" },
  { name: "Storm", atk: 2, hp: 0, cost: 1, note: "arrives all at once" },
  { name: "Bone", atk: 1, hp: 0, cost: 0, note: "already halfway to compost" },
  { name: "Glass", atk: 3, hp: -2, cost: 0, note: "one perfect moment" },
  { name: "Umbral", atk: 1, hp: 1, cost: 0, note: "keeps the lantern's shadow" },
];

const RANK_TITLES: string[] = [
  "Spark", "Cub", "Scout", "Adept", "Warden", "Knight",
  "Oracle", "Captain", "Revenant", "Champion", "Colossus", "Sovereign",
];

type Keyword = { name: string; rule: string };
const KEYWORDS: Keyword[] = [
  { name: "Guard", rule: "Enemies must attack a Guard before anything else." },
  { name: "Swift", rule: "Can attack the turn it is played." },
  { name: "Venom", rule: "Destroys any unit it damages." },
  { name: "Shield", rule: "Ignores the first damage it would take." },
  { name: "Drain", rule: "Heals your hero for the damage it deals." },
  { name: "Surge", rule: "Draw a card when played." },
  { name: "Spark", rule: "Deals 2 damage to the enemy hero when played." },
  { name: "Mend", rule: "Heals your hero for 3 when played." },
  { name: "Thorns", rule: "Attackers take 2 damage." },
  { name: "Pierce", rule: "Excess damage to a unit spills onto its hero." },
  { name: "Frost", rule: "Freezes the opposing lane unit for a turn when played." },
  { name: "Bloom", rule: "Gains +1/+1 at the start of your turn." },
  { name: "Grave", rule: "Summons a 2/2 Sprout in its lane when it dies." },
  { name: "Chain", rule: "Also damages units in neighbouring lanes for 1." },
  { name: "Rotfeast", rule: "Gains +2/+2 for each Rot it carried when played." },
  { name: "Echo", rule: "Returns a copy of itself to your hand when it dies (once)." },
];

type Card = {
  id: string; name: string; suit: string; trait: string; rank: number;
  cost: number; atk: number; hp: number; keyword: string; rarity: string;
};

function rarityOf(rank: number): string {
  if (rank <= 4) return "Common";
  if (rank <= 7) return "Uncommon";
  if (rank <= 9) return "Rare";
  if (rank <= 11) return "Epic";
  return "Legendary";
}

function buildCatalog(): Card[] {
  const cards: Card[] = [];
  for (let s = 0; s < SUITS.length; s++) {
    for (let r = 1; r <= 12; r++) {
      for (let t = 0; t < TRAITS.length; t++) {
        const suit = SUITS[s], trait = TRAITS[t];
        const keyword = KEYWORDS[(s * 5 + r * 3 + t * 7) % KEYWORDS.length];
        const cost = Math.max(0, Math.min(10, Math.ceil(r * 0.75) + trait.cost));
        const atk = Math.max(0, Math.round(r * 0.9) + trait.atk + suit.atk);
        const hp = Math.max(1, r + 2 + trait.hp + suit.hp);
        cards.push({
          id: `${suit.name.toLowerCase()}-${r}-${trait.name.toLowerCase()}`,
          name: `${trait.name} ${RANK_TITLES[r - 1]} of ${suit.name}`,
          suit: suit.name, trait: trait.name, rank: r,
          cost, atk, hp, keyword: keyword.name, rarity: rarityOf(r),
        });
      }
    }
  }
  return cards;
}

// ---------------------------------------------------------------- rivals

type Archetype = { name: string; suits: [number, number]; rule: string; style: string };
const ARCHETYPES: Archetype[] = [
  { name: "Cinder Abbess", suits: [0, 5], rule: "Her Spark cards deal +1.", style: "burn" },
  { name: "Drowned Cartographer", suits: [1, 4], rule: "Draws an extra card every third turn.", style: "control" },
  { name: "Thorn Shepherd", suits: [2, 3], rule: "His Guards have +2 Health.", style: "wall" },
  { name: "Quarry Saint", suits: [3, 0], rule: "Starts with a 0/6 Stone Wall in lane 2.", style: "wall" },
  { name: "Mist Accountant", suits: [4, 1], rule: "Your cards Rot one turn faster.", style: "rot" },
  { name: "Starved Astronomer", suits: [5, 4], rule: "Gains +1 energy every other turn.", style: "ramp" },
  { name: "Ash Ferryman", suits: [0, 2], rule: "His dead units leave 1/1 Cinders.", style: "swarm" },
  { name: "Tide Widow", suits: [1, 5], rule: "Heals 1 whenever you play a card.", style: "control" },
  { name: "Briar Judge", suits: [2, 5], rule: "Thorns on her side deal +1.", style: "wall" },
  { name: "Granite Twins", suits: [3, 1], rule: "Plays two cards the first time each lane empties.", style: "swarm" },
  { name: "Fog Lamplighter", suits: [4, 0], rule: "His Swift units also have Shield.", style: "rush" },
  { name: "Comet Usurer", suits: [5, 3], rule: "You start with one less card; he starts with one more.", style: "ramp" },
];
const TIER_TITLES: string[] = [
  "Novice", "Apprentice", "Journeyman", "Adept", "Veteran",
  "Master", "Grandmaster", "Paragon", "Mythic", "Boss",
];

type Rival = {
  n: number; name: string; tier: number; hp: number; suits: string;
  rule: string; style: string; boss: boolean;
};

function buildRivals(): Rival[] {
  const rivals: Rival[] = [];
  let n = 0;
  for (let tier = 1; tier <= 10; tier++) {
    for (const a of ARCHETYPES) {
      n++;
      rivals.push({
        n, name: `${TIER_TITLES[tier - 1]} ${a.name}`, tier,
        hp: 20 + tier * 3,
        suits: `${SUITS[a.suits[0]].name}/${SUITS[a.suits[1]].name}`,
        rule: a.rule, style: a.style, boss: tier === 10,
      });
    }
  }
  return rivals;
}

// ---------------------------------------------------------------- relics

const RELIC_EFFECTS: { noun: string; text: (m: number) => string }[] = [
  { noun: "Wick", text: (m) => `Your hero starts with +${m * 2} Health.` },
  { noun: "Oil Flask", text: (m) => `Gain +${m} energy on your first turn.` },
  { noun: "Compost Heap", text: (m) => `Spoiled cards grant +${m} extra energy.` },
  { noun: "Salt Cellar", text: (m) => `Your cards Rot ${m} turn(s) slower (min 0).` },
  { noun: "Moth Jar", text: (m) => `Draw ${m} extra card(s) at the start.` },
  { noun: "Iron Snuff", text: (m) => `Your Guards have +${m} Health.` },
  { noun: "Ember Tong", text: (m) => `Your Spark damage is +${m}.` },
  { noun: "Dew Lens", text: (m) => `Heal ${m} at the start of your turn.` },
  { noun: "Thorn Glove", text: (m) => `Your Thorns deal +${m}.` },
  { noun: "Grave Spade", text: (m) => `Your Sprouts are +${m}/+${m}.` },
  { noun: "Storm Kite", text: (m) => `Your Swift units have +${m} Attack.` },
  { noun: "Rot Crown", text: (m) => `Rot grants +${m} extra Attack per point.` },
];
const RELIC_MATERIALS: string[] = [
  "Tin", "Copper", "Brass", "Silver", "Jade", "Obsidian", "Moonstone", "Sunforged",
];

type Relic = { name: string; tier: number; text: string };
function buildRelics(): Relic[] {
  const relics: Relic[] = [];
  for (let tier = 1; tier <= 8; tier++) {
    for (const e of RELIC_EFFECTS) {
      relics.push({ name: `${RELIC_MATERIALS[tier - 1]} ${e.noun}`, tier, text: e.text(tier) });
    }
  }
  return relics;
}

// ---------------------------------------------------------------- modes

type Mode = {
  name: string; blurb: string; heroHp: number; hand: number; deck: number;
  rotSpeed: number; energyCap: number; relicDraft: number;
};
const MODES: Mode[] = [
  { name: "Campaign Ladder", blurb: "240 duels: 120 rivals, then their Ashen rematches.", heroHp: 30, hand: 5, deck: 30, rotSpeed: 1, energyCap: 10, relicDraft: 3 },
  { name: "Quick Duel", blurb: "One rival, one lantern, no ladder.", heroHp: 30, hand: 5, deck: 30, rotSpeed: 1, energyCap: 10, relicDraft: 3 },
  { name: "Draft Duel", blurb: "Pick 1 of 3, fifteen times, then fight with what you picked.", heroHp: 30, hand: 5, deck: 30, rotSpeed: 1, energyCap: 10, relicDraft: 1 },
  { name: "Rot Rush", blurb: "Cards Rot twice as fast. Teeth or compost, quickly.", heroHp: 26, hand: 6, deck: 30, rotSpeed: 2, energyCap: 10, relicDraft: 3 },
  { name: "Iron Lantern", blurb: "Permadeath ladder: one loss ends the run.", heroHp: 30, hand: 5, deck: 30, rotSpeed: 1, energyCap: 10, relicDraft: 3 },
  { name: "Endless Night", blurb: "Rivals scale forever; how deep does your light go?", heroHp: 34, hand: 5, deck: 36, rotSpeed: 1, energyCap: 12, relicDraft: 3 },
  { name: "Mirror Match", blurb: "Both sides draw from the same two suits.", heroHp: 30, hand: 5, deck: 30, rotSpeed: 1, energyCap: 10, relicDraft: 2 },
  { name: "Tiny Deck", blurb: "15 cards. Every draw is a decision you already made.", heroHp: 24, hand: 4, deck: 15, rotSpeed: 1, energyCap: 8, relicDraft: 2 },
  { name: "Giant Hands", blurb: "Start with 9 cards; watch half of them rot.", heroHp: 30, hand: 9, deck: 40, rotSpeed: 1, energyCap: 10, relicDraft: 3 },
  { name: "Boss Rush", blurb: "The 12 Boss-tier rivals, back to back.", heroHp: 36, hand: 6, deck: 34, rotSpeed: 1, energyCap: 11, relicDraft: 4 },
  { name: "Relic Hoard", blurb: "Draft 6 relics before the duel. Break something.", heroHp: 30, hand: 5, deck: 30, rotSpeed: 1, energyCap: 10, relicDraft: 6 },
  { name: "Daily Seed", blurb: "Same seed for everyone today; compare depths.", heroHp: 30, hand: 5, deck: 30, rotSpeed: 1, energyCap: 10, relicDraft: 3 },
];

const DIFFICULTIES: string[] = ["Candle", "Lantern", "Beacon", "Pyre", "Wildfire", "Second Sun"];

const MEDAL_FEATS: { name: string; unit: string; tiers: number[] }[] = [
  { name: "Duels Won", unit: "wins", tiers: [1, 10, 50, 150] },
  { name: "Cards Spoiled", unit: "spoiled cards", tiers: [5, 25, 100, 400] },
  { name: "Rot Damage Dealt", unit: "bonus rot damage", tiers: [10, 50, 200, 800] },
  { name: "Bosses Felled", unit: "boss wins", tiers: [1, 4, 8, 12] },
  { name: "Flawless Wins", unit: "wins at full health", tiers: [1, 5, 15, 40] },
  { name: "Compost Energy", unit: "energy from compost", tiers: [5, 25, 100, 400] },
  { name: "Units Summoned", unit: "units played", tiers: [25, 150, 600, 2000] },
  { name: "Keywords Triggered", unit: "keyword triggers", tiers: [25, 150, 600, 2000] },
  { name: "Ladder Depth", unit: "campaign duels cleared", tiers: [10, 60, 140, 240] },
  { name: "Relics Drafted", unit: "relics drafted", tiers: [3, 20, 60, 150] },
  { name: "Suits Mastered", unit: "suits with 10 wins", tiers: [1, 2, 4, 6] },
  { name: "Comeback Wins", unit: "wins from under 6 health", tiers: [1, 5, 15, 40] },
];

// ---------------------------------------------------------------- sim

function mulberry32(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a |= 0; a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

type SimCard = { cost: number; atk: number; hp: number; keyword: string; rot: number };
type SimUnit = { atk: number; hp: number; keyword: string; sick: boolean; shield: boolean; frozen: boolean };
type Side = {
  hero: number; deck: SimCard[]; hand: SimCard[]; lanes: (SimUnit | null)[];
  fatigue: number; smart: boolean;
};

function sampleDeck(catalog: Card[], suits: string[], size: number, rng: () => number, powerBias: number): SimCard[] {
  const pool = catalog.filter((c) => suits.includes(c.suit));
  const deck: SimCard[] = [];
  while (deck.length < size) {
    const c = pool[Math.floor(rng() * pool.length)];
    // curve: prefer cheap cards, reject most very expensive draws
    if (c.cost >= 8 && rng() < 0.75) continue;
    if (c.cost <= 2 && rng() < 0.25) continue;
    deck.push({ cost: c.cost, atk: c.atk + powerBias, hp: c.hp, keyword: c.keyword, rot: 0 });
  }
  return deck;
}

function draw(side: Side): void {
  const c = side.deck.pop();
  if (!c) { side.fatigue++; side.hero -= side.fatigue; return; }
  if (side.hand.length < 10) side.hand.push(c);
}

function damageUnit(u: SimUnit, dmg: number): void {
  if (dmg <= 0) return;
  if (u.shield) { u.shield = false; return; }
  u.hp -= dmg;
}

type SimResult = { winner: number; turns: number; spoiled: number; rotDamage: number };

function simulateDuel(catalog: Card[], mode: Mode, rng: () => number): SimResult {
  const suitNames = SUITS.map((s) => s.name);
  const pick2 = (): string[] => {
    const a = Math.floor(rng() * 6);
    let b = Math.floor(rng() * 6);
    if (b === a) b = (b + 1) % 6;
    return [suitNames[a], suitNames[b]];
  };
  const mk = (smart: boolean, bias: number): Side => ({
    hero: mode.heroHp,
    deck: sampleDeck(catalog, pick2(), mode.deck, rng, bias),
    hand: [], lanes: [null, null, null, null], fatigue: 0, smart,
  });
  // Rival decks are a touch stronger; the greedy player must out-trade them.
  const sides: Side[] = [mk(true, 0), mk(false, 1)];
  for (const s of sides) for (let i = 0; i < mode.hand; i++) draw(s);
  let spoiled = 0, rotDamage = 0;

  for (let turn = 1; turn <= 60; turn++) {
    for (let p = 0; p < 2; p++) {
      const me = sides[p], foe = sides[1 - p];
      if (me.hero <= 0 || foe.hero <= 0) break;
      // rot phase: held cards age; teeth grow, then compost
      let compostEnergy = 0;
      me.hand = me.hand.filter((c) => {
        c.rot += mode.rotSpeed;
        if (c.rot >= 4) { spoiled++; compostEnergy++; return false; }
        return true;
      });
      draw(me);
      let energy = Math.min(mode.energyCap, turn) + compostEnergy;
      for (const u of me.lanes) if (u) { u.sick = false; if (u.keyword === "Bloom") { u.atk++; u.hp++; } }
      // play phase (greedy: best value per cost; rival: priciest first)
      for (;;) {
        const lane = me.lanes.findIndex((u) => u === null);
        if (lane < 0) break;
        const affordable = me.hand.filter((c) => c.cost <= energy);
        if (affordable.length === 0) break;
        affordable.sort((x, y) => me.smart
          ? (y.atk + y.rot + y.hp) / (y.cost + 1) - (x.atk + x.rot + x.hp) / (x.cost + 1)
          : y.cost - x.cost);
        const card = affordable[0];
        me.hand.splice(me.hand.indexOf(card), 1);
        energy -= card.cost;
        const bonus = card.keyword === "Rotfeast" ? card.rot * 2 : card.rot;
        rotDamage += bonus;
        me.lanes[lane] = {
          atk: card.atk + bonus, hp: card.hp + (card.keyword === "Rotfeast" ? card.rot * 2 : 0),
          keyword: card.keyword, sick: card.keyword !== "Swift",
          shield: card.keyword === "Shield", frozen: false,
        };
        if (card.keyword === "Surge") draw(me);
        if (card.keyword === "Spark") foe.hero -= 2;
        if (card.keyword === "Mend") me.hero += 3;
        if (card.keyword === "Frost" && foe.lanes[lane]) foe.lanes[lane]!.frozen = true;
      }
      // attack phase
      for (let lane = 0; lane < 4; lane++) {
        const u = me.lanes[lane];
        if (!u || u.sick || u.frozen || u.atk <= 0) continue;
        const guards = foe.lanes.map((f, i) => (f && f.keyword === "Guard" ? i : -1)).filter((i) => i >= 0);
        let targetLane = -1;
        if (guards.length > 0) targetLane = guards[0];
        else if (foe.lanes[lane]) {
          const f = foe.lanes[lane]!;
          const goodTrade = u.atk >= f.hp && (f.atk < u.hp || f.atk >= 4);
          if (me.smart ? goodTrade : rng() < 0.35) targetLane = lane;
        }
        if (targetLane >= 0) {
          const f = foe.lanes[targetLane]!;
          const dealt = u.atk;
          damageUnit(f, dealt);
          if (u.keyword === "Venom") f.hp = Math.min(f.hp, 0);
          if (u.keyword === "Pierce" && f.hp < 0) foe.hero += f.hp;
          if (u.keyword === "Drain") me.hero += dealt;
          if (u.keyword === "Chain") {
            for (const d of [-1, 1]) {
              const n = foe.lanes[targetLane + d];
              if (n) damageUnit(n, 1);
            }
          }
          damageUnit(u, f.atk);
          if (f.keyword === "Thorns") damageUnit(u, 2);
          if (f.keyword === "Venom") u.hp = Math.min(u.hp, 0);
        } else {
          foe.hero -= u.atk;
          if (u.keyword === "Drain") me.hero += u.atk;
        }
        for (let i = 0; i < 4; i++) {
          for (const s of sides) {
            const x = s.lanes[i];
            if (x && x.hp <= 0) {
              s.lanes[i] = x.keyword === "Grave"
                ? { atk: 2, hp: 2, keyword: "None", sick: true, shield: false, frozen: false }
                : null;
            }
          }
        }
        if (foe.hero <= 0) break;
      }
      for (const u of me.lanes) if (u) u.frozen = false;
    }
    if (sides[0].hero <= 0 || sides[1].hero <= 0) {
      return { winner: sides[1].hero <= 0 ? 0 : 1, turns: turn, spoiled, rotDamage };
    }
  }
  return { winner: sides[0].hero >= sides[1].hero ? 0 : 1, turns: 60, spoiled, rotDamage };
}

// ---------------------------------------------------------------- dossier

function pct(x: number): string { return (x * 100).toFixed(1) + "%"; }

function main(): void {
  const catalog = buildCatalog();
  const rivals = buildRivals();
  const relics = buildRelics();
  const lines: string[] = [];
  const push = (s: string = ""): void => { lines.push(s); };

  push("LANTERN ROT — every card you hold rots: play it for teeth, or let it spoil into compost energy");
  push("720 unique cards · 6 suits · 16 keywords · 120 rivals · 12 bosses · 240-duel campaign ladder");
  push("96 relics · 12 modes · 6 difficulties · 48 medals · 4 lanes · fully offline, no external assets");
  push("");
  push("THE HOOK — ROT");
  push("At the start of your turn every card in your hand gains 1 Rot. Rot is teeth:");
  push("a card played with Rot gains +1 Attack per Rot (Rotfeast gains +2/+2 per Rot).");
  push("But at 4 Rot a card spoils: it leaves your hand and becomes compost, granting");
  push("+1 energy that turn. Holding a bomb makes it bigger and then takes it away.");
  push("Every hand is a ripening fruit bowl with a timer on it.");
  push("");
  push("HOW A DUEL WORKS");
  push("- 4 lanes. Play a unit into an empty lane by paying its energy cost.");
  push("- Energy refills each turn and grows by 1 (cap depends on mode).");
  push("- A unit attacks the opposing lane: the enemy unit there, or the enemy hero");
  push("  if the lane is empty. Guards must be attacked first. Units are sick the");
  push("  turn they arrive unless they have Swift.");
  push("- Reduce the rival hero to 0. Decks fatigue when empty. Before each duel you");
  push("  draft relics (pick from the 96-relic pool) that bend the rules.");
  push("");
  push("KEYWORDS (16)");
  for (const k of KEYWORDS) push(`- ${k.name}: ${k.rule}`);
  push("");
  push("MODES (12)");
  for (const m of MODES) {
    push(`- ${m.name}: ${m.blurb} [hero ${m.heroHp}, hand ${m.hand}, deck ${m.deck}, rot x${m.rotSpeed}, energy cap ${m.energyCap}, relic draft ${m.relicDraft}]`);
  }
  push("");
  push(`DIFFICULTIES (6): ${DIFFICULTIES.join(" · ")}`);
  push("");
  push("BALANCE SIMULATION (greedy player vs face-rushing rival, rival decks +1 Attack)");
  const rng = mulberry32(0x1a77e12);
  let wins = 0, turns = 0, spoiled = 0, rotDamage = 0;
  const DUELS = 2000;
  for (let i = 0; i < DUELS; i++) {
    const r = simulateDuel(catalog, MODES[1], rng);
    if (r.winner === 0) wins++;
    turns += r.turns; spoiled += r.spoiled; rotDamage += r.rotDamage;
  }
  push(`Quick Duel: ${DUELS} simulated duels, greedy player win rate ${pct(wins / DUELS)}, ` +
    `avg ${(turns / DUELS).toFixed(1)} turns, avg ${(spoiled / DUELS).toFixed(1)} cards spoiled per duel, ` +
    `avg ${(rotDamage / DUELS).toFixed(1)} rot bonus attack played per duel.`);
  for (const m of MODES) {
    let w = 0; const n = 400;
    for (let i = 0; i < n; i++) if (simulateDuel(catalog, m, rng).winner === 0) w++;
    push(`- ${m.name}: greedy win rate ${pct(w / n)} over ${n} duels`);
  }
  push("");
  push(`CARD CATALOG (${catalog.length} cards = 6 suits x 12 ranks x 10 traits)`);
  for (const c of catalog) {
    push(`${c.id} | ${c.name} | ${c.suit} | ${c.rarity} | cost ${c.cost} | ${c.atk}/${c.hp} | ${c.keyword}`);
  }
  push("");
  push(`RIVAL LADDER (${rivals.length} rivals = 12 archetypes x 10 tiers; tier 10 = the 12 bosses;`);
  push("campaign = 120 ladder duels + 120 Ashen rematches = 240 duels)");
  for (const r of rivals) {
    push(`#${r.n} ${r.name} | tier ${r.tier}${r.boss ? " BOSS" : ""} | hero ${r.hp} | ${r.suits} | ${r.style} | ${r.rule}`);
  }
  push("");
  push(`RELIC POOL (${relics.length} relics = 12 effects x 8 materials)`);
  for (const r of relics) push(`${r.name} | tier ${r.tier} | ${r.text}`);
  push("");
  push("MEDALS (48 = 12 feats x 4 tiers)");
  const medalNames = ["Bronze", "Silver", "Gold", "Lantern"];
  for (const f of MEDAL_FEATS) {
    f.tiers.forEach((t, i) => push(`- ${f.name} ${medalNames[i]}: ${t} ${f.unit}`));
  }
  push("");
  push("INTEGRITY");
  // FNV-1a checksum over the catalog so any drift between this dossier and
  // the shipped game data is detectable from the artifact alone.
  let hash = 0x811c9dc5;
  for (const c of catalog) {
    const s = `${c.id}|${c.cost}|${c.atk}|${c.hp}|${c.keyword};`;
    for (let i = 0; i < s.length; i++) {
      hash ^= s.charCodeAt(i);
      hash = Math.imul(hash, 0x01000193);
    }
  }
  push(`catalog checksum (FNV-1a): ${(hash >>> 0).toString(16).padStart(8, "0")}`);
  push(`counts: ${catalog.length} cards, ${rivals.length} rivals (${rivals.filter((r) => r.boss).length} bosses), ` +
    `${relics.length} relics, ${MODES.length} modes, ${DIFFICULTIES.length} difficulties, ` +
    `${MEDAL_FEATS.length * 4} medals, ${KEYWORDS.length} keywords, ${SUITS.length} suits`);
  // Validate the shipped screenshots: parse JPEG SOF markers for dimensions
  // and enforce the 1280x800 / 256KiB budget from inside the entrypoint.
  const here = dirname(fileURLToPath(import.meta.url));
  for (const name of ["1-table.jpg", "2-title.jpg", "3-win.jpg", "4-loss.jpg"]) {
    const path = join(here, "screenshots", name);
    if (!existsSync(path)) { push(`screenshot ${name}: MISSING`); continue; }
    const buf = readFileSync(path);
    let dims = "unknown";
    for (let i = 0; i + 9 < buf.length; i++) {
      if (buf[i] === 0xff && (buf[i + 1] === 0xc0 || buf[i + 1] === 0xc2)) {
        dims = `${buf.readUInt16BE(i + 7)}x${buf.readUInt16BE(i + 5)}`;
        break;
      }
    }
    const ok = dims === "1280x800" && buf.length < 256 * 1024;
    push(`screenshot ${name}: ${dims}, ${buf.length} bytes ${ok ? "OK" : "OVER BUDGET"}`);
  }
  push("");
  push("Play offline: open game/index.html in a desktop browser. No network, no assets,");
  push("all art is procedural CSS/canvas. Progress and medals persist in localStorage.");

  const outDir = process.env.MAKEFUN_OUTPUT_DIR || "/output";
  mkdirSync(outDir, { recursive: true });
  writeFileSync(join(outDir, "entry.txt"), lines.join("\n") + "\n", "utf8");
  console.log(`Lantern Rot dossier: ${catalog.length} cards, ${rivals.length} rivals, ` +
    `${relics.length} relics, greedy win rate ${pct(wins / DUELS)} -> ${join(outDir, "entry.txt")}`);
}

main();
