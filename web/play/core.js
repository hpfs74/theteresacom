/* Family Battle Pass — core rules + storage.
 * Pure rules live here so the /play/ app, xp.js (study pages) and tests share one source of truth.
 * Storage: localStorage (same origin as the study pages). Phase 2 swaps `Store` for the API.
 * All totals (XP, coins, streak, quests) are DERIVED from the event log — never stored — so they
 * can't drift.
 */
(function (root) {
  'use strict';

  // ---------------------------------------------------------------- config
  var RULES = {
    tiers: 50,
    xpPerTier: 100,
    coinPerXp: 0.1,                         // 1 coin every 10 XP
    timerXpPer15: 10,                       // piano / math: 10 XP per 15 min (pro-rata)
    timerDailyCapMin: { piano: 60, math: 60 },
    minTimerMin: 1,
    questTargetMin: 15,
    questBonusXp: 20,
    planXp: 5,
    quizBaseXp: 10, quizMaxXp: 25,
    flashcardsXp: 5,
    streakBonus: { 3: 15, 7: 40, 14: 100, 21: 150 },
    freezesPerWeek: 1
  };

  var SEASON = {
    n: 0,
    name: 'Stagione 0 · Prova',
    theme: 'Antica Roma',
    start: '2026-12-14',
    end: '2027-01-10'
  };

  var TIER_REWARDS = [
    { tier: 5,  icon: '🎨', label: 'Nuova skin per il Pass' },
    { tier: 10, icon: '🍕', label: 'Scegli la cena del venerdì' },
    { tier: 15, icon: '🏅', label: 'Titolo: Maestra del Piano' },
    { tier: 25, icon: '💎', label: '800 V-Bucks o 400 Robux' },
    { tier: 35, icon: '🥟', label: 'Uscita dim sum, scegli tu il giorno' },
    { tier: 50, icon: '👑', label: 'Premio di stagione (lo scegli tu!)' }
  ];

  var SHOP = [
    { id: 'game15',  icon: '🎮', label: '15 min di videogiochi in più', cost: 10, perDay: 4 },
    { id: 'dinner',  icon: '🍝', label: 'Scegli la cena del venerdì',   cost: 30, perWeek: 1 },
    { id: 'chore',   icon: '🧹', label: 'Salta un lavoretto di casa',   cost: 25, perWeek: 1 },
    { id: 'movie',   icon: '🎬', label: 'Scegli il film di famiglia',   cost: 20, perWeek: 1 }
  ];

  // Rotating third quest: study pages on theteresa.com + generic tasks.
  // auto: true → the page reports completion via /play/xp.js (no self-reported "Fatto!" button).
  // Math pages appear twice so geometry comes up more often.
  var ROTATING = [
    { id: 'q-geo-misto',   label: 'Quiz: geometria mista',            href: '/geometria-misto-quiz.html', auto: true },
    { id: 'q-trapezi',     label: 'Quiz: i trapezi',                  href: '/geometria-trapezi.html', auto: true },
    { id: 'q-parall',      label: 'Quiz: i parallelogrammi',          href: '/geometria-parallelogrammi.html', auto: true },
    { id: 'q-geo-u2',      label: 'Quiz: geometria U2',               href: '/geometria-u2.html', auto: true },
    { id: 'q-geo-u3',      label: 'Quiz: geometria U3',               href: '/geometria-u3.html', auto: true },
    { id: 'q-geo-misto2',  label: 'Quiz: geometria mista',            href: '/geometria-misto-quiz.html', auto: true },
    { id: 'q-trapezi2',    label: 'Quiz: i trapezi',                  href: '/geometria-trapezi.html', auto: true },
    { id: 'q-storia-quiz', label: 'Quiz: storia',                     href: '/futures-storia-quiz.html', auto: true },
    { id: 'q-comuni',      label: 'Quiz: la società comunale',        href: '/societa-comunale.html', auto: true },
    { id: 'q-chiesa',      label: 'Quiz: la Chiesa nel Medioevo',     href: '/chiesa-medioevo.html', auto: true },
    { id: 'q-cellula',     label: 'Quiz: la cellula',                 href: '/scienze-u1-cellula.html', auto: true },
    { id: 'q-materia',     label: 'Quiz: la materia',                 href: '/scienze-a-u2-materia.html', auto: true },
    { id: 'q-grammatica',  label: 'Quiz: gli aggettivi',              href: '/grammatica-aggettivi.html', auto: true },
    { id: 'q-odissea',     label: "Quiz: l'Odissea",                  href: '/epica-odissea.html', auto: true },
    { id: 'q-storia-fc',   label: 'Flashcard di storia',              href: '/futures-storia-flashcards.html' },
    { id: 'q-leggi',       label: 'Leggi 20 minuti un libro',         href: null },
    { id: 'q-compiti',     label: 'Finisci i compiti di oggi',        href: null }
  ];

  var TYPES = {
    piano:      { icon: '🎹', label: 'Piano' },
    math:       { icon: '➗', label: 'Matematica' },
    quiz:       { icon: '📝', label: 'Quiz' },
    flashcards: { icon: '🃏', label: 'Flashcard' },
    plan:       { icon: '✅', label: 'Missione' },
    bonus:      { icon: '⭐', label: 'Bonus missioni' },
    streak:     { icon: '🔥', label: 'Bonus serie' }
  };
  var ACTIVE_TYPES = { piano: 1, math: 1, quiz: 1, flashcards: 1, plan: 1 };

  // ---------------------------------------------------------------- dates (local time)
  function pad(n) { return (n < 10 ? '0' : '') + n; }
  function dayKey(d) { d = d ? new Date(d) : new Date(); return d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate()); }
  function parseDay(k) { var p = k.split('-'); return new Date(+p[0], +p[1] - 1, +p[2]); }
  function addDays(k, n) { var d = parseDay(k); d.setDate(d.getDate() + n); return dayKey(d); }
  function weekKey(k) { // Monday-based week id: date of that Monday
    var d = parseDay(k); var wd = (d.getDay() + 6) % 7; d.setDate(d.getDate() - wd); return dayKey(d);
  }
  function hash(s) { var h = 0; for (var i = 0; i < s.length; i++) { h = (h * 31 + s.charCodeAt(i)) | 0; } return Math.abs(h); }

  // ---------------------------------------------------------------- storage
  var KEY = 'bp:v1';
  function emptyState() {
    return { v: 1, player: 'Teresa', events: [], timer: null, redemptions: [], pinHash: null };
  }
  var Store = {
    load: function () {
      try { var s = JSON.parse(root.localStorage.getItem(KEY)); if (s && s.v === 1) return s; } catch (e) {}
      return emptyState();
    },
    save: function (s) { root.localStorage.setItem(KEY, JSON.stringify(s)); }
  };

  // ---------------------------------------------------------------- derived values
  function sum(arr, f) { var t = 0; for (var i = 0; i < arr.length; i++) t += f(arr[i]); return t; }
  function eventsOn(s, day) { return s.events.filter(function (e) { return e.day === day; }); }

  function totalXp(s) { return sum(s.events, function (e) { return e.xp || 0; }); }

  function tierInfo(xp) {
    var tier = Math.min(RULES.tiers, Math.floor(xp / RULES.xpPerTier));
    var into = tier >= RULES.tiers ? RULES.xpPerTier : xp - tier * RULES.xpPerTier;
    return { tier: tier, into: into, need: RULES.xpPerTier, pct: Math.round(100 * into / RULES.xpPerTier), max: tier >= RULES.tiers };
  }

  function coins(s) {
    var earned = Math.floor(totalXp(s) * RULES.coinPerXp);
    var spent = sum(s.redemptions, function (r) { return r.status === 'rejected' ? 0 : r.cost; });
    return { earned: earned, spent: spent, balance: earned - spent };
  }

  function timerMinutesOn(s, day, type) {
    return sum(eventsOn(s, day), function (e) { return e.type === type ? (e.minutes || 0) : 0; });
  }

  function timerXp(minutesCounted) { return Math.floor(minutesCounted * RULES.timerXpPer15 / 15); }

  function activeDays(s) {
    var set = {};
    s.events.forEach(function (e) { if (ACTIVE_TYPES[e.type]) set[e.day] = true; });
    return set;
  }

  // Streak: consecutive active days ending today (or yesterday if today isn't active yet).
  // One missed day per Monday-week is forgiven (streak freeze); frozen days don't add to the count.
  function streak(s, today) {
    today = today || dayKey();
    var days = activeDays(s);
    var cursor = days[today] ? today : addDays(today, -1);
    var count = 0, start = null, frozen = [], usedFreeze = {};
    for (var i = 0; i < 400; i++) {
      if (days[cursor]) { count++; start = cursor; }
      else {
        var wk = weekKey(cursor);
        var used = usedFreeze[wk] || 0;
        // only freeze a gap if there is activity before it (otherwise the streak simply ends)
        var prev = addDays(cursor, -1);
        // (also when the gap is yesterday and today isn't played yet: streak is "at risk", not lost)
        var gapIsYesterday = !days[today] && cursor === addDays(today, -1);
        if ((count > 0 || gapIsYesterday) && used < RULES.freezesPerWeek && days[prev]) { usedFreeze[wk] = used + 1; frozen.push(cursor); }
        else break;
      }
      cursor = addDays(cursor, -1);
    }
    var freezeLeftThisWeek = RULES.freezesPerWeek - (usedFreeze[weekKey(today)] || 0);
    return { count: count, start: start, frozen: frozen, activeToday: !!days[today], freezeLeft: Math.max(0, freezeLeftThisWeek) };
  }

  function rotatingFor(day) { return ROTATING[hash(day) % ROTATING.length]; }

  function quests(s, day) {
    day = day || dayKey();
    var piano = timerMinutesOn(s, day, 'piano');
    var math = timerMinutesOn(s, day, 'math');
    var rot = rotatingFor(day);
    var rotDone = eventsOn(s, day).some(function (e) { return e.ref === rot.id || (rot.href && e.ref && rot.href.indexOf(e.ref) >= 0 && (e.type === 'quiz' || e.type === 'flashcards')); });
    var list = [
      { id: 'piano', icon: '🎹', label: 'Suona il piano 15 minuti', progress: Math.min(piano, RULES.questTargetMin), target: RULES.questTargetMin, done: piano >= RULES.questTargetMin, timer: 'piano' },
      { id: 'math',  icon: '➗', label: 'Matematica 15 minuti',     progress: Math.min(math, RULES.questTargetMin),  target: RULES.questTargetMin, done: math >= RULES.questTargetMin,  timer: 'math' },
      { id: rot.id,  icon: rot.auto ? '📝' : '📚', label: rot.label, href: rot.href, progress: rotDone ? 1 : 0, target: 1, done: rotDone, manual: !rot.auto, auto: !!rot.auto }
    ];
    var bonusGiven = eventsOn(s, day).some(function (e) { return e.type === 'bonus'; });
    return { day: day, list: list, allDone: list.every(function (q) { return q.done; }), bonusGiven: bonusGiven };
  }

  // ---------------------------------------------------------------- mutations (return list of new events)
  function push(s, ev) {
    ev.ts = ev.ts || Date.now();
    ev.day = ev.day || dayKey(ev.ts);
    ev.id = ev.id || (ev.ts.toString(36) + Math.random().toString(36).slice(2, 6));
    s.events.push(ev);
    return ev;
  }

  // After any activity: award quest bonus and streak milestones exactly once.
  function settle(s, now) {
    var out = [];
    var day = dayKey(now);
    var q = quests(s, day);
    if (q.allDone && !q.bonusGiven) out.push(push(s, { type: 'bonus', xp: RULES.questBonusXp, label: 'Tutte le missioni del giorno!', ts: now }));
    var st = streak(s, day);
    Object.keys(RULES.streakBonus).forEach(function (m) {
      m = +m;
      var ref = 'streak-' + st.start + '-' + m;
      if (st.count >= m && !s.events.some(function (e) { return e.ref === ref; })) {
        out.push(push(s, { type: 'streak', xp: RULES.streakBonus[m], ref: ref, label: 'Serie di ' + m + ' giorni!', ts: now }));
      }
    });
    return out;
  }

  function logTimer(s, type, minutes, now) {
    now = now || Date.now();
    var day = dayKey(now);
    minutes = Math.max(0, Math.round(minutes));
    if (minutes < RULES.minTimerMin) return [];
    var already = timerMinutesOn(s, day, type);
    var countable = Math.max(0, Math.min(minutes, RULES.timerDailyCapMin[type] - already));
    // XP is computed on the cumulative counted minutes so pro-rata rounding never loses points
    var xp = timerXp(already + countable) - timerXp(already);
    var ev = push(s, { type: type, minutes: countable, rawMinutes: minutes, xp: xp, label: TYPES[type].label + ' · ' + minutes + ' min', ts: now });
    return [ev].concat(settle(s, now));
  }

  // Quiz / flashcards from study pages. Same ref same day: 1st full XP, 2nd–3rd half, then 0.
  function logStudy(s, type, ref, score, total, title, now) {
    now = now || Date.now();
    var day = dayKey(now);
    var base;
    if (type === 'quiz') {
      var correct = Math.max(0, Math.min(score || 0, total || 0));
      base = Math.min(RULES.quizMaxXp, RULES.quizBaseXp + correct);
    } else base = RULES.flashcardsXp;
    var repeats = eventsOn(s, day).filter(function (e) { return e.ref === ref && e.type === type; }).length;
    var xp = repeats === 0 ? base : repeats < 3 ? Math.floor(base / 2) : 0;
    var label = (title || ref) + (type === 'quiz' && total ? ' · ' + (score || 0) + '/' + total : '');
    var ev = push(s, { type: type, ref: ref, xp: xp, label: label, ts: now });
    return [ev].concat(settle(s, now));
  }

  function completeManualQuest(s, questId, now) {
    now = now || Date.now();
    var day = dayKey(now);
    if (eventsOn(s, day).some(function (e) { return e.ref === questId; })) return [];
    var rot = ROTATING.filter(function (r) { return r.id === questId; })[0];
    if (rot && rot.auto) return [];   // auto quests only complete by actually finishing the page
    var ev = push(s, { type: 'plan', ref: questId, xp: RULES.planXp, label: rot ? rot.label : questId, ts: now });
    return [ev].concat(settle(s, now));
  }

  function canRedeem(s, itemId, now) {
    now = now || Date.now();
    var item = SHOP.filter(function (i) { return i.id === itemId; })[0];
    if (!item) return { ok: false, why: 'Oggetto sconosciuto' };
    var day = dayKey(now), wk = weekKey(day);
    var mine = s.redemptions.filter(function (r) { return r.item === itemId && r.status !== 'rejected'; });
    if (item.perDay && mine.filter(function (r) { return r.day === day; }).length >= item.perDay) return { ok: false, why: 'Limite di oggi raggiunto' };
    if (item.perWeek && mine.filter(function (r) { return weekKey(r.day) === wk; }).length >= item.perWeek) return { ok: false, why: 'Già preso questa settimana' };
    if (coins(s).balance < item.cost) return { ok: false, why: 'Monete insufficienti' };
    return { ok: true, item: item };
  }

  function redeem(s, itemId, now) {
    now = now || Date.now();
    var c = canRedeem(s, itemId, now);
    if (!c.ok) return c;
    var r = { id: now.toString(36), item: itemId, label: c.item.label, icon: c.item.icon, cost: c.item.cost, ts: now, day: dayKey(now), status: 'pending' };
    s.redemptions.push(r);
    return { ok: true, redemption: r };
  }

  var api = {
    RULES: RULES, SEASON: SEASON, TIER_REWARDS: TIER_REWARDS, SHOP: SHOP, ROTATING: ROTATING, TYPES: TYPES,
    Store: Store, emptyState: emptyState,
    dayKey: dayKey, addDays: addDays, weekKey: weekKey,
    totalXp: totalXp, tierInfo: tierInfo, coins: coins, streak: streak, quests: quests,
    timerMinutesOn: timerMinutesOn,
    logTimer: logTimer, logStudy: logStudy, completeManualQuest: completeManualQuest,
    canRedeem: canRedeem, redeem: redeem
  };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.BP = api;
})(typeof window !== 'undefined' ? window : globalThis);
