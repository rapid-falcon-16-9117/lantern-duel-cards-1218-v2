(function () {
"use strict";
// Lantern Rot — table UI. Renders engine state; all art is CSS/procedural.
const { SUITS, KEYWORDS, CATALOG, RIVALS, CAMPAIGN, RELICS, MODES, DIFFICULTIES, MEDAL_FEATS, mulberry32 } = window.LR_DATA;
const { createDuel, playCard, attack, endPlayerTurn, legalTargets } = window.LR_ENGINE;

const $ = (id) => document.getElementById(id);
const store = {
  get(k, d) { try { return JSON.parse(localStorage.getItem("lantern-rot-" + k)) ?? d; } catch { return d; } },
  set(k, v) { try { localStorage.setItem("lantern-rot-" + k, JSON.stringify(v)); } catch { /* offline file */ } },
};

let S = null;               // duel state
let sel = { hand: -1, lane: -1 };
let setup = { mode: MODES[1], difficulty: 1, suits: [0, 2] };
let pending = null;         // { rival, ashen, seed, relics, playerDeck }
let recorded = false;

const hueOf = (suitIdx) => SUITS[suitIdx].hue;
const glyphOf = (suitIdx) => SUITS[suitIdx].glyph;
const esc = (s) => s.replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));

// ------------------------------------------------------------ rendering

function unitHtml(u, side, lane) {
  if (!u) return `<div class="lane" data-lane="${lane}" data-side="${side}"><span class="lane-num">LANE ${lane + 1}</span></div>`;
  const ready = side === "player" && !u.sick && !u.frozen && u.atk > 0 && S.phase === "player" && !S.over;
  const cls = ["unit", u.sick ? "sick" : "", u.frozen ? "frozen" : "",
    ready ? "ready" : "", sel.lane === lane && side === "player" ? "selected" : ""].join(" ");
  return `<div class="lane" data-lane="${lane}" data-side="${side}"><span class="lane-num">LANE ${lane + 1}</span>
    <div class="${cls}" style="--hue:${hueOf(u.suitIdx)}" data-unit="${lane}" data-side="${side}">
      <div class="card-name">${esc(u.name)}</div>
      <div class="card-suit">${glyphOf(u.suitIdx)} ${u.suit} · ${u.rarity}</div>
      <div class="card-art">${glyphOf(u.suitIdx)}</div>
      <div class="card-kw">${u.keyword === "None" ? "—" : u.keyword}${u.frozen ? " · FROZEN" : ""}${u.sick && side === "player" ? " · sick" : ""}</div>
      <div class="card-stats"><span class="atk">⚔ ${u.atk}</span><span class="hp">♥ ${u.hp}</span></div>
      ${u.shield ? '<span class="shield-badge">🛡</span>' : ""}
    </div></div>`;
}

function handCardHtml(c, i) {
  const afford = c.cost <= S.player.energy;
  const rotBonus = c.rot;
  const pips = c.rot > 0
    ? `<span class="rot-pips">${"<i>↻</i>".repeat(c.rot)}</span>` : "";
  return `<div class="hand-card ${sel.hand === i ? "selected" : ""} ${afford ? "" : "unaffordable"}"
      style="--hue:${hueOf(c.suitIdx)}" data-hand="${i}" title="${esc(c.keyword)}">
    <span class="cost">${c.cost}</span>${pips}
    <div class="card-name">${esc(c.name)}</div>
    <div class="card-suit">${glyphOf(c.suitIdx)} ${c.suit} · ${c.rarity}</div>
    <div class="card-art">${glyphOf(c.suitIdx)}</div>
    <div class="card-kw">${c.keyword}${c.rot ? ` · Rot ${c.rot} (+${rotBonus}⚔)` : ""}</div>
    <div class="card-stats"><span class="atk">⚔ ${c.atk + rotBonus}</span><span class="hp">♥ ${c.hp}</span></div>
  </div>`;
}

