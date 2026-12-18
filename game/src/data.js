(function () {
"use strict";
// Lantern Rot — data tables and procedural catalogs.
// 720 cards = 6 suits x 12 ranks x 10 traits. 120 rivals, 96 relics,
// 12 modes, 6 difficulties, 48 medals. Everything generated, nothing fetched.

const SUITS = [
  { name: "Ember", glyph: "◆", atk: 1, hp: -1, hue: 18 },
  { name: "Tide", glyph: "≈", atk: 0, hp: 1, hue: 205 },
  { name: "Thorn", glyph: "✿", atk: 0, hp: 0, hue: 130 },
  { name: "Stone", glyph: "⬢", atk: -1, hp: 2, hue: 40 },
  { name: "Mist", glyph: "☁", atk: 0, hp: 0, hue: 265 },
  { name: "Star", glyph: "✦", atk: 1, hp: 0, hue: 48 },
];

const TRAITS = [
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

const RANK_TITLES = [
  "Spark", "Cub", "Scout", "Adept", "Warden", "Knight",
  "Oracle", "Captain", "Revenant", "Champion", "Colossus", "Sovereign",
];

const KEYWORDS = [
  { name: "Guard", rule: "Enemies must attack a Guard first." },
  { name: "Swift", rule: "Can attack the turn it is played." },
  { name: "Venom", rule: "Destroys any unit it damages." },
  { name: "Shield", rule: "Ignores the first damage it takes." },
  { name: "Drain", rule: "Heals your hero for damage dealt." },
  { name: "Surge", rule: "Draw a card when played." },
  { name: "Spark", rule: "2 damage to enemy hero when played." },
  { name: "Mend", rule: "Heal your hero 3 when played." },
  { name: "Thorns", rule: "Attackers take 2 damage." },
  { name: "Pierce", rule: "Excess unit damage spills to hero." },
  { name: "Frost", rule: "Freezes opposing lane unit on play." },
  { name: "Bloom", rule: "+1/+1 at start of your turn." },
  { name: "Grave", rule: "Summons a 2/2 Sprout when it dies." },
  { name: "Chain", rule: "1 damage to neighbouring lanes too." },
  { name: "Rotfeast", rule: "+2/+2 per Rot carried when played." },
  { name: "Echo", rule: "Returns a copy to hand when it dies." },
];

function rarityOf(rank) {
  if (rank <= 4) return "Common";
  if (rank <= 7) return "Uncommon";
  if (rank <= 9) return "Rare";
  if (rank <= 11) return "Epic";
  return "Legendary";
}

const CATALOG = (() => {
  const cards = [];
  for (let s = 0; s < SUITS.length; s++) {
    for (let r = 1; r <= 12; r++) {
      for (let t = 0; t < TRAITS.length; t++) {
        const suit = SUITS[s], trait = TRAITS[t];
        cards.push({
          id: `${suit.name.toLowerCase()}-${r}-${trait.name.toLowerCase()}`,
          name: `${trait.name} ${RANK_TITLES[r - 1]} of ${suit.name}`,
          suit: suit.name, suitIdx: s, trait: trait.name, rank: r,
          cost: Math.max(0, Math.min(10, Math.ceil(r * 0.75) + trait.cost)),
          atk: Math.max(0, Math.round(r * 0.9) + trait.atk + suit.atk),
          hp: Math.max(1, r + 2 + trait.hp + suit.hp),
          keyword: KEYWORDS[(s * 5 + r * 3 + t * 7) % KEYWORDS.length].name,
          rarity: rarityOf(r),
        });
      }
    }
  }
  return cards;
})();

const ARCHETYPES = [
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
const TIER_TITLES = [
  "Novice", "Apprentice", "Journeyman", "Adept", "Veteran",
  "Master", "Grandmaster", "Paragon", "Mythic", "Boss",
];

const RIVALS = (() => {
  const rivals = [];
  let n = 0;
  for (let tier = 1; tier <= 10; tier++) {
    ARCHETYPES.forEach((a, ai) => {
      n++;
      rivals.push({
        n, archetype: ai, name: `${TIER_TITLES[tier - 1]} ${a.name}`, tier,
        hp: 20 + tier * 3, suits: a.suits, rule: a.rule, style: a.style,
        boss: tier === 10,
      });
    });
  }
  return rivals;
})();

// Campaign: 120 ladder duels + 120 Ashen rematches = 240.
const CAMPAIGN = [
  ...RIVALS.map((r) => ({ rival: r, ashen: false })),
  ...RIVALS.map((r) => ({ rival: r, ashen: true })),
];

const RELIC_EFFECTS = [
  { noun: "Wick", kind: "heroHp", text: (m) => `Your hero starts with +${m * 2} Health.` },
  { noun: "Oil Flask", kind: "firstEnergy", text: (m) => `Gain +${m} energy on your first turn.` },
  { noun: "Compost Heap", kind: "compost", text: (m) => `Spoiled cards grant +${m} extra energy.` },
  { noun: "Salt Cellar", kind: "slowRot", text: (m) => `Your cards Rot ${m} slower (min 0).` },
  { noun: "Moth Jar", kind: "startDraw", text: (m) => `Draw ${m} extra card(s) at the start.` },
  { noun: "Iron Snuff", kind: "guardHp", text: (m) => `Your Guards have +${m} Health.` },
  { noun: "Ember Tong", kind: "spark", text: (m) => `Your Spark damage is +${m}.` },
  { noun: "Dew Lens", kind: "regen", text: (m) => `Heal ${m} at the start of your turn.` },
  { noun: "Thorn Glove", kind: "thorns", text: (m) => `Your Thorns deal +${m}.` },
  { noun: "Grave Spade", kind: "sprout", text: (m) => `Your Sprouts are +${m}/+${m}.` },
  { noun: "Storm Kite", kind: "swiftAtk", text: (m) => `Your Swift units have +${m} Attack.` },
  { noun: "Rot Crown", kind: "rotAtk", text: (m) => `Rot grants +${m} extra Attack per point.` },
];
const RELIC_MATERIALS = [
  "Tin", "Copper", "Brass", "Silver", "Jade", "Obsidian", "Moonstone", "Sunforged",
];
const RELICS = (() => {
  const relics = [];
  for (let tier = 1; tier <= 8; tier++) {
    for (const e of RELIC_EFFECTS) {
      relics.push({
        name: `${RELIC_MATERIALS[tier - 1]} ${e.noun}`,
        tier, kind: e.kind, mag: tier, text: e.text(tier),
      });
    }
  }
  return relics;
})();

const MODES = [
  { id: "campaign", name: "Campaign Ladder", blurb: "240 duels: 120 rivals, then Ashen rematches.", heroHp: 30, hand: 5, deck: 30, rotSpeed: 1, energyCap: 10, relicDraft: 3 },
  { id: "quick", name: "Quick Duel", blurb: "One rival, one lantern, no ladder.", heroHp: 30, hand: 5, deck: 30, rotSpeed: 1, energyCap: 10, relicDraft: 3 },
  { id: "draft", name: "Draft Duel", blurb: "Pick 1 of 3, fifteen times, fight with it.", heroHp: 30, hand: 5, deck: 30, rotSpeed: 1, energyCap: 10, relicDraft: 1 },
  { id: "rotrush", name: "Rot Rush", blurb: "Cards Rot twice as fast. Teeth or compost.", heroHp: 26, hand: 6, deck: 30, rotSpeed: 2, energyCap: 10, relicDraft: 3 },
  { id: "iron", name: "Iron Lantern", blurb: "Permadeath ladder: one loss ends the run.", heroHp: 30, hand: 5, deck: 30, rotSpeed: 1, energyCap: 10, relicDraft: 3 },
  { id: "endless", name: "Endless Night", blurb: "Rivals scale forever. How deep is your light?", heroHp: 34, hand: 5, deck: 36, rotSpeed: 1, energyCap: 12, relicDraft: 3 },
  { id: "mirror", name: "Mirror Match", blurb: "Both sides draw from the same two suits.", heroHp: 30, hand: 5, deck: 30, rotSpeed: 1, energyCap: 10, relicDraft: 2 },
  { id: "tiny", name: "Tiny Deck", blurb: "15 cards. Every draw was your decision.", heroHp: 24, hand: 4, deck: 15, rotSpeed: 1, energyCap: 8, relicDraft: 2 },
  { id: "giant", name: "Giant Hands", blurb: "Start with 9 cards; watch half of them rot.", heroHp: 30, hand: 9, deck: 40, rotSpeed: 1, energyCap: 10, relicDraft: 3 },
  { id: "bossrush", name: "Boss Rush", blurb: "The 12 Boss-tier rivals, back to back.", heroHp: 36, hand: 6, deck: 34, rotSpeed: 1, energyCap: 11, relicDraft: 4 },
  { id: "hoard", name: "Relic Hoard", blurb: "Draft 6 relics first. Break something.", heroHp: 30, hand: 5, deck: 30, rotSpeed: 1, energyCap: 10, relicDraft: 6 },
  { id: "daily", name: "Daily Seed", blurb: "Same seed for everyone today.", heroHp: 30, hand: 5, deck: 30, rotSpeed: 1, energyCap: 10, relicDraft: 3 },
];

const DIFFICULTIES = ["Candle", "Lantern", "Beacon", "Pyre", "Wildfire", "Second Sun"];

const MEDAL_FEATS = [
  { key: "wins", name: "Duels Won", unit: "wins", tiers: [1, 10, 50, 150] },
  { key: "spoiled", name: "Cards Spoiled", unit: "spoiled cards", tiers: [5, 25, 100, 400] },
  { key: "rotDamage", name: "Rot Damage Dealt", unit: "bonus rot damage", tiers: [10, 50, 200, 800] },
  { key: "bossWins", name: "Bosses Felled", unit: "boss wins", tiers: [1, 4, 8, 12] },
  { key: "flawless", name: "Flawless Wins", unit: "wins at full health", tiers: [1, 5, 15, 40] },
  { key: "compost", name: "Compost Energy", unit: "energy from compost", tiers: [5, 25, 100, 400] },
  { key: "played", name: "Units Summoned", unit: "units played", tiers: [25, 150, 600, 2000] },
  { key: "triggers", name: "Keywords Triggered", unit: "keyword triggers", tiers: [25, 150, 600, 2000] },
  { key: "depth", name: "Ladder Depth", unit: "campaign duels cleared", tiers: [10, 60, 140, 240] },
  { key: "relics", name: "Relics Drafted", unit: "relics drafted", tiers: [3, 20, 60, 150] },
  { key: "suits", name: "Suits Mastered", unit: "suits with 10 wins", tiers: [1, 2, 4, 6] },
  { key: "comeback", name: "Comeback Wins", unit: "wins from under 6 health", tiers: [1, 5, 15, 40] },
];

function mulberry32(seed) {
  let a = seed >>> 0;
  return () => {
    a |= 0; a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function sampleDeck(suitIdxs, size, rng, powerBias = 0) {
  const pool = CATALOG.filter((c) => suitIdxs.includes(c.suitIdx));
  const deck = [];
  while (deck.length < size) {
    const c = pool[Math.floor(rng() * pool.length)];
    if (c.cost >= 8 && rng() < 0.75) continue;
    if (c.cost <= 2 && rng() < 0.25) continue;
    deck.push({ ...c, atk: c.atk + powerBias, rot: 0, uid: Math.floor(rng() * 1e9) });
  }
  return deck;
}

window.LR_DATA = { SUITS, TRAITS, RANK_TITLES, KEYWORDS, CATALOG, ARCHETYPES, TIER_TITLES, RIVALS, CAMPAIGN, RELIC_EFFECTS, RELIC_MATERIALS, RELICS, MODES, DIFFICULTIES, MEDAL_FEATS, mulberry32, sampleDeck };

})();
