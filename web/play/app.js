/* Family Battle Pass — /play/ UI. Depends on core.js (window.BP). */
(function () {
  'use strict';
  var BP = window.BP;
  var $ = function (id) { return document.getElementById(id); };
  var S = BP.Store.load();
  var tick = null;

  function esc(t) { return String(t == null ? '' : t).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
  function save() { BP.Store.save(S); }
  function fmtClock(ms) { var t = Math.floor(ms / 1000); var m = Math.floor(t / 60), s = t % 60; return (m < 10 ? '0' : '') + m + ':' + (s < 10 ? '0' : '') + s; }
  var GIORNI = ['domenica', 'lunedì', 'martedì', 'mercoledì', 'giovedì', 'venerdì', 'sabato'];
  var MESI = ['gen', 'feb', 'mar', 'apr', 'mag', 'giu', 'lug', 'ago', 'set', 'ott', 'nov', 'dic'];
  function dayLabel(k) {
    var today = BP.dayKey();
    if (k === today) return 'Oggi';
    if (k === BP.addDays(today, -1)) return 'Ieri';
    var p = k.split('-'), d = new Date(+p[0], +p[1] - 1, +p[2]);
    return GIORNI[d.getDay()] + ' ' + d.getDate() + ' ' + MESI[d.getMonth()];
  }

  // ------------------------------------------------------------ feedback
  var toastT = null;
  function toast(msg) {
    var t = $('toast'); t.textContent = msg; t.classList.add('show');
    clearTimeout(toastT); toastT = setTimeout(function () { t.classList.remove('show'); }, 2200);
  }

  // Run a mutation, then celebrate XP gained and tiers crossed.
  function act(fn) {
    var before = BP.tierInfo(BP.totalXp(S)).tier;
    var evs = fn() || [];
    save();
    var gained = evs.reduce(function (a, e) { return a + (e.xp || 0); }, 0);
    var after = BP.tierInfo(BP.totalXp(S)).tier;
    render();
    if (gained > 0) toast('+' + gained + ' XP' + (evs.length > 1 ? ' ⭐' : ''));
    if (after > before) setTimeout(function () { levelUp(before, after); }, 700);
    return evs;
  }

  function levelUp(from, to) {
    var rewards = BP.TIER_REWARDS.filter(function (r) { return r.tier > from && r.tier <= to; });
    $('lu-tier').textContent = to;
    $('lu-reward').innerHTML = rewards.length
      ? rewards.map(function (r) { return r.icon + ' ' + esc(r.label); }).join('<br>')
      : 'Continua così! Prossimo premio al tier ' + nextReward(to).tier;
    $('levelup').classList.remove('hidden');
    confetti();
  }
  function nextReward(t) { return BP.TIER_REWARDS.filter(function (r) { return r.tier > t; })[0] || { tier: BP.RULES.tiers }; }

  function confetti() {
    var c = $('confetti'), ctx = c.getContext('2d');
    c.width = innerWidth; c.height = innerHeight;
    var cols = ['#ffe94d', '#34e7ff', '#ff4fd8', '#3dffa2', '#ffffff'];
    var ps = []; for (var i = 0; i < 140; i++) ps.push({ x: c.width / 2, y: c.height / 3, vx: (Math.random() - .5) * 14, vy: Math.random() * -14 - 4, s: 4 + Math.random() * 6, c: cols[i % cols.length], r: Math.random() * 6 });
    var n = 0;
    (function frame() {
      ctx.clearRect(0, 0, c.width, c.height);
      ps.forEach(function (p) { p.vy += .35; p.x += p.vx; p.y += p.vy; p.r += .2; ctx.save(); ctx.translate(p.x, p.y); ctx.rotate(p.r); ctx.fillStyle = p.c; ctx.fillRect(-p.s / 2, -p.s / 2, p.s, p.s * .6); ctx.restore(); });
      if (++n < 160 && !$('levelup').classList.contains('hidden')) requestAnimationFrame(frame); else ctx.clearRect(0, 0, c.width, c.height);
    })();
  }

  // ------------------------------------------------------------ render
  function renderHud() {
    var xp = BP.totalXp(S), ti = BP.tierInfo(xp), st = BP.streak(S), co = BP.coins(S);
    $('season-name').textContent = BP.SEASON.name + ' · ' + BP.SEASON.theme;
    $('tier').textContent = ti.tier;
    $('tier-next').textContent = ti.max ? '★' : ti.tier + 1;
    $('tier-fill').style.width = ti.pct + '%';
    $('tier-label').textContent = ti.max ? 'PASS COMPLETATO!' : ti.into + ' / ' + ti.need + ' XP';
    $('streak').textContent = st.count;
    $('chip-streak').classList.toggle('cold', !st.activeToday);
    $('coins').textContent = co.balance;
  }

  function renderQuests() {
    var q = BP.quests(S);
    $('quests').innerHTML = q.list.map(function (x) {
      var pct = Math.round(100 * x.progress / x.target);
      var label = x.href ? '<a href="' + esc(x.href) + '">' + esc(x.label) + ' ↗</a>' : esc(x.label);
      var right = x.done ? '<div class="q-check">✅</div>'
        : x.auto ? '<a class="btn small" href="' + esc(x.href) + '">Vai ↗</a>'
        : x.manual ? '<button class="btn small" data-manual="' + esc(x.id) + '">Fatto!</button>'
        : '<div class="q-xp">' + x.progress + '/' + x.target + ' min</div>';
      return '<div class="quest' + (x.done ? ' done' : '') + '"><div class="q-icon">' + x.icon + '</div>' +
        '<div class="q-main"><div class="q-label">' + label + '</div><div class="q-prog"><i style="width:' + pct + '%"></i></div></div>' + right + '</div>';
    }).join('');
    var left = q.list.filter(function (x) { return !x.done; }).length;
    var h = $('bonus-hint');
    h.classList.toggle('got', q.bonusGiven);
    h.textContent = q.bonusGiven ? '⭐ Bonus di oggi preso: +' + BP.RULES.questBonusXp + ' XP!' : 'Completa tutte e 3 → bonus +' + BP.RULES.questBonusXp + ' XP (' + left + ' rimast' + (left === 1 ? 'a' : 'e') + ')';
  }

  function renderTimer() {
    var running = !!S.timer;
    $('timer-pick').classList.toggle('hidden', running);
    $('timer-run').classList.toggle('hidden', !running);
    var d = BP.dayKey(), p = BP.timerMinutesOn(S, d, 'piano'), m = BP.timerMinutesOn(S, d, 'math');
    var cap = BP.RULES.timerDailyCapMin;
    $('timer-today').textContent = 'Oggi: 🎹 ' + p + '/' + cap.piano + ' min · ➗ ' + m + '/' + cap.math + ' min';
    clearInterval(tick);
    if (running) {
      $('timer-what').textContent = BP.TYPES[S.timer.type].icon + ' ' + BP.TYPES[S.timer.type].label + ' in corso…';
      var upd = function () {
        var ms = Date.now() - S.timer.startedAt, min = Math.floor(ms / 60000);
        var already = BP.timerMinutesOn(S, BP.dayKey(), S.timer.type);
        var countable = Math.max(0, Math.min(min, cap[S.timer.type] - already));
        var xp = Math.floor((already + countable) * 10 / 15) - Math.floor(already * 10 / 15);
        $('timer-clock').textContent = fmtClock(ms);
        $('timer-xp').textContent = (already + min >= cap[S.timer.type]) ? 'Limite di oggi raggiunto 💪' : '+' + xp + ' XP';
      };
      upd(); tick = setInterval(upd, 1000);
    }
  }

  function renderStreak() {
    var st = BP.streak(S);
    var msg = st.count === 0 ? 'Fai una missione oggi per iniziare una serie!'
      : st.activeToday ? 'Serie salva per oggi. Torna domani!' : '⚠️ Gioca oggi per non perdere la serie!';
    var next = Object.keys(BP.RULES.streakBonus).map(Number).filter(function (m) { return m > st.count; })[0];
    $('streak-card').innerHTML = '<div class="big">' + (st.count ? '🔥' : '🧊') + '</div><div><div class="t">Serie: ' + st.count + ' giorn' + (st.count === 1 ? 'o' : 'i') + '</div>' +
      '<div class="s">' + msg + '</div>' +
      '<div class="s">🧊 Salva-serie questa settimana: ' + st.freezeLeft + (next ? ' · Bonus a ' + next + ' giorni: +' + BP.RULES.streakBonus[next] + ' XP' : '') + '</div></div>';
  }

  function renderPass() {
    var ti = BP.tierInfo(BP.totalXp(S));
    var nr = nextReward(ti.tier);
    $('pass-sub').textContent = ti.max ? 'Hai completato il Pass! 👑' : 'Prossimo premio al tier ' + nr.tier + ' · ' + BP.SEASON.start.split('-').reverse().join('/') + ' → ' + BP.SEASON.end.split('-').reverse().join('/');
    var rewards = {}; BP.TIER_REWARDS.forEach(function (r) { rewards[r.tier] = r; });
    var html = '';
    for (var t = 1; t <= BP.RULES.tiers; t++) {
      var r = rewards[t], got = t <= ti.tier, cur = t === ti.tier + 1;
      if (!r && !cur && t % 5 !== 0 && t !== 1) continue; // keep the track short: rewards, every 5th, current
      html += '<div class="tier-row' + (r ? ' reward' : '') + (got ? ' got' : ' locked') + (cur ? ' current' : '') + '" id="tr-' + t + '">' +
        '<div class="n">' + t + '</div>' + (r ? '<div class="ic">' + r.icon + '</div>' : '') +
        '<div class="r">' + (r ? esc(r.label) : 'Tier ' + t) + '<small>' + (got ? '✅ Sbloccato' : cur ? 'Ci sei quasi! ' + ti.into + '/' + ti.need + ' XP' : (t * BP.RULES.xpPerTier) + ' XP') + '</small></div></div>';
    }
    $('track').innerHTML = html;
  }

  function renderShop() {
    var bal = BP.coins(S).balance;
    $('shop').innerHTML = BP.SHOP.map(function (it) {
      var c = BP.canRedeem(S, it.id);
      var lim = it.perDay ? 'max ' + it.perDay + ' al giorno' : it.perWeek ? '1 a settimana' : '';
      return '<div class="item"><div class="ic">' + it.icon + '</div><div class="l">' + esc(it.label) + '<small>' + lim + (c.ok ? '' : ' · ' + esc(c.why)) + '</small></div>' +
        '<button class="btn small" data-buy="' + it.id + '"' + (c.ok ? '' : ' disabled') + '>🪙 ' + it.cost + '</button></div>';
    }).join('') + '<p class="note" style="text-align:center">Saldo: 🪙 ' + bal + ' · 1 moneta ogni 10 XP</p>';
    var reqs = S.redemptions.slice().reverse().slice(0, 15);
    var lab = { pending: '⏳ in attesa', approved: '✅ approvato', rejected: '❌ rifiutato' };
    $('requests').innerHTML = reqs.length ? reqs.map(function (r) {
      return '<div class="req">' + r.icon + ' ' + esc(r.label) + '<span class="st ' + r.status + '">' + lab[r.status] + '</span></div>';
    }).join('') : '<div class="empty">Nessuna richiesta ancora</div>';
  }

  function renderLog() {
    var xp = BP.totalXp(S);
    var mins = S.events.reduce(function (a, e) { return a + (e.minutes || 0); }, 0);
    var days = {}; S.events.forEach(function (e) { days[e.day] = 1; });
    $('stats').innerHTML = '<div class="stat"><b>' + xp + '</b><span>XP TOTALI</span></div><div class="stat"><b>' + Math.round(mins / 6) / 10 + 'h</b><span>PIANO + MATE</span></div><div class="stat"><b>' + Object.keys(days).length + '</b><span>GIORNI ATTIVI</span></div>';
    var evs = S.events.slice().sort(function (a, b) { return b.ts - a.ts; }).slice(0, 80);
    if (!evs.length) { $('log').innerHTML = '<div class="empty">Ancora niente qui. Inizia una missione! 🚀</div>'; return; }
    var html = '', last = null;
    evs.forEach(function (e) {
      if (e.day !== last) { html += '<div class="logday">' + dayLabel(e.day) + '</div>'; last = e.day; }
      html += '<div class="logrow">' + (BP.TYPES[e.type] ? BP.TYPES[e.type].icon : '•') + ' ' + esc(e.label) + '<span class="x">+' + (e.xp || 0) + '</span></div>';
    });
    $('log').innerHTML = html;
  }

  function render() { renderHud(); renderQuests(); renderTimer(); renderStreak(); renderPass(); renderShop(); renderLog(); }

  // ------------------------------------------------------------ parent area (local PIN; replaced by Cognito in phase 1b)
  function sha(t) {
    return crypto.subtle.digest('SHA-256', new TextEncoder().encode('bp-salt:' + t)).then(function (b) {
      return Array.from(new Uint8Array(b)).map(function (x) { return x.toString(16).padStart(2, '0'); }).join('');
    });
  }
  var parentOk = false;
  function renderParent() {
    var body = $('parent-body');
    if (!parentOk) {
      var first = !S.pinHash;
      body.innerHTML = '<p class="note">' + (first ? 'Primo accesso: scegli un PIN genitori (almeno 4 cifre).' : 'Inserisci il PIN genitori.') + '</p>' +
        '<div class="pin"><input id="pin" type="password" inputmode="numeric" autocomplete="off" maxlength="8"><button class="btn small" id="pin-go">OK</button></div>' +
        '<p class="note">Versione di prova: dati e PIN restano su questo dispositivo.</p>';
      $('pin').focus();
      $('pin-go').onclick = function () {
        var v = $('pin').value.trim();
        if (!/^\d{4,8}$/.test(v)) { toast('PIN: 4–8 cifre'); return; }
        sha(v).then(function (h) {
          if (first) { S.pinHash = h; save(); parentOk = true; }
          else if (h === S.pinHash) parentOk = true;
          else { toast('PIN sbagliato'); return; }
          renderParent();
        });
      };
      return;
    }
    var pend = S.redemptions.filter(function (r) { return r.status === 'pending'; });
    body.innerHTML = '<h3 class="h small">Richieste da approvare</h3>' +
      (pend.length ? pend.map(function (r) {
        return '<div class="req">' + r.icon + ' ' + esc(r.label) + ' · 🪙' + r.cost + '<div class="row-actions"><button class="btn small" data-approve="' + r.id + '">✓</button><button class="btn small stop" data-reject="' + r.id + '">✕</button></div></div>';
      }).join('') : '<div class="empty">Nessuna richiesta in attesa 👍</div>') +
      '<h3 class="h small">Riepilogo</h3><p class="note">XP: ' + BP.totalXp(S) + ' · Tier ' + BP.tierInfo(BP.totalXp(S)).tier + ' · Monete: ' + BP.coins(S).balance + ' · Serie: ' + BP.streak(S).count + '</p>' +
      '<p class="note">Il rifiuto restituisce le monete.</p>';
  }

  // ------------------------------------------------------------ events
  document.addEventListener('click', function (ev) {
    var b = ev.target.closest('button'); if (!b) return;
    if (b.dataset.tab) {
      document.querySelectorAll('.tabbtn').forEach(function (x) { x.classList.toggle('active', x === b); });
      document.querySelectorAll('.tab').forEach(function (x) { x.classList.toggle('active', x.id === 'tab-' + b.dataset.tab); });
      if (b.dataset.tab === 'pass') { var cur = document.querySelector('.tier-row.current'); if (cur) cur.scrollIntoView({ block: 'center' }); }
      else window.scrollTo(0, 0);
    }
    else if (b.dataset.start) { S.timer = { type: b.dataset.start, startedAt: Date.now() }; save(); renderTimer(); }
    else if (b.id === 'timer-stop') {
      var t = S.timer, min = Math.round((Date.now() - t.startedAt) / 60000);
      S.timer = null;
      if (min < BP.RULES.minTimerMin) { save(); renderTimer(); toast('Troppo breve! Almeno 1 minuto'); return; }
      act(function () { return BP.logTimer(S, t.type, min); });
    }
    else if (b.id === 'timer-cancel') { if (confirm('Annullare il timer senza salvare?')) { S.timer = null; save(); renderTimer(); } }
    else if (b.dataset.manual) act(function () { return BP.completeManualQuest(S, b.dataset.manual); });
    else if (b.dataset.buy) {
      var it = BP.SHOP.filter(function (i) { return i.id === b.dataset.buy; })[0];
      if (!confirm('Usare ' + it.cost + ' monete per: ' + it.label + '?')) return;
      var r = BP.redeem(S, b.dataset.buy);
      if (r.ok) { save(); render(); toast('Richiesta inviata! ⏳'); } else toast(r.why);
    }
    else if (b.id === 'lu-ok') $('levelup').classList.add('hidden');
    else if (b.id === 'parent-open') { parentOk = false; $('parent').classList.remove('hidden'); renderParent(); }
    else if (b.id === 'parent-close') { parentOk = false; $('parent').classList.add('hidden'); }
    else if (b.dataset.approve || b.dataset.reject) {
      var id = b.dataset.approve || b.dataset.reject;
      S.redemptions.forEach(function (r) { if (r.id === id) r.status = b.dataset.approve ? 'approved' : 'rejected'; });
      save(); renderParent(); render();
    }
  });

  // Keep in sync with XP earned on study pages in other tabs, and when returning to the app.
  window.addEventListener('storage', function (e) { if (e.key === 'bp:v1') { S = BP.Store.load(); render(); } });
  document.addEventListener('visibilitychange', function () { if (!document.hidden) { S = BP.Store.load(); render(); } });

  render();
})();