function render() {
  if (!S) return;
  const r = S.rival;
  $("rival-panel").innerHTML = `
    <h3>${S.ashen ? "ASHEN " : ""}${esc(r.name).toUpperCase()}${r.boss ? " ★ BOSS" : ""}</h3>
    <div class="big-hp">♥ ${S.foe.hero} <small>/ ${S.foe.maxHero}</small></div>
    <div class="hpbar"><i style="width:${Math.max(0, 100 * S.foe.hero / S.foe.maxHero)}%"></i></div>
    <div>${SUITS[r.suits[0]].glyph} ${SUITS[r.suits[0]].name} / ${SUITS[r.suits[1]].glyph} ${SUITS[r.suits[1]].name}
      · tier ${r.tier}/10 · deck ${S.foe.deck.length}</div>
    <p class="rule-text">${esc(r.rule)}</p>`;
  $("hero-panel").innerHTML = `
    <h3>YOU — ${esc(S.mode.name).toUpperCase()} · ${DIFFICULTIES[S.difficulty].toUpperCase()}</h3>
    <div class="big-hp">♥ ${S.player.hero} <small>/ ${S.player.maxHero}</small></div>
    <div class="hpbar"><i style="width:${Math.max(0, 100 * S.player.hero / S.player.maxHero)}%"></i></div>
    <div class="energy">${"●".repeat(Math.min(14, S.player.energy))}${"○".repeat(Math.max(0, Math.min(10, S.turn) - S.player.energy))} ${S.player.energy} energy</div>
    <div>deck ${S.player.deck.length} · spoiled ${S.stats.spoiled} · compost +${S.stats.compost}</div>`;
  $("relic-panel").innerHTML = `<h3>RELICS (${S.relics.length} of 96)</h3>` +
    (S.relics.length
      ? S.relics.map((x) => `<span class="relic-chip" title="${esc(x.text)}">${esc(x.name)}</span>`).join("")
      : '<span class="rule-text">none drafted</span>');
  $("foe-hand").innerHTML = S.foe.hand.map(() => '<div class="card-back">✦</div>').join("");
  $("foe-lanes").innerHTML = S.foe.lanes.map((u, i) => unitHtml(u, "foe", i)).join("");
  $("player-lanes").innerHTML = S.player.lanes.map((u, i) => unitHtml(u, "player", i)).join("");
  $("player-hand").innerHTML = S.player.hand.map(handCardHtml).join("") ||
    '<p class="rule-text">Hand empty — the bowl is bare.</p>';
  $("turn-banner").textContent = S.over
    ? (S.winner === "player" ? "★ VICTORY — the rival lantern is out ★" : "✝ DEFEAT — your lantern died ✝")
    : `TURN ${S.turn} · ${S.mode.name} · click card → lane · click unit → target`;
  $("log").innerHTML = S.log.slice(-14).map((l) => `<div>${esc(l)}</div>`).join("");
  $("log").scrollTop = 1e6;
  markTargets();
}

function markTargets() {
  document.querySelectorAll(".lane").forEach((el) => el.classList.remove("targetable", "enemy-target"));
  if (!S || S.over) return;
  if (sel.hand >= 0) {
    document.querySelectorAll('#player-lanes .lane').forEach((el, i) => {
      if (!S.player.lanes[i]) el.classList.add("targetable");
    });
  }
  if (sel.lane >= 0) {
    const legal = legalTargets(S, S.player, S.foe);
    document.querySelectorAll('#foe-lanes .lane').forEach((el, i) => {
      if (legal.lanes.includes(i)) el.classList.add("enemy-target");
    });
    if (legal.hero) $("rival-panel").style.outline = "3px solid var(--bad)";
    else $("rival-panel").style.outline = "";
  } else $("rival-panel").style.outline = "";
}

// ------------------------------------------------------------ overlays

function showOverlay(html) {
  $("overlay-card").innerHTML = html;
  $("overlay").classList.remove("hidden");
}
function hideOverlay() { $("overlay").classList.add("hidden"); }

