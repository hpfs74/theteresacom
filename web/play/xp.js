/* Family Battle Pass — drop-in for study pages.
 *   <script src="/play/xp.js" data-ref="geometria-misto-quiz" data-type="quiz"></script>
 * Then on the result screen:  XP.complete({ score: 8, total: 10 })   (flashcards: XP.complete())
 * Loads /play/core.js, records the event in localStorage (shared with /play/), shows a toast.
 */
(function () {
  'use strict';
  var me = document.currentScript;
  var cfg = {
    ref: (me && me.dataset.ref) || location.pathname.replace(/^\/|\.html$/g, '') || 'index',
    type: (me && me.dataset.type) || 'quiz'
  };
  var queue = [];
  var ready = false;

  function load(cb) {
    if (window.BP) return cb();
    var s = document.createElement('script');
    s.src = '/play/core.js';
    s.onload = cb;
    document.head.appendChild(s);
  }

  function toast(text) {
    var t = document.createElement('a');
    t.href = '/play/';
    t.textContent = text;
    t.style.cssText = 'position:fixed;left:50%;top:16px;transform:translateX(-50%);z-index:99999;' +
      'font:800 20px/1.2 "Arial Black",system-ui,sans-serif;color:#2a1600;text-decoration:none;' +
      'background:linear-gradient(180deg,#ffe94d,#ffb800);padding:10px 18px;border-radius:14px;' +
      'box-shadow:0 8px 24px rgba(0,0,0,.35);white-space:nowrap;transition:opacity .4s';
    document.body.appendChild(t);
    setTimeout(function () { t.style.opacity = '0'; }, 3200);
    setTimeout(function () { t.remove(); }, 3700);
  }

  function record(opts) {
    var BP = window.BP;
    var s = BP.Store.load();
    var evs = BP.logStudy(s, cfg.type, cfg.ref, opts.score, opts.total, opts.title || document.title.replace(/^[^\wÀ-ú]+/, '').slice(0, 60));
    BP.Store.save(s);
    var xp = evs.reduce(function (a, e) { return a + (e.xp || 0); }, 0);
    toast(xp > 0 ? '+' + xp + ' XP 🎮 Vai al Pass →' : 'Già fatto oggi 👍 Vai al Pass →');
  }

  window.XP = {
    complete: function (opts) { opts = opts || {}; if (ready) record(opts); else queue.push(opts); }
  };

  load(function () { ready = true; queue.splice(0).forEach(record); });
})();
