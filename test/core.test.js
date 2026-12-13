// Run: node --test test/
const test = require('node:test');
const assert = require('node:assert');
const BP = require('../web/play/core.js');

const at = (day, h = 17) => { const [y, m, d] = day.split('-').map(Number); return new Date(y, m - 1, d, h).getTime(); };
const fresh = () => BP.emptyState();

test('timer XP is pro-rata, 10 XP per 15 min, capped at 60 min/day', () => {
  const s = fresh();
  BP.logTimer(s, 'piano', 15, at('2027-01-11'));
  assert.equal(BP.totalXp(s), 10);
  BP.logTimer(s, 'piano', 7, at('2027-01-11', 18));   // 22 min total -> 14 XP
  assert.equal(BP.totalXp(s), 14);
  BP.logTimer(s, 'piano', 120, at('2027-01-11', 19)); // capped to 60 total -> 40 XP
  assert.equal(BP.timerMinutesOn(s, '2027-01-11', 'piano'), 60);
  assert.equal(BP.totalXp(s), 40);
});

test('quest bonus once when all 3 daily quests are done', () => {
  const s = fresh(); const day = '2027-01-11';
  BP.logTimer(s, 'piano', 15, at(day));
  BP.logTimer(s, 'math', 15, at(day));
  const q = BP.quests(s, day);
  assert.equal(q.allDone, false);
  const rot = q.list[2];
  const finishRot = () => rot.auto
    ? BP.logStudy(s, 'quiz', rot.href.replace(/^\/|\.html$/g, ''), 5, 10, 'Quiz', at(day))
    : BP.completeManualQuest(s, rot.id, at(day));
  finishRot();
  assert.equal(BP.quests(s, day).allDone, true);
  const bonus = s.events.filter(e => e.type === 'bonus');
  assert.equal(bonus.length, 1);
  finishRot();   // repeat never re-awards the bonus
  assert.equal(s.events.filter(e => e.type === 'bonus').length, 1);
  const rotXp = rot.auto ? 15 + 7 : 5;   // quiz 10+5 correct, repeat at half; manual quest 5 once
  assert.equal(BP.totalXp(s), 10 + 10 + rotXp + 20);
});

test('auto quests cannot be self-reported with "Fatto!"', () => {
  const s = fresh();
  assert.deepEqual(BP.completeManualQuest(s, 'q-trapezi', at('2027-01-11')), []);
  assert.equal(s.events.length, 0);
});

test('streak counts days, freezes one gap per week, awards milestones once', () => {
  const s = fresh();
  // Mon 11 .. Wed 13 active -> streak 3 -> +15
  ['2027-01-11', '2027-01-12', '2027-01-13'].forEach(d => BP.logTimer(s, 'piano', 15, at(d)));
  assert.equal(BP.streak(s, '2027-01-13').count, 3);
  assert.equal(s.events.filter(e => e.type === 'streak').length, 1);
  // Thu 14 missed, Fri 15 active -> frozen, streak 4
  BP.logTimer(s, 'piano', 15, at('2027-01-15'));
  const st = BP.streak(s, '2027-01-15');
  assert.equal(st.count, 4);
  assert.deepEqual(st.frozen, ['2027-01-14']);
  // Sat 16 missed, Sun 17 active -> only one gap per week is forgiven: the walk back from Sunday
  // freezes the most recent gap (16) and stops at 14 -> streak = 17 + 15 = 2
  BP.logTimer(s, 'piano', 15, at('2027-01-17'));
  const st2 = BP.streak(s, '2027-01-17');
  assert.equal(st2.count, 2);
  assert.deepEqual(st2.frozen, ['2027-01-16']);
  // next week starts with a fresh freeze
  BP.logTimer(s, 'piano', 15, at('2027-01-19')); // Mon 18 missed (new week) -> frozen
  assert.equal(BP.streak(s, '2027-01-19').count, 3);
});

test('streak is "at risk" (not lost) when yesterday was missed and today not played yet', () => {
  const s = fresh();
  ['2027-01-11', '2027-01-12'].forEach(d => BP.logTimer(s, 'math', 15, at(d)));
  const st = BP.streak(s, '2027-01-14'); // 13 missed, 14 not yet played
  assert.equal(st.count, 2);
  assert.equal(st.activeToday, false);
});

test('quiz XP: 10 + correct (max 25), repeats same day halve then zero', () => {
  const s = fresh(); const t = at('2027-01-11');
  BP.logStudy(s, 'quiz', 'geometria-misto-quiz', 8, 10, 'Quiz', t);
  assert.equal(BP.totalXp(s), 18);
  BP.logStudy(s, 'quiz', 'geometria-misto-quiz', 20, 20, 'Quiz', t + 1); // base 25 -> half 12
  assert.equal(BP.totalXp(s), 30);
  BP.logStudy(s, 'quiz', 'geometria-misto-quiz', 20, 20, 'Quiz', t + 2); // half 12
  BP.logStudy(s, 'quiz', 'geometria-misto-quiz', 20, 20, 'Quiz', t + 3); // 0
  assert.equal(BP.totalXp(s), 42);
});

test('tiers and coins', () => {
  assert.deepEqual(BP.tierInfo(250).tier, 2);
  assert.equal(BP.tierInfo(250).into, 50);
  assert.equal(BP.tierInfo(99999).tier, 50);
  const s = fresh();
  for (let i = 0; i < 10; i++) BP.logTimer(s, 'piano', 60, at(BP.addDays('2027-01-11', i * 2)));
  assert.equal(BP.coins(s).earned, Math.floor(BP.totalXp(s) / 10));
});

test('shop: balance, per-day and per-week limits, rejected refunds', () => {
  const s = fresh();
  for (let i = 0; i < 8; i++) BP.logTimer(s, "math", 60, at(BP.addDays('2027-01-04', i * 2))); // 240 XP + streak? none (gaps)
  const t = at('2027-01-11');
  assert.equal(BP.redeem(s, 'dinner', t).ok, true);
  assert.equal(BP.redeem(s, 'dinner', t).why, 'Già preso questa settimana');
  s.redemptions[0].status = 'rejected';
  assert.equal(BP.redeem(s, 'dinner', t).ok, true);  // rejected one doesn't count
  const poor = fresh();
  assert.equal(BP.redeem(poor, 'game15', t).why, 'Monete insufficienti');
});