function titleScreen() {
  const prog = store.get("progress", { campaign: 0, iron: 0, endless: 0, bossrush: 0 });
  showOverlay(`
    <h1>LANTERN ROT</h1>
    <p class="sub">Every card you hold rots — play it for teeth, or let it spoil into compost energy.</p>
    <p class="sub"><b>720</b> cards · <b>6</b> suits · <b>16</b> keywords · <b>120</b> rivals · <b>12</b> bosses ·
      <b>240</b>-duel ladder · <b>96</b> relics · <b>12</b> modes · <b>6</b> difficulties · <b>48</b> medals</p>
    <h2>Mode</h2>
    <div class="mode-grid">${MODES.map((m) => `
      <button class="mode-btn ${setup.mode.id === m.id ? "picked" : ""}" data-mode="${m.id}">
        <b>${m.name}</b><span>${m.blurb}</span></button>`).join("")}
    </div>
    <h2>Difficulty</h2>
    <div class="pick-row">${DIFFICULTIES.map((d, i) =>
      `<button class="pick-btn ${setup.difficulty === i ? "picked" : ""}" data-diff="${i}">${d}</button>`).join("")}
    </div>
    <h2>Your two suits (pick 2)</h2>
    <div class="pick-row">${SUITS.map((s, i) =>
      `<button class="pick-btn ${setup.suits.includes(i) ? "picked" : ""}" data-suit="${i}">${s.glyph} ${s.name}</button>`).join("")}
    </div>
    <p class="sub">Campaign cleared: ${prog.campaign}/240 · Iron best: ${prog.iron} · Endless best: ${prog.endless} · Boss Rush: ${prog.bossrush}/12</p>
    <button class="big-start" id="btn-start">Light the lantern ▸</button>`);
  $("overlay-card").querySelectorAll("[data-mode]").forEach((b) => b.onclick = () => {
    setup.mode = MODES.find((m) => m.id === b.dataset.mode); titleScreen();
  });
  $("overlay-card").querySelectorAll("[data-diff]").forEach((b) => b.onclick = () => {
    setup.difficulty = +b.dataset.diff; titleScreen();
  });
  $("overlay-card").querySelectorAll("[data-suit]").forEach((b) => b.onclick = () => {
    const i = +b.dataset.suit;
    if (setup.suits.includes(i)) { if (setup.suits.length > 1) setup.suits = setup.suits.filter((x) => x !== i); }
    else { setup.suits.push(i); if (setup.suits.length > 2) setup.suits.shift(); }
    titleScreen();
  });
  $("btn-start").onclick = () => beginSetup();
}

function pickRivalAndSeed() {
  const prog = store.get("progress", { campaign: 0, iron: 0, endless: 0, bossrush: 0 });
  const mode = setup.mode;
  const today = new Date();
  switch (mode.id) {
    case "campaign": {
      const node = CAMPAIGN[Math.min(prog.campaign, 239)];
      return { rival: node.rival, ashen: node.ashen, seed: 1000 + prog.campaign * 77 };
    }
    case "iron": {
      const node = CAMPAIGN[Math.min(prog.ironRun || 0, 239)];
      return { rival: node.rival, ashen: node.ashen, seed: 5000 + (prog.ironRun || 0) * 131 };
    }
    case "bossrush": {
      const bosses = RIVALS.filter((r) => r.boss);
      return { rival: bosses[Math.min(prog.bossrush, 11)], ashen: false, seed: 9000 + prog.bossrush * 57 };
    }
    case "endless": {
      const depth = prog.endlessRun || 0;
      const rival = { ...RIVALS[depth % 120], hp: RIVALS[depth % 120].hp + depth * 2 };
      return { rival, ashen: depth >= 120, seed: 20000 + depth * 91 };
    }
    case "daily":
      return {
        rival: RIVALS[(today.getUTCDate() * 7 + today.getUTCMonth() * 31) % 120],
        ashen: false,
        seed: today.getUTCFullYear() * 10000 + (today.getUTCMonth() + 1) * 100 + today.getUTCDate(),
      };
    default: {
      const tier = Math.min(10, 2 + setup.difficulty * 2);
      const pool = RIVALS.filter((r) => r.tier === tier);
      return { rival: pool[Math.floor(Math.random() * pool.length)], ashen: false, seed: Math.floor(Math.random() * 1e9) };
    }
  }
}

