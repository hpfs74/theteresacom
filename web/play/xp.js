/* Family Battle Pass — drop-in for study pages.
 *
 *   <script src="/play/xp.js"></script>            ← auto mode (recommended)
 *
 * Auto mode hooks the study-page templates used on theteresa.com:
 *   - Flashcards: global `cards` + nextCard(); reaching the last card = 1 deck completed.
 *   - Quizzes: answer functions (answerQuiz, checkAnswer, selectAnswer, answerTFNG, answerMC, checkTF,
 *     revealOpen) counted against the quiz length; end functions (showResults, verificaQuiz) complete
 *     immediately. Score read from quizScore / score / correctCount, or parsed from the result text.
 *   - Restart functions (restartQuiz, buildQuiz, startQuiz, resetQuiz) allow another completion
 *     (same-day repeats earn reduced XP, see core.js).
 * Manual mode:  XP.complete({ type: 'quiz', score: 8, total: 10 })  or  XP.complete({ type: 'flashcards' })
 * Must be included AFTER the page's own scripts (just before </body>).
 */
(function () {
  'use strict';
  var me = document.currentScript;
  var ref = (me && me.dataset.ref) || location.pathname.replace(/^\/|\.html$/g, '') || 'index';
  var queue = [], ready = false;

  // Read a page global, including top-level let/const (global lexical scope, not on window).
  function g(name) {
    try { return Function('return typeof ' + name + ' !== "undefined" ? ' + name + ' : undefined')(); }
    catch (e) { return undefined; }
  }
  function firstNumber(names) { for (var i = 0; i < names.length; i++) { var v = g(names[i]); if (typeof v === 'number') return v; } }
  function firstLength(names) { for (var i = 0; i < names.length; i++) { var v = g(names[i]); if (v && v.length) return v.length; } }

  function load(cb) {
    if (window.BP) return cb();
    // bump ?v= together with index.html whenever core.js changes
    var s = document.createElement('script'); s.src = '/play/core.js?v=2'; s.onload = cb; document.head.appendChild(s);
  }

  function toast(text) {
    var t = document.createElement('a');
    t.href = '/play/'; t.textContent = text; t.className = 'bp-xp-toast';
    t.style.cssText = 'position:fixed;left:50%;top:16px;transform:translateX(-50%);z-index:99999;' +
      'font:800 20px/1.2 "Arial Black",system-ui,sans-serif;color:#2a1600;text-decoration:none;' +
      'background:linear-gradient(180deg,#ffe94d,#ffb800);padding:10px 18px;border-radius:14px;' +
      'box-shadow:0 8px 24px rgba(0,0,0,.35);white-space:nowrap;transition:opacity .4s';
    document.body.appendChild(t);
    setTimeout(function () { t.style.opacity = '0'; }, 3200);
    setTimeout(function () { t.remove(); }, 3700);
  }

  function record(o) {
    var BP = window.BP, s = BP.Store.load();
    var title = o.title || document.title.replace(/^[^\wÀ-ú]+/, '').trim().slice(0, 60);
    var evs = BP.logStudy(s, o.type || 'quiz', o.ref || ref, o.score, o.total, title);
    BP.Store.save(s);
    var xp = evs.reduce(function (a, e) { return a + (e.xp || 0); }, 0);
    var what = (o.type === 'flashcards') ? '🃏 Flashcard finite! ' : '📝 Quiz finito! ';
    toast(xp > 0 ? what + '+' + xp + ' XP →' : 'Già fatto oggi 👍 Vai al Pass →');
  }

  var XP = window.XP = {
    complete: function (o) { o = o || {}; if (ready) record(o); else queue.push(o); },
    _debug: {}
  };

  // ------------------------------------------------------------ auto mode
  function wrap(name, after) {
    var orig = window[name];
    if (typeof orig !== 'function' || orig.__bp) return false;
    var w = function () { var r = orig.apply(this, arguments); try { after.apply(this, arguments); } catch (e) { console.warn('[xp]', e); } return r; };
    w.__bp = true; window[name] = w; return true;
  }

  function autoFlashcards() {
    var cards = g('cards');
    if (!Array.isArray(cards) || cards.length < 2 || typeof window.nextCard !== 'function') return false;
    var done = false;
    wrap('nextCard', function () {
      var idx = firstNumber(['currentCard', 'cardIdx']);
      if (!done && idx === cards.length - 1) { done = true; XP.complete({ type: 'flashcards' }); }
    });
    wrap('shuffleCards', function () { done = false; });
    return true;
  }

  function autoQuiz() {
    var answerFns = ['answerQuiz', 'checkAnswer', 'selectAnswer', 'answerTFNG', 'answerMC', 'checkTF', 'revealOpen'];
    var endFns = ['showResults', 'verificaQuiz'];
    var resetFns = ['restartQuiz', 'buildQuiz', 'startQuiz', 'resetQuiz'];
    var totals = ['quizShuffled', 'shuffled', 'quizData', 'quizQuestions', 'questions'];
    var scores = ['quizScore', 'score', 'correctCount'];
    var progressVars = ['quizIndex', 'quizCurrent', 'current', 'currentQ', 'answeredCount', 'answered'];
    var answered = 0, done = false, hooked = false;

    function getTotal() {
      var a = g('tfngQuestions'), b = g('mcQuestions');          // futures-fridays: two-phase quiz
      if (a && b) return a.length + b.length;
      return firstLength(totals);
    }
    // Index of the next question / number answered, as tracked by the page itself.
    // Falls back to our own call counter (which can over-count double taps).
    function getProgress() {
      var a = g('tfngIndex'), b = g('mcIndex');
      if (typeof a === 'number' && typeof b === 'number') return a + b;
      var p = firstNumber(progressVars);
      return p === undefined ? answered : p;
    }
    function check() { var t = getTotal(); if (t && getProgress() >= t) finish(); }

    function scoreFromDom() {
      var el = document.querySelector('#quiz-score, #resultScore, .quiz-score, .result-score, #score-final');
      var m = el && el.textContent.match(/(\d+)\s*\/\s*(\d+)/);
      return m ? { score: +m[1], total: +m[2] } : null;
    }
    function finish() {
      if (done) return; done = true;
      var total = getTotal(), score = firstNumber(scores);
      var dom = scoreFromDom();
      if (dom && (score === undefined || !total)) { score = dom.score; total = dom.total; }
      XP.complete({ type: 'quiz', score: score || 0, total: total || 0 });
    }
    answerFns.forEach(function (n) {
      // pages often advance the index in a setTimeout (~1.2 s), so check now and again later
      if (wrap(n, function () { answered++; check(); setTimeout(check, 1600); })) hooked = true;
    });
    endFns.forEach(function (n) { if (wrap(n, finish)) hooked = true; });
    resetFns.forEach(function (n) { wrap(n, function () { answered = 0; done = false; }); });
    XP._debug.quiz = function () { return { progress: getProgress(), done: done, total: getTotal(), score: firstNumber(scores) }; };
    return hooked;
  }

  var auto = !me || me.dataset.auto !== 'off';
  function start() {
    var f = auto && autoFlashcards(), q = auto && autoQuiz();
    XP._debug.hooks = { flashcards: !!f, quiz: !!q, ref: ref };
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', start); else start();

  load(function () { ready = true; queue.splice(0).forEach(record); });
})();
