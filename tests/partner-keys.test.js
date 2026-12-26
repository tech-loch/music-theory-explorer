/* Partner Keys tests. Run with:  node tests/partner-keys.test.js
   No dependencies. It pulls the real data and the Partner Keys logic out of index.html,
   so it tests the code the app ships, not a copy. */
'use strict';
var fs = require('fs'), path = require('path'), vm = require('vm'), assert = require('assert');

var html = fs.readFileSync(path.join(__dirname, '..', 'index.html'), 'utf8');
var script = html.match(/<script>([\s\S]*?)<\/script>/)[1];

function grab(re, what) {
  var m = script.match(re);
  if (!m) { console.error('Could not find ' + what + ' in index.html. The app code was restructured; update the extractor.'); process.exit(2); }
  return m[0];
}
var parts = [
  grab(/var keys=\[[\s\S]*?\n\];/, 'the keys array'),
  grab(/^var MAJ=[^\n]*$/m, 'MAJ'),
  grab(/^var PCL=[^\n]*$/m, 'PCL/LET'),
  grab(/^function pcOf\(n\)[^\n]*$/m, 'pcOf'),
  grab(/function spellStrict\(root,pcs\)\{[\s\S]*?\n\}\n/, 'spellStrict'),
  grab(/\/\* PK:BEGIN[\s\S]*?\/\* PK:END \*\//, 'the PK logic block')
];
var ctx = {};
vm.createContext(ctx);
vm.runInContext(parts.join('\n') + '\nthis.api={keys:keys,pkInfo:pkInfo,pkPairs:pkPairs,pkPair:pkPair,pkSlots:pkSlots,pkChanges:pkChanges,pkQuestion:pkQuestion,PK_PAIRS:PK_PAIRS,PK_SHARPS:PK_SHARPS,PK_FLATS:PK_FLATS,PK_LETTERS:PK_LETTERS,pcOf:pcOf,spellStrict:spellStrict,MAJ:MAJ};', ctx);
var A = ctx.api;

var passed = 0, failed = 0;
function test(name, fn) {
  try { fn(); passed++; console.log('  ok   ' + name); }
  catch (e) { failed++; console.log('  FAIL ' + name + '\n       ' + e.message.split('\n').join('\n       ')); }
}

// Hand-written truth table, independent of the app's spelling code.
var TRUTH = {
  'C':  'C D E F G A B',     'Cb': 'Cb Db Eb Fb Gb Ab Bb', 'C#': 'C# D# E# F# G# A# B#',
  'D':  'D E F# G A B C#',   'Db': 'Db Eb F Gb Ab Bb C',
  'E':  'E F# G# A B C# D#', 'Eb': 'Eb F G Ab Bb C D',
  'F':  'F G A Bb C D E',    'F#': 'F# G# A# B C# D# E#',
  'G':  'G A B C D E F#',    'Gb': 'Gb Ab Bb Cb Db Eb F',
  'A':  'A B C# D E F# G#',  'Ab': 'Ab Bb C Db Eb F G',
  'B':  'B C# D# E F# G# A#','Bb': 'Bb C D Eb F G A'
};
var EXPECT_SIG = { 'C':0,'Cb':7,'C#':7,'D':2,'Db':5,'E':4,'Eb':3,'F':1,'F#':6,'G':1,'Gb':6,'A':3,'Ab':4,'B':5,'Bb':2 };
var PAIRS = A.pkPairs();

console.log('Partner Keys');

test('the supported pairs are exactly the 8 required', function () {
  assert.strictEqual(PAIRS.map(function (p) { return p.join('/'); }).join(' '),
    'C/Cb C/C# D/Db E/Eb F/F# G/Gb A/Ab B/Bb');
});

test('every supported pair has accidentals that total 7', function () {
  PAIRS.forEach(function (p) {
    var pr = A.pkPair(p[0], A.PK_PAIRS[p[0]].indexOf(p[1]));
    assert.strictEqual(pr.total, 7, p.join('/') + ' totals ' + pr.total);
    assert.strictEqual(pr.a.count + pr.b.count, 7);
  });
});

test('natural + flat for C, D, E, G, A, B; natural + sharp for F; C also offers C#', function () {
  ['D', 'E', 'G', 'A', 'B', 'C'].forEach(function (L) {
    var flatPartner = A.PK_PAIRS[L][0];
    assert.strictEqual(A.pkInfo(flatPartner).type, 'flats', flatPartner + ' should be a flat key');
  });
  assert.strictEqual(A.pkInfo('F#').type, 'sharps');
  assert.strictEqual(A.pkInfo('C#').type, 'sharps');
  assert.strictEqual(A.PK_PAIRS.C.join(' '), 'Cb C#');
  assert.strictEqual(A.PK_PAIRS.F.length, 1);
});

test('signature sizes match the known values for all 15 keys', function () {
  Object.keys(EXPECT_SIG).forEach(function (k) {
    assert.strictEqual(A.pkInfo(k).count, EXPECT_SIG[k], k + ' has ' + A.pkInfo(k).count);
  });
});

test('every scale is spelled exactly right (including Cb, Fb, E#, B#)', function () {
  Object.keys(TRUTH).forEach(function (k) {
    assert.strictEqual(A.pkInfo(k).notes.join(' '), TRUTH[k], k + ' major');
  });
  assert.ok(A.pkInfo('Cb').notes.indexOf('Fb') >= 0 && A.pkInfo('Cb').notes.indexOf('Cb') >= 0);
  assert.ok(A.pkInfo('C#').notes.indexOf('E#') >= 0 && A.pkInfo('C#').notes.indexOf('B#') >= 0);
  assert.ok(A.pkInfo('F#').notes.indexOf('E#') >= 0);
});

test('each scale uses each letter once, in order, with the right pitch classes', function () {
  var L = 'ABCDEFG';
  Object.keys(TRUTH).forEach(function (k) {
    var info = A.pkInfo(k), pc = A.pcOf(k);
    info.notes.forEach(function (n, i) {
      assert.strictEqual(n.charAt(0), L.charAt((L.indexOf(k.charAt(0)) + i) % 7), k + ' degree ' + (i + 1) + ' letter');
      assert.strictEqual(A.pcOf(n), (pc + A.MAJ[i]) % 12, k + ' degree ' + (i + 1) + ' pitch');
    });
  });
});

test('no double sharps or double flats anywhere in the supported keys', function () {
  Object.keys(TRUTH).forEach(function (k) {
    var info = A.pkInfo(k);
    assert.strictEqual(info.dbl, 0, k + ' needs a double accidental');
    info.notes.forEach(function (n) { assert.ok(/^[A-G](#|b)?$/.test(n), k + ': bad note ' + n); });
  });
});

test('theoretical keys that need double accidentals are never offered', function () {
  var offered = {};
  PAIRS.forEach(function (p) { offered[p[0]] = offered[p[0]] || 1; offered[p[1]] = 1; });
  ['G#', 'D#', 'A#', 'E#', 'B#', 'Fb'].forEach(function (k) {
    var info = A.pkInfo(k);
    assert.ok(info.dbl > 0 || info.notes.some(function (n) { return !n; }), k + ' was expected to need a double accidental');
    assert.ok(!offered[k], k + ' must not be offered');
  });
});

test('the app\'s existing keys data agrees with Partner Keys', function () {
  A.keys.forEach(function (d) {
    var info = A.pkInfo(d.k);
    assert.strictEqual(info.notes.join(' '), d.n, d.k + ' scale differs from keys[]');
    var m = d.acc.match(/^(\d) (sharp|flat)s?$/);
    assert.strictEqual(info.count, m ? +m[1] : 0, d.k + ' accidental count differs from keys[]');
  });
});

test('order of sharps is F C G D A E B and flats run in reverse', function () {
  assert.strictEqual(A.PK_SHARPS.join(' '), 'F C G D A E B');
  assert.strictEqual(A.PK_FLATS.join(' '), 'B E A D G C F');
  assert.strictEqual(A.PK_FLATS.join(''), A.PK_SHARPS.slice().reverse().join(''));
});

test('each key\'s accidentals sit on the first n letters of the matching order', function () {
  Object.keys(TRUTH).forEach(function (k) {
    var i = A.pkInfo(k), order = i.type === 'sharps' ? A.PK_SHARPS : A.PK_FLATS;
    var got = i.sharps.concat(i.flats).map(function (n) { return n.charAt(0); }).sort().join('');
    assert.strictEqual(got, order.slice(0, i.count).sort().join(''), k);
  });
});

test('each of the 7 letters is owned by exactly one key in every pair', function () {
  PAIRS.forEach(function (p) {
    var pr = A.pkPair(p[0], A.PK_PAIRS[p[0]].indexOf(p[1])), slots = A.pkSlots(pr.a, pr.b);
    assert.strictEqual(slots.length, 7);
    slots.forEach(function (s) { assert.ok(s.owner === 'a' || s.owner === 'b', p.join('/') + ' ' + s.letter + ' unowned'); assert.ok(!s.both, p.join('/') + ' ' + s.letter + ' owned twice'); });
    assert.strictEqual(slots.filter(function (s) { return s.owner === 'a'; }).length, pr.a.count);
    assert.strictEqual(slots.filter(function (s) { return s.owner === 'b'; }).length, pr.b.count);
  });
});

test('moving between partners shifts every note one half step and adds/removes the right accidentals', function () {
  PAIRS.forEach(function (p) {
    var pr = A.pkPair(p[0], A.PK_PAIRS[p[0]].indexOf(p[1])), ch = A.pkChanges(pr.a, pr.b);
    assert.strictEqual(ch.length, 7);
    var dir = ch[0].shift;
    assert.ok(dir === 1 || dir === -1, p.join('/') + ' shift ' + dir);
    ch.forEach(function (c) { assert.strictEqual(c.shift, dir, p.join('/') + ' degree ' + c.degree); assert.ok(/^(adds|removes) [#b]$/.test(c.text), c.text); });
    assert.strictEqual(ch.filter(function (c) { return /^adds/.test(c.text); }).length, pr.b.count, p.join('/') + ' adds');
    assert.strictEqual(ch.filter(function (c) { return /^removes/.test(c.text); }).length, pr.a.count, p.join('/') + ' removes');
  });
});

test('quiz answers are always 7 minus the count given, in both directions', function () {
  PAIRS.forEach(function (p, i) {
    [0.1, 0.9].forEach(function (r2) {
      var q = A.pkQuestion((i + 0.5) / PAIRS.length, r2), given = A.pkInfo(q.given), ask = A.pkInfo(q.ask);
      assert.strictEqual(q.answer, 7 - given.count, q.text);
      assert.strictEqual(q.answer, ask.count, q.text);
      assert.ok(/= 7\.$/.test(q.sum), q.sum);
    });
  });
});

test('quiz wording matches the examples', function () {
  assert.strictEqual(A.pkQuestion(6.5 / 8, 0.1).text, 'A has 3 sharps. How many flats does Ab have?');
  assert.strictEqual(A.pkQuestion(6.5 / 8, 0.9).text, 'Ab has 4 flats. How many sharps does A have?');
  assert.strictEqual(A.pkQuestion(0.5 / 8, 0.1).text, 'C has no sharps or flats. How many flats does Cb have?');
  assert.strictEqual(A.pkQuestion(0.5 / 8, 0.9).text, 'Cb has 7 flats. How many sharps or flats does C have?');
  assert.strictEqual(A.pkQuestion(1.5 / 8, 0.1).text, 'C has no sharps or flats. How many sharps does C# have?');
  assert.strictEqual(A.pkQuestion(5.5 / 8, 0.1).text, 'G has 1 sharp. How many flats does Gb have?');
  assert.strictEqual(A.pkQuestion(4.5 / 8, 0.1).text, 'F has 1 flat. How many sharps does F# have?');
});

console.log('\n' + passed + ' passed, ' + failed + ' failed');
process.exit(failed ? 1 : 0);
