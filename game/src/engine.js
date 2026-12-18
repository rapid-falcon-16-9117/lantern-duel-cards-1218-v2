(function () {
"use strict";
// Lantern Rot — duel engine. Pure state transitions + rival AI.
// Rot: hand cards age each turn; +1 Attack per Rot when played, spoil at 4
// into compost energy. 4 lanes, Guards first, keywords all live.

const { CATALOG, sampleDeck, mulberry32 } = window.LR_DATA;

let uidSeq = 1;

function createDuel(opts) {
  const rng = mulberry32(opts.seed);
  const mode = opts.mode;
  const rival = opts.rival;
  const diff = opts.difficulty; // 0..5
  const relicMag = {};
  for (const r of opts.relics) relicMag[r.kind] = (relicMag[r.kind] || 0) + r.mag;

  const playerDeck = opts.playerDeck
    ? opts.playerDeck.map((c) => ({ ...c, rot: 0, uid: uidSeq++ }))
    : sampleDeck(opts.playerSuits, mode.deck, rng, 0);
  const rivalBias = Math.max(0, diff - 1) + (opts.ashen ? 1 : 0);
  const rivalDeck = sampleDeck(rival.suits, mode.deck, rng, rivalBias);

  const state = {
    mode, rival, ashen: !!opts.ashen, difficulty: diff, rng,
    turn: 0, phase: "player", over: false, winner: null,
    relics: opts.relics, relicMag,
    log: [],
    stats: { spoiled: 0, compost: 0, rotDamage: 0, played: 0, triggers: 0, minHp: 999 },
    player: {
      hero: mode.heroHp + (relicMag.heroHp || 0) * 2,
      maxHero: mode.heroHp + (relicMag.heroHp || 0) * 2,
      deck: playerDeck, hand: [], lanes: [null, null, null, null],
      energy: 0, fatigue: 0,
    },
    foe: {
      hero: rival.hp + diff * 2 + (opts.ashen ? 8 : 0),
      maxHero: rival.hp + diff * 2 + (opts.ashen ? 8 : 0),
      deck: rivalDeck, hand: [], lanes: [null, null, null, null],
      energy: 0, fatigue: 0,
    },
  };
  state.stats.minHp = state.player.hero;

  let pHand = mode.hand + (relicMag.startDraw || 0);
  let fHand = mode.hand;
  if (rival.archetype === 11) { pHand -= 1; fHand += 1; } // Comet Usurer
  for (let i = 0; i < pHand; i++) drawCard(state, state.player, true);
  for (let i = 0; i < fHand; i++) drawCard(state, state.foe, true);
  if (rival.archetype === 3) { // Quarry Saint wall
    state.foe.lanes[1] = mkUnit({ name: "Stone Wall", atk: 0, hp: 6, keyword: "Guard", suit: "Stone", suitIdx: 3, cost: 0, rarity: "Common" }, state, false);
  }
  log(state, `${opts.ashen ? "Ashen " : ""}${rival.name} lights their lantern. ${rival.rule}`);
  startTurn(state, "player");
  return state;
}

function log(state, msg) {
  state.log.push(msg);
  if (state.log.length > 60) state.log.shift();
}

function mkUnit(card, state, isPlayer) {
  const m = state.relicMag;
  const rot = card.rot || 0;
  let atk = card.atk, hp = card.hp;
  if (isPlayer) {
    atk += rot * (1 + (m.rotAtk || 0));
    if (card.keyword === "Rotfeast") { atk += rot; hp += rot * 2; }
    if (card.keyword === "Guard") hp += m.guardHp || 0;
    if (card.keyword === "Swift") atk += m.swiftAtk || 0;
    state.stats.rotDamage += rot * (1 + (m.rotAtk || 0));
  } else {
    atk += rot;
    if (card.keyword === "Rotfeast") { atk += rot; hp += rot * 2; }
    if (state.rival.archetype === 2 && card.keyword === "Guard") hp += 2;
  }
  return {
    uid: uidSeq++, name: card.name, suit: card.suit, suitIdx: card.suitIdx,
    atk, hp, maxHp: hp, keyword: card.keyword, rarity: card.rarity,
    sick: card.keyword !== "Swift",
    shield: card.keyword === "Shield" ||
      (!isPlayer && state.rival.archetype === 10 && card.keyword === "Swift"),
    frozen: false, echoed: false, card,
  };
}

function drawCard(state, side, silent = false) {
  const c = side.deck.pop();
  if (!c) {
    side.fatigue++;
    side.hero -= side.fatigue;
    if (!silent) log(state, `Fatigue! ${side === state.player ? "You take" : "Rival takes"} ${side.fatigue}.`);
    checkOver(state);
    return null;
  }
  if (side.hand.length < 10) side.hand.push(c);
  return c;
}

function rotPhase(state, side, isPlayer) {
  let compost = 0;
  const speed = state.mode.rotSpeed +
    (isPlayer && state.rival.archetype === 4 ? 1 : 0) -
    (isPlayer ? Math.min(state.mode.rotSpeed, state.relicMag.slowRot || 0) : 0);
  side.hand = side.hand.filter((c) => {
    c.rot += Math.max(0, speed);
    if (c.rot >= 4) {
      compost += 1 + (isPlayer ? state.relicMag.compost || 0 : 0);
      if (isPlayer) {
        state.stats.spoiled++;
        state.stats.compost += compost;
        log(state, `${c.name} spoiled into compost (+${compost} energy).`);
      }
      return false;
    }
    return true;
  });
  return compost;
}

function startTurn(state, who) {
  if (state.over) return;
  state.phase = who;
  const side = who === "player" ? state.player : state.foe;
  const isPlayer = who === "player";
  if (isPlayer) state.turn++;
  const compost = rotPhase(state, side, isPlayer);
  drawCard(state, side);
  if (!isPlayer && state.rival.archetype === 1 && state.turn % 3 === 0) drawCard(state, side);
  let energy = Math.min(state.mode.energyCap, Math.max(1, state.turn)) + compost;
  if (isPlayer && state.turn === 1) energy += state.relicMag.firstEnergy || 0;
  if (!isPlayer && state.rival.archetype === 5 && state.turn % 2 === 0) energy += 1;
  side.energy = energy;
  if (isPlayer && state.relicMag.regen) {
    side.hero = Math.min(side.maxHero, side.hero + state.relicMag.regen);
  }
  for (const u of side.lanes) {
    if (!u) continue;
    u.sick = false;
    if (u.keyword === "Bloom") { u.atk++; u.hp++; u.maxHp++; }
  }
  if (isPlayer) log(state, `— Turn ${state.turn}: your lantern burns (${side.energy} energy).`);
  checkOver(state);
}

function legalTargets(state, side, foe) {
  const guards = foe.lanes.map((u, i) => (u && u.keyword === "Guard" ? i : -1)).filter((i) => i >= 0);
  return guards.length ? { lanes: guards, hero: false } : { lanes: [0, 1, 2, 3], hero: true };
}

function playCard(state, who, handIdx, lane) {
  const side = who === "player" ? state.player : state.foe;
  const foe = who === "player" ? state.foe : state.player;
  const isPlayer = who === "player";
  const card = side.hand[handIdx];
  if (!card || card.cost > side.energy || side.lanes[lane]) return false;
  side.hand.splice(handIdx, 1);
  side.energy -= card.cost;
  const unit = mkUnit(card, state, isPlayer);
  side.lanes[lane] = unit;
  if (isPlayer) {
    state.stats.played++;
    log(state, `You play ${card.name} (${unit.atk}/${unit.hp}${card.rot ? `, Rot ${card.rot}` : ""}) in lane ${lane + 1}.`);
    if (state.rival.archetype === 7) state.foe.hero = Math.min(state.foe.maxHero, state.foe.hero + 1);
  } else {
    log(state, `${state.rival.name} plays ${card.name} (${unit.atk}/${unit.hp}) in lane ${lane + 1}.`);
  }
  const trig = (fn) => { if (isPlayer) state.stats.triggers++; fn(); };
  switch (card.keyword) {
    case "Surge": trig(() => drawCard(state, side)); break;
    case "Spark": trig(() => {
      let dmg = 2 + (isPlayer ? state.relicMag.spark || 0 : state.rival.archetype === 0 ? 1 : 0);
      foe.hero -= dmg;
      log(state, `Spark singes ${isPlayer ? "the rival" : "you"} for ${dmg}.`);
    }); break;
    case "Mend": trig(() => { side.hero = Math.min(side.maxHero, side.hero + 3); }); break;
    case "Frost": trig(() => {
      if (foe.lanes[lane]) { foe.lanes[lane].frozen = true; log(state, `${foe.lanes[lane].name} is frozen.`); }
    }); break;
    default: break;
  }
  checkOver(state);
  return true;
}

function damageUnit(state, side, lane, dmg, sourceKeyword) {
  const u = side.lanes[lane];
  if (!u || dmg <= 0) return 0;
  if (u.shield) { u.shield = false; log(state, `${u.name}'s Shield shatters.`); return 0; }
  u.hp -= dmg;
  if (sourceKeyword === "Venom") u.hp = Math.min(u.hp, 0);
  return dmg;
}

function sweepDeaths(state) {
  for (const [side, isPlayer] of [[state.player, true], [state.foe, false]]) {
    for (let i = 0; i < 4; i++) {
      const u = side.lanes[i];
      if (u && u.hp <= 0) {
        log(state, `${u.name} ${u.keyword === "Grave" ? "falls and sprouts" : "falls"}.`);
        if (u.keyword === "Grave") {
          const bonus = isPlayer ? state.relicMag.sprout || 0 : 0;
          side.lanes[i] = {
            uid: uidSeq++, name: "Sprout", suit: u.suit, suitIdx: u.suitIdx,
            atk: 2 + bonus, hp: 2 + bonus, maxHp: 2 + bonus, keyword: "None",
            rarity: "Common", sick: true, shield: false, frozen: false, echoed: true, card: u.card,
          };
        } else if (!isPlayer && state.rival.archetype === 6 && u.name !== "Cinder") {
          side.lanes[i] = {
            uid: uidSeq++, name: "Cinder", suit: "Ember", suitIdx: 0,
            atk: 1, hp: 1, maxHp: 1, keyword: "None", rarity: "Common",
            sick: true, shield: false, frozen: false, echoed: true, card: u.card,
          };
        } else {
          side.lanes[i] = null;
        }
        if (u.keyword === "Echo" && !u.echoed && side.hand.length < 10) {
          side.hand.push({ ...u.card, rot: 0, uid: uidSeq++ });
          log(state, `${u.name} echoes back to hand.`);
        }
      }
    }
  }
}

function attack(state, who, lane, targetLane) {
  // targetLane: 0..3 unit, or -1 hero
  const side = who === "player" ? state.player : state.foe;
  const foe = who === "player" ? state.foe : state.player;
  const isPlayer = who === "player";
  const u = side.lanes[lane];
  if (!u || u.sick || u.frozen || u.atk <= 0) return false;
  const legal = legalTargets(state, side, foe);
  if (targetLane === -1 && !legal.hero) return false;
  if (targetLane >= 0 && !legal.lanes.includes(targetLane)) return false;
  u.sick = true; // spent
  if (targetLane === -1) {
    foe.hero -= u.atk;
    log(state, `${u.name} hits ${isPlayer ? "the rival" : "you"} for ${u.atk}.`);
    if (u.keyword === "Drain") side.hero = Math.min(side.maxHero, side.hero + u.atk);
  } else {
    const f = foe.lanes[targetLane];
    if (!f) { // empty lane = hero hit
      foe.hero -= u.atk;
      log(state, `${u.name} slips through lane ${targetLane + 1} for ${u.atk}.`);
      if (u.keyword === "Drain") side.hero = Math.min(side.maxHero, side.hero + u.atk);
    } else {
      const before = f.hp;
      damageUnit(state, foe, targetLane, u.atk, u.keyword);
      if (u.keyword === "Pierce" && f.hp < 0 && before > 0) foe.hero += f.hp;
      if (u.keyword === "Drain") side.hero = Math.min(side.maxHero, side.hero + u.atk);
      if (u.keyword === "Chain") {
        for (const d of [-1, 1]) {
          const n = targetLane + d;
          if (n >= 0 && n < 4 && foe.lanes[n]) damageUnit(state, foe, n, 1, null);
        }
      }
      damageUnit(state, side, lane, f.atk, f.keyword);
      let thorns = f.keyword === "Thorns" ? 2 : 0;
      if (thorns && !isPlayer) thorns += state.relicMag.thorns || 0;
      if (thorns && isPlayer && state.rival.archetype === 8) thorns += 1;
      if (thorns) damageUnit(state, side, lane, thorns, null);
      log(state, `${u.name} trades with ${f.name}.`);
    }
  }
  sweepDeaths(state);
  state.stats.minHp = Math.min(state.stats.minHp, state.player.hero);
  checkOver(state);
  return true;
}

function checkOver(state) {
  if (state.over) return;
  if (state.foe.hero <= 0) { state.over = true; state.winner = "player"; log(state, "The rival's lantern goes out. You win."); }
  else if (state.player.hero <= 0) { state.over = true; state.winner = "foe"; log(state, "Your lantern gutters and dies."); }
}

// Rival AI: play priciest affordable, attack face unless a clean trade exists.
function rivalTurn(state) {
  startTurn(state, "foe");
  if (state.over) return;
  const foe = state.foe;
  for (;;) {
    const lane = foe.lanes.findIndex((u) => !u);
    if (lane < 0) break;
    const affordable = foe.hand
      .map((c, i) => [c, i]).filter(([c]) => c.cost <= foe.energy)
      .sort((a, b) => b[0].cost - a[0].cost);
    if (!affordable.length) break;
    if (!playCard(state, "foe", affordable[0][1], lane)) break;
    if (state.over) return;
  }
  for (let lane = 0; lane < 4; lane++) {
    const u = foe.lanes[lane];
    if (!u || u.sick || u.frozen || u.atk <= 0) continue;
    const legal = legalTargets(state, foe, state.player);
    let target = -1;
    if (!legal.hero) target = legal.lanes[0];
    else {
      const f = state.player.lanes[lane];
      if (f && u.atk >= f.hp && (f.atk < u.hp || f.atk >= 5)) target = lane;
    }
    attack(state, "foe", lane, target);
    if (state.over) return;
  }
  for (const u of foe.lanes) if (u) u.frozen = false;
  startTurn(state, "player");
}

function endPlayerTurn(state) {
  for (const u of state.player.lanes) if (u) u.frozen = false;
  rivalTurn(state);
}

function cardById(id) {
  return CATALOG.find((c) => c.id === id);
}

window.LR_ENGINE = { createDuel, playCard, attack, endPlayerTurn, legalTargets, log, drawCard, startTurn, checkOver, rivalTurn, cardById };

})();