function beginSetup() {
  const { rival, ashen, seed } = pickRivalAndSeed();
  pending = { rival, ashen, seed, relics: [], playerDeck: null };
  if (setup.mode.id === "draft") draftCards(0, []);
  else draftRelics(0);
}

function draftCards(round, picked) {
  if (round >= 15) {
    pending.playerDeck = picked.flatMap((c) => [c, c]);
    draftRelics(0);
    return;
  }
  const rng = mulberry32(pending.seed + round * 999);
  const pool = CATALOG.filter((c) => setup.suits.includes(c.suitIdx));
  const offer = [0, 1, 2].map(() => pool[Math.floor(rng() * pool.length)]);
  showOverlay(`<h2>Draft pick ${round + 1} / 15 — each pick enters your deck twice</h2>
    <div class="draft-row">${offer.map((c, i) => `
      <button class="relic-pick" data-pick="${i}" style="--hue:${hueOf(c.suitIdx)}">
        <b>${glyphOf(c.suitIdx)} ${esc(c.name)}</b>
        ${c.suit} · ${c.rarity}<br>cost ${c.cost} · ⚔ ${c.atk} · ♥ ${c.hp}<br>${c.keyword}
      </button>`).join("")}</div>`);
  $("overlay-card").querySelectorAll("[data-pick]").forEach((b) => b.onclick = () => {
    picked.push(offer[+b.dataset.pick]); draftCards(round + 1, picked);
  });
}

function draftRelics(round) {
  const total = setup.mode.relicDraft;
  if (round >= total) { startDuel(); return; }
  const rng = mulberry32(pending.seed * 3 + round * 4242);
  const offer = [];
  while (offer.length < 3) {
    const r = RELICS[Math.floor(rng() * RELICS.length)];
    if (!offer.includes(r) && !pending.relics.includes(r)) offer.push(r);
  }
  showOverlay(`<h2>Draft a relic (${round + 1} / ${total}) — from the 96-relic pool</h2>
    <p class="sub">Next: ${pending.ashen ? "Ashen " : ""}${esc(pending.rival.name)} · ♥ ${pending.rival.hp} · ${esc(pending.rival.rule)}</p>
    <div class="draft-row">${offer.map((r, i) => `
      <button class="relic-pick" data-relic="${i}"><b>${esc(r.name)}</b>
      tier ${r.tier}/8<br>${esc(r.text)}</button>`).join("")}</div>`);
  $("overlay-card").querySelectorAll("[data-relic]").forEach((b) => b.onclick = () => {
    pending.relics.push(offer[+b.dataset.relic]);
    const st = store.get("stats", {});
    st.relics = (st.relics || 0) + 1; store.set("stats", st);
    draftRelics(round + 1);
  });
}

function startDuel() {
  hideOverlay();
  recorded = false;
  sel = { hand: -1, lane: -1 };
  const suits = setup.mode.id === "mirror" ? pending.rival.suits : setup.suits;
  S = createDuel({
    mode: setup.mode, rival: pending.rival, ashen: pending.ashen,
    difficulty: setup.difficulty, seed: pending.seed,
    relics: pending.relics, playerSuits: suits, playerDeck: pending.playerDeck,
  });
  render();
}

function recordResult() {
  if (recorded || !S.over) return;
  recorded = true;
  const won = S.winner === "player";
  const st = store.get("stats", {});
  const prog = store.get("progress", { campaign: 0, iron: 0, endless: 0, bossrush: 0 });
  st.spoiled = (st.spoiled || 0) + S.stats.spoiled;
  st.compost = (st.compost || 0) + S.stats.compost;
  st.rotDamage = (st.rotDamage || 0) + S.stats.rotDamage;
  st.played = (st.played || 0) + S.stats.played;
  st.triggers = (st.triggers || 0) + S.stats.triggers;
  if (won) {
    st.wins = (st.wins || 0) + 1;
    if (S.rival.boss) st.bossWins = (st.bossWins || 0) + 1;
    if (S.player.hero >= S.player.maxHero) st.flawless = (st.flawless || 0) + 1;
    if (S.stats.minHp < 6) st.comeback = (st.comeback || 0) + 1;
    st.suitWins = st.suitWins || {};
    for (const s of setup.suits) st.suitWins[s] = (st.suitWins[s] || 0) + 1;
    st.suits = Object.values(st.suitWins).filter((v) => v >= 10).length;
    if (setup.mode.id === "campaign") prog.campaign = Math.min(240, prog.campaign + 1);
    if (setup.mode.id === "iron") { prog.ironRun = (prog.ironRun || 0) + 1; prog.iron = Math.max(prog.iron, prog.ironRun); }
    if (setup.mode.id === "endless") { prog.endlessRun = (prog.endlessRun || 0) + 1; prog.endless = Math.max(prog.endless, prog.endlessRun); }
    if (setup.mode.id === "bossrush") prog.bossrush = Math.min(12, prog.bossrush + 1);
  } else {
    if (setup.mode.id === "iron") prog.ironRun = 0;
    if (setup.mode.id === "endless") prog.endlessRun = 0;
  }
  st.depth = prog.campaign;
  store.set("stats", st);
  store.set("progress", prog);
}

function resultScreen() {
  recordResult();
  const won = S.winner === "player";
  showOverlay(`
    <h1 class="result-title">${won ? "★ VICTORY ★" : "✝ DEFEAT ✝"}</h1>
    <p class="sub">${won
      ? `${S.ashen ? "Ashen " : ""}${esc(S.rival.name)}'s lantern is out. Yours burns on at ♥ ${S.player.hero}.`
      : `Your lantern died on turn ${S.turn} against ${esc(S.rival.name)}.`}</p>
    <p class="sub">Turns ${S.turn} · cards spoiled ${S.stats.spoiled} · compost energy +${S.stats.compost} ·
      rot bonus attack ${S.stats.rotDamage} · units played ${S.stats.played}</p>
    <button class="big-start" id="btn-next">${won ? "Next duel ▸" : "Try again ▸"}</button>
    <button class="big-start" id="btn-menu" style="background:var(--panel2)">Back to modes</button>`);
  $("btn-next").onclick = () => beginSetup();
  $("btn-menu").onclick = () => titleScreen();
}

function collectionScreen() {
  showOverlay(`<h2>Collection — all 720 cards (6 suits × 12 ranks × 10 traits)</h2>
    <div class="pick-row">
      <input type="search" id="col-q" placeholder="search name / keyword…">
      <select id="col-suit"><option value="">all suits</option>${SUITS.map((s) => `<option>${s.name}</option>`).join("")}</select>
      <select id="col-kw"><option value="">all keywords</option>${KEYWORDS.map((k) => `<option>${k.name}</option>`).join("")}</select>
      <span id="col-count"></span>
      <button id="col-close">Close</button>
    </div>
    <div class="collection-grid" id="col-grid"></div>`);
  const draw = () => {
    const q = $("col-q").value.toLowerCase();
    const suit = $("col-suit").value, kw = $("col-kw").value;
    const list = CATALOG.filter((c) =>
      (!suit || c.suit === suit) && (!kw || c.keyword === kw) &&
      (!q || c.name.toLowerCase().includes(q) || c.keyword.toLowerCase().includes(q)));
    $("col-count").textContent = `${list.length} cards`;
    $("col-grid").innerHTML = list.map((c) => `
      <div class="mini-card" style="--hue:${hueOf(c.suitIdx)}">
        <b>${glyphOf(c.suitIdx)} ${esc(c.name)}</b>
        ${c.suit} · ${c.rarity} · cost ${c.cost}<br>⚔ ${c.atk} · ♥ ${c.hp} · ${c.keyword}
      </div>`).join("");
  };
  ["col-q", "col-suit", "col-kw"].forEach((id) => $(id).addEventListener("input", draw));
  $("col-close").onclick = () => (S ? hideOverlay() : titleScreen());
  draw();
}

function ladderScreen() {
  const prog = store.get("progress", { campaign: 0 });
  showOverlay(`<h2>Campaign ladder — 240 duels (120 rivals + 120 Ashen rematches)</h2>
    <p class="sub">Cleared ${prog.campaign}/240. ★ = the 12 bosses.</p>
    <div class="ladder-list">${CAMPAIGN.map((node, i) => `
      <div class="${i < prog.campaign ? "done" : ""} ${node.rival.boss ? "boss" : ""}">
        ${i + 1}. ${node.ashen ? "Ashen " : ""}${esc(node.rival.name)} ♥${node.rival.hp + (node.ashen ? 8 : 0)}${node.rival.boss ? " ★" : ""}${i < prog.campaign ? " ✓" : ""}
      </div>`).join("")}</div>
    <button class="big-start" id="lad-close">Close</button>`);
  $("lad-close").onclick = () => (S ? hideOverlay() : titleScreen());
}

function medalsScreen() {
  const st = store.get("stats", {});
  const names = ["Bronze", "Silver", "Gold", "Lantern"];
  let earned = 0;
  const cells = [];
  for (const f of MEDAL_FEATS) {
    f.tiers.forEach((t, i) => {
      const got = (st[f.key] || 0) >= t;
      if (got) earned++;
      cells.push(`<div class="medal ${got ? "earned" : ""}">${got ? "★" : "☆"} <b>${f.name} ${names[i]}</b><br>${st[f.key] || 0} / ${t} ${f.unit}</div>`);
    });
  }
  showOverlay(`<h2>Medals — ${earned} / 48 earned</h2>
    <div class="medal-grid">${cells.join("")}</div>
    <button class="big-start" id="med-close">Close</button>`);
  $("med-close").onclick = () => (S ? hideOverlay() : titleScreen());
}

// ------------------------------------------------------------ input

$("table").addEventListener("click", (e) => {
  if (!S || S.over) return;
  const handEl = e.target.closest("[data-hand]");
  if (handEl) {
    const i = +handEl.dataset.hand;
    sel = { hand: sel.hand === i ? -1 : i, lane: -1 };
    render();
    return;
  }
  const laneEl = e.target.closest(".lane");
  if (!laneEl) return;
  const lane = +laneEl.dataset.lane, side = laneEl.dataset.side;
  if (sel.hand >= 0 && side === "player") {
    if (playCard(S, "player", sel.hand, lane)) sel.hand = -1;
    render();
    if (S.over) resultScreen();
    return;
  }
  if (side === "player") {
    const u = S.player.lanes[lane];
    sel = { hand: -1, lane: u && !u.sick && !u.frozen && u.atk > 0 ? (sel.lane === lane ? -1 : lane) : -1 };
    render();
    return;
  }
  if (side === "foe" && sel.lane >= 0) {
    if (attack(S, "player", sel.lane, lane)) sel.lane = -1;
    render();
    if (S.over) resultScreen();
  }
});
$("rival-panel").addEventListener("click", () => {
  if (!S || S.over || sel.lane < 0) return;
  if (attack(S, "player", sel.lane, -1)) sel.lane = -1;
  render();
  if (S.over) resultScreen();
});
$("btn-end-turn").onclick = () => {
  if (!S || S.over) return;
  sel = { hand: -1, lane: -1 };
  endPlayerTurn(S);
  render();
  if (S.over) resultScreen();
};
$("btn-attack-all").onclick = () => {
  if (!S || S.over) return;
  for (let lane = 0; lane < 4; lane++) {
    const u = S.player.lanes[lane];
    if (!u || u.sick || u.frozen || u.atk <= 0) continue;
    const legal = legalTargets(S, S.player, S.foe);
    let target = -1;
    if (!legal.hero) target = legal.lanes[0];
    else {
      const f = S.foe.lanes[lane];
      if (f && u.atk >= f.hp && (f.atk < u.hp || f.atk >= 5)) target = lane;
    }
    attack(S, "player", lane, target);
    if (S.over) break;
  }
  sel = { hand: -1, lane: -1 };
  render();
  if (S.over) resultScreen();
};
document.querySelectorAll("[data-nav]").forEach((b) => b.onclick = () => {
  ({ title: titleScreen, ladder: ladderScreen, collection: collectionScreen, medals: medalsScreen })[b.dataset.nav]();
});

$("legend").innerHTML = KEYWORDS.map((k) => `<div><b>${k.name}</b> — ${k.rule}</div>`).join("");

// ------------------------------------------------------------ demo scenes
// ?scene=table|title|win|loss renders a deterministic showcase state
// (used for the store screenshots; also handy for a first look).

function demoDuel() {
  setup = { mode: MODES[0], difficulty: 2, suits: [0, 2] };
  const rival = RIVALS.find((r) => r.name === "Grandmaster Mist Accountant");
  const relics = [RELICS[11], RELICS[26], RELICS[51]]; // Rot Crown family picks
  S = createDuel({
    mode: MODES[0], rival, ashen: false, difficulty: 2, seed: 424242,
    relics, playerSuits: [0, 2], playerDeck: null,
  });
  const byId = (id) => CATALOG.find((c) => c.id === id);
  const unit = (id, atk, hp, extra = {}) => {
    const c = byId(id);
    return {
      uid: Math.floor(Math.random() * 1e9), name: c.name, suit: c.suit, suitIdx: c.suitIdx,
      atk, hp, maxHp: c.hp, keyword: c.keyword, rarity: c.rarity,
      sick: false, shield: c.keyword === "Shield", frozen: false, echoed: false, card: c, ...extra,
    };
  };
  S.turn = 7;
  S.player.hero = 23; S.player.energy = 7;
  S.foe.hero = 18;
  S.foe.lanes = [
    unit("mist-7-velvet", 7, 6),
    unit("tide-9-iron", 6, 12),
    null,
    unit("mist-5-glass", 8, 3),
  ];
  S.player.lanes = [
    unit("ember-8-ashen", 11, 7),
    unit("thorn-10-verdant", 9, 11),
    unit("ember-6-storm", 8, 6),
    null,
  ];
  S.player.hand = [
    { ...byId("thorn-9-bone"), rot: 3 },
    { ...byId("ember-4-hollow"), rot: 2 },
    { ...byId("thorn-12-umbral"), rot: 1 },
    { ...byId("ember-7-velvet"), rot: 0 },
    { ...byId("thorn-5-gilded"), rot: 0 },
  ];
  S.foe.hand = S.foe.hand.slice(0, 4);
  S.stats.spoiled = 3; S.stats.compost = 3;
  S.log = [
    "Grandmaster Mist Accountant lights their lantern. Your cards Rot one turn faster.",
    "— Turn 6: your lantern burns (6 energy).",
    "You play Ashen Captain of Ember (11/7, Rot 3) in lane 1.",
    "A Thorn Guard falls and sprouts.",
    "Glass Warden of Mist hits you for 8.",
    "Velvet Oracle of Mist trades with Verdant Champion of Thorn.",
    "— Turn 7: your lantern burns (7 energy).",
    "Bone Revenant of Thorn is at Rot 3 — one more turn and it spoils!",
  ];
  sel = { hand: 0, lane: -1 };
  render();
}

const scene = new URLSearchParams(location.search).get("scene");
if (scene === "table") {
  demoDuel();
} else if (scene === "win" || scene === "loss") {
  demoDuel();
  S.over = true;
  S.winner = scene === "win" ? "player" : "foe";
  if (scene === "win") S.foe.hero = 0; else S.player.hero = 0;
  S.stats.played = 14; S.stats.rotDamage = 21;
  render();
  resultScreen();
} else {
  demoDuel();       // table visible behind the title overlay
  titleScreen();
}

})();
