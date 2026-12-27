/* Song search tests. Run with:  node tests/songs.test.js
   No dependencies. It pulls the real data and the song-search logic out of index.html,
   so it tests the code the app ships, not a copy. No network is used. */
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
  grab(/^var SHARPS=[^\n]*$/m, 'SHARPS/FLATS/FLATKEYS'),
  grab(/^function pcOf\(n\)[^\n]*$/m, 'pcOf'),
  grab(/\/\* SG:BEGIN[\s\S]*?\/\* SG:END \*\//, 'the SG logic block')
];
var ctx = {};
vm.createContext(ctx);
vm.runInContext(parts.join('\n') + '\nthis.api={keys:keys,SONGS:SONGS,sgTokens:sgTokens,sgSearch:sgSearch,sgKeyIdx:sgKeyIdx,sgKeyLabel:sgKeyLabel,sgChord:sgChord,sgChords:sgChords,sgTranspose:sgTranspose,sgSemiTo:sgSemiTo,sgCapo:sgCapo,sgMbUrl:sgMbUrl,sgRank:sgRank,sgFmtLen:sgFmtLen,sgWikiUrl:sgWikiUrl,sgWikiPick:sgWikiPick,pcOf:pcOf};', ctx);
var A = ctx.api;
A.KEYED = A.SONGS.filter(function (s) { return s.key; });

var passed = 0, failed = 0;
function test(name, fn) {
  try { fn(); passed++; console.log('  ok   ' + name); }
  catch (e) { failed++; console.log('  FAIL ' + name + '\n       ' + e.message.split('\n').join('\n       ')); }
}
function find(title) { return A.SONGS.filter(function (s) { return s.t === title; })[0]; }
function flat(song) {
  var out = [];
  A.sgChords(song).forEach(function (sec) { sec.chords.forEach(function (c) { out.push(c.c); }); });
  return out.join(' ');
}
function titles(list) { return list.map(function (s) { return s.t; }).join(' | '); }

console.log('Song data');
test('there are songs, each with the required fields', function () {
  assert.ok(A.SONGS.length >= 10);
  A.KEYED.forEach(function (s) {
    ['t', 'a', 'key', 'mode'].forEach(function (f) { assert.ok(s[f], s.t + ' is missing ' + f); });
    assert.ok(s.y > 1900 && s.y < 2100, s.t + ' has a bad year');
    assert.ok(s.secs && s.secs.length && s.secs.every(function (x) { return x.n && x.p && x.p.length; }), s.t + ' has bad sections');
  });
});
test('titles are unique', function () {
  var seen = {};
  A.SONGS.forEach(function (s) { assert.ok(!seen[s.t], 'duplicate ' + s.t); seen[s.t] = 1; });
});
test('every song key exists on the circle of fifths', function () {
  A.KEYED.forEach(function (s) { assert.ok(A.sgKeyIdx(s) >= 0, s.t + ' key ' + s.key + ' ' + s.mode + ' not found'); });
});
test('every roman numeral in every song parses', function () {
  A.KEYED.forEach(function (s) {
    s.secs.forEach(function (sec) { sec.p.forEach(function (r) { assert.ok(A.sgChord(s, r), s.t + ': cannot parse ' + r); }); });
  });
});

test('songs without a confirmed key say so, have no chords, and still search and transpose safely', function () {
  var pend = A.SONGS.filter(function (s) { return !s.key; });
  assert.ok(pend.length >= 10);
  pend.forEach(function (s) {
    assert.ok(s.t && s.a && s.pending, s.t + ' needs t, a, pending');
    assert.strictEqual(A.sgChords(s).length, 0);
    assert.strictEqual(A.sgTranspose(s, 3), s);
    assert.strictEqual(A.sgKeyLabel(s), '');
  });
});
test('John Mayer album searches find tracks by album and artist', function () {
  function has(q, t) { assert.ok(A.sgSearch(q).some(function (x) { return x.t === t; }), q + ' should find ' + t); }
  has('john mayer gravity', 'Gravity');
  has('try trio vultures', 'Vultures');
  has('where the light is neon', 'Neon');
  has('mayer slow dancing', 'Slow Dancing in a Burning Room');
  has('john mayer trio', 'Who Did You Think I Was');
  assert.strictEqual(A.sgSearch('where the light is').length >= 15, true);
});
test('sus chords parse and spell correctly', function () {
  var d = { key: 'D', mode: 'maj' };
  assert.strictEqual(A.sgChord(d, 'Vsus4'), 'Asus4');
  assert.strictEqual(A.sgChord(d, 'Isus2'), 'Dsus2');
  assert.strictEqual(A.sgChord({ key: 'A', mode: 'maj' }, 'bVImaj7'), 'Fmaj7');
});

console.log('\nChords, checked against hand-written truth');
var TRUTH = {
  'Crossroads': 'A7 D7 E7',
  'Dixie Chicken': 'A D E',
  'Stand By Me': 'A F#m D E',
  'Let It Be': 'C G Am F C G F C Am G F C',
  'Sweet Home Alabama': 'D C G',
  "Knockin' on Heaven's Door": 'G D Am G D C',
  'Wild Thing': 'A D E D',
  'La Bamba': 'C F G',
  'Johnny B. Goode': 'Bb Bb Bb Bb Eb Eb Bb Bb F Eb Bb Bb',
  'Wonderful Tonight': 'G D C D',
  'Louie Louie': 'A D Em D',
  'Gravity': 'G C Am7 D7 Bb Ebmaj7 D7',
  'Slow Dancing in a Burning Room': 'C#m A E',
  'Waiting on the World to Change': 'D Bm G D A Bm G D',
  'Daughters': 'Bm7 Em7 Asus4 D',
  'Neon': 'Cm Eb Fm Ab Bb Fm Bb Cm',
  'Stop This Train': 'D G Em A',
  'Why Georgia': 'G D C Em F C G',
  'Belief': 'Dm7 Gm7 C Dm7 Gm7 C F Bb Dm7 Bb Gm7 C'
};
Object.keys(TRUTH).forEach(function (t) {
  test(t, function () { assert.ok(find(t), 'song missing'); assert.strictEqual(flat(find(t)), TRUTH[t]); });
});
test('every song in the list has a truth entry (so nothing ships unchecked)', function () {
  A.KEYED.forEach(function (s) { assert.ok(TRUTH[s.t], s.t + ' has no truth entry'); });
});
test('plain triads agree with the key chart already used by the app', function () {
  A.KEYED.forEach(function (s) {
    var i = A.sgKeyIdx(s), diat = A.keys[i].c.split(' ');
    var order = s.mode === 'min' ? [5, 6, 0, 1, 2, 3, 4] : [0, 1, 2, 3, 4, 5, 6];
    s.secs.forEach(function (sec) {
      sec.p.forEach(function (r) {
        var m = r.match(/^(I|II|III|IV|V|VI|VII|i|ii|iii|iv|v|vi|vii)$/);
        if (!m || s.mode === 'min') return;
        var deg = ['i', 'ii', 'iii', 'iv', 'v', 'vi', 'vii'].indexOf(r.toLowerCase());
        var want = diat[deg];
        var got = A.sgChord(s, r);
        // the app's chart marks the minor-key degree by case, so compare against the chart only where the case matches the key's own quality
        var chartMinor = /m$/.test(want), romanMinor = r === r.toLowerCase();
        if (chartMinor === romanMinor) assert.strictEqual(got, want, s.t + ' ' + r);
      });
    });
  });
});
test('borrowed and altered chords get the right root', function () {
  var g = { key: 'G', mode: 'maj' }, c = { key: 'C', mode: 'maj' };
  assert.strictEqual(A.sgChord(c, 'bVII'), 'Bb');
  assert.strictEqual(A.sgChord(c, 'bIII'), 'Eb');
  assert.strictEqual(A.sgChord(g, 'bVII'), 'F');
  assert.strictEqual(A.sgChord(c, 'V7'), 'G7');
  assert.strictEqual(A.sgChord(c, 'ii'), 'Dm');
  assert.strictEqual(A.sgChord(c, 'ii7'), 'Dm7');
  assert.strictEqual(A.sgChord(c, 'vi7'), 'Am7');
  assert.strictEqual(A.sgChord(c, 'IIm7'), 'Dm7');
  assert.strictEqual(A.sgChord(c, 'vii\u00b0'), 'Bdim');
  assert.strictEqual(A.sgChord(c, 'IVmaj7'), 'Fmaj7');
  assert.strictEqual(A.sgChord(c, 'vi'), 'Am');
  assert.strictEqual(A.sgChord(c, 'nonsense'), null);
});
test('borrowed chords are spelled from the scale degree, in every kind of key', function () {
  var k = function (key) { return { key: key, mode: 'maj' }; };
  assert.strictEqual(A.sgChord(k('D'), 'bVII'), 'C');
  assert.strictEqual(A.sgChord(k('D'), 'bIII'), 'F');
  assert.strictEqual(A.sgChord(k('E'), 'bII'), 'F');
  assert.strictEqual(A.sgChord(k('F#'), 'bVII'), 'E');
  assert.strictEqual(A.sgChord(k('C'), '#IV\u00b0'), 'F#dim');
  assert.strictEqual(A.sgChord(k('Bb'), 'bVII'), 'Ab');
  assert.strictEqual(A.sgChord(k('Bb'), 'bIII'), 'Db');
  assert.strictEqual(A.sgChord(k('Db'), 'bVII'), 'B');
  assert.strictEqual(A.sgChord(k('Db'), 'bVI'), 'A', 'a double flat falls back to the plain name');
  assert.strictEqual(A.sgChord(k('A'), 'bVII'), 'G');
  assert.strictEqual(A.sgChord(k('A'), 'bVI'), 'F');
});
test('flat keys use flat names and sharp keys use sharp names', function () {
  assert.strictEqual(A.sgChords({ key: 'Eb', mode: 'maj', secs: [{ n: 'x', p: ['I', 'IV', 'V', 'vi'] }] })[0].chords.map(function (c) { return c.c; }).join(' '), 'Eb Ab Bb Cm');
  assert.strictEqual(A.sgChords({ key: 'F#', mode: 'maj', secs: [{ n: 'x', p: ['I', 'IV', 'V', 'vi'] }] })[0].chords.map(function (c) { return c.c; }).join(' '), 'F# B C# D#m');
});
test('a minor-key song names chords from its own tonic', function () {
  var am = { key: 'A', mode: 'min', secs: [{ n: 'x', p: ['i', 'bVI', 'bVII', 'i'] }] };
  assert.ok(A.sgKeyIdx(am) >= 0);
  assert.strictEqual(flat(am), 'Am F G Am');
  var dm = { key: 'D', mode: 'min', secs: [{ n: 'x', p: ['i', 'iv', 'v'] }] };
  assert.strictEqual(flat(dm), 'Dm Gm Am');
  var bbm = { key: 'Bb', mode: 'min', secs: [{ n: 'x', p: ['i', 'bVI', 'bVII'] }] };
  assert.strictEqual(flat(bbm), 'Bbm Gb Ab');
});

console.log('\nTransposing');
test('Stand By Me up two half steps is B major: B G#m E F#', function () {
  assert.strictEqual(flat(A.sgTranspose(find('Stand By Me'), 2)), 'B G#m E F#');
});
test('Stand By Me to D major: D Bm G A', function () {
  var s = find('Stand By Me'), semi = A.sgSemiTo(s, 'D');
  assert.strictEqual(semi, 5);
  assert.strictEqual(flat(A.sgTranspose(s, semi)), 'D Bm G A');
});
test('Let It Be up a whole step: D A Bm G', function () {
  assert.ok(/^D A Bm G /.test(flat(A.sgTranspose(find('Let It Be'), 2))));
});
test('Johnny B. Goode down to C (semi 2 up from Bb): C F G, no flats leak in', function () {
  var t = A.sgTranspose(find('Johnny B. Goode'), 2);
  assert.strictEqual(t.key, 'C');
  assert.strictEqual(flat(t), 'C C C C F F C C G F C C');
});
test('Wonderful Tonight G to Eb: Eb Bb Ab Bb', function () {
  var s = find('Wonderful Tonight'), t = A.sgTranspose(s, A.sgSemiTo(s, 'Eb'));
  assert.strictEqual(t.key, 'Eb');
  assert.strictEqual(flat(t), 'Eb Bb Ab Bb');
});
test('La Bamba to F#: F# B C#', function () {
  var s = find('La Bamba');
  assert.strictEqual(flat(A.sgTranspose(s, A.sgSemiTo(s, 'F#'))), 'F# B C#');
});
test('Crossroads keeps its seventh chords when transposed to E: E7 A7 B7', function () {
  var s = find('Crossroads');
  assert.strictEqual(flat(A.sgTranspose(s, A.sgSemiTo(s, 'E'))), 'E7 A7 B7');
});
test('transposing by 0 or 12 changes nothing', function () {
  A.KEYED.forEach(function (s) {
    assert.strictEqual(flat(A.sgTranspose(s, 0)), flat(s));
    assert.strictEqual(flat(A.sgTranspose(s, 12)), flat(s));
    assert.strictEqual(flat(A.sgTranspose(s, -12)), flat(s));
  });
});
test('every song in all 12 keys lands on a real key, with no double accidentals or E#/B#/Cb/Fb', function () {
  A.KEYED.forEach(function (s) {
    for (var n = 0; n < 12; n++) {
      var t = A.sgTranspose(s, n);
      assert.ok(A.sgKeyIdx(t) >= 0, s.t + ' +' + n + ' has no key');
      assert.strictEqual(A.pcOf(t.key), (A.pcOf(s.key) + n) % 12, s.t + ' +' + n + ' wrong pitch class');
      flat(t).split(' ').forEach(function (c) {
        assert.ok(/^[A-G](#|b)?(m|m7|7|maj7|dim|sus4|sus2)?$/.test(c), s.t + ' +' + n + ' odd chord ' + c);
        assert.ok(!/^(E#|B#|Cb|Fb)/.test(c), s.t + ' +' + n + ' bad spelling ' + c);
      });
    }
  });
});
test('transposing then transposing back restores the chords', function () {
  A.KEYED.forEach(function (s) {
    for (var n = 1; n < 12; n++) {
      var up = A.sgTranspose(s, n), back = A.sgTranspose(up, 12 - n);
      assert.strictEqual(flat(back), flat(s), s.t + ' round trip +' + n);
    }
  });
});
test('transposing does not modify the original song', function () {
  var s = find('Wild Thing'), before = JSON.stringify(s);
  A.sgTranspose(s, 7);
  assert.strictEqual(JSON.stringify(s), before);
});
test('a minor-key song transposes within minor keys', function () {
  var am = { key: 'A', mode: 'min', t: 'x', secs: [{ n: 'x', p: ['i', 'bVI', 'bVII', 'i'] }] };
  var t = A.sgTranspose(am, 5);
  assert.strictEqual(t.key, 'D');
  assert.strictEqual(flat(t), 'Dm Bb C Dm');
  assert.strictEqual(A.sgKeyLabel(t), 'D minor');
});
test('capo hint: 1 to 9 frets only', function () {
  assert.strictEqual(A.sgCapo(0), 0);
  assert.strictEqual(A.sgCapo(2), 2);
  assert.strictEqual(A.sgCapo(9), 9);
  assert.strictEqual(A.sgCapo(10), 0);
  assert.strictEqual(A.sgCapo(12), 0);
});
test('capo maths: original shapes plus capo give the transposed key (Stand By Me)', function () {
  var s = find('Stand By Me');
  assert.strictEqual(A.pcOf(A.sgTranspose(s, 2).key), (A.pcOf('A') + A.sgCapo(2)) % 12);
});

console.log('\nSearch');
test('"crossroads eric clapton" finds Crossroads first', function () {
  assert.strictEqual(A.sgSearch('crossroads eric clapton')[0].t, 'Crossroads');
});
test('an artist alone lists all of that artist\'s songs', function () {
  var t = titles(A.sgSearch('clapton'));
  assert.ok(/Crossroads/.test(t) && /Wonderful Tonight/.test(t), t);
});
test('case, punctuation and partial words do not matter', function () {
  assert.strictEqual(A.sgSearch('  STAND   by-ME ')[0].t, 'Stand By Me');
  assert.strictEqual(A.sgSearch('wond tonig')[0].t, 'Wonderful Tonight');
  assert.strictEqual(A.sgSearch('johnny b goode')[0].t, 'Johnny B. Goode');
});
test('alternate spellings and artists find the song', function () {
  assert.strictEqual(A.sgSearch('knocking on heavens door')[0].t, "Knockin' on Heaven's Door");
  assert.strictEqual(A.sgSearch('kingsmen')[0].t, 'Louie Louie');
  assert.strictEqual(A.sgSearch('robert johnson')[0].t, 'Crossroads');
});
test('title matches outrank artist-only matches', function () {
  var r = A.sgSearch('beatles let');
  assert.strictEqual(r[0].t, 'Let It Be');
});
test('nonsense and empty queries return nothing', function () {
  assert.strictEqual(A.sgSearch('zzzz qqqq').length, 0);
  assert.strictEqual(A.sgSearch('').length, 0);
  assert.strictEqual(A.sgSearch('   ').length, 0);
  assert.strictEqual(A.sgSearch('!!!').length, 0);
});
test('every built-in song can be found by its own title', function () {
  A.SONGS.forEach(function (s) { assert.ok(A.sgSearch(s.t).some(function (x) { return x.t === s.t; }), s.t); });
});

console.log('\nOnline lookup helpers (no network)');
test('MusicBrainz URL is encoded and carries only plain words', function () {
  var u = A.sgMbUrl('Crossroads "Eric" Clapton) OR (x');
  assert.ok(/^https:\/\/musicbrainz\.org\/ws\/2\/recording\?query=/.test(u));
  var q = decodeURIComponent(u.split('query=')[1].split('&')[0]);
  assert.strictEqual(q, 'recording:(crossroads eric clapton or x) OR artist:(crossroads eric clapton or x)');
  assert.ok(/&fmt=json/.test(u));
});
test('ranking prefers a title and artist match, dedupes, and caps at 5', function () {
  var recs = [
    { id: '1', title: 'Crossroads', 'artist-credit': [{ name: 'Some Cover Band' }], score: 100, 'first-release-date': '2001-01-01' },
    { id: '2', title: 'Crossroads', 'artist-credit': [{ name: 'Cream' }, { name: 'x' }], score: 90, 'first-release-date': '1968-08-01', releases: [{ title: 'Wheels of Fire' }], length: 253000 },
    { id: '3', title: 'Crossroads (live)', 'artist-credit': [{ name: 'Eric Clapton' }], score: 95, 'first-release-date': '1996' },
    { id: '4', title: 'Crossroads', 'artist-credit': [{ name: 'Eric Clapton' }], score: 80, 'first-release-date': '1988' },
    { id: '5', title: 'Crossroads', 'artist-credit': [{ name: 'Eric Clapton' }], score: 70, 'first-release-date': '1990' },
    { id: '6', title: 'Unrelated', 'artist-credit': [{ name: 'Nobody' }], score: 100 },
    { id: '7', title: 'Layla', 'artist-credit': [{ name: 'Eric Clapton' }], score: 60 }
  ];
  var r = A.sgRank('crossroads eric clapton', recs);
  assert.ok(r.length <= 5);
  assert.strictEqual(r[0].artist, 'Eric Clapton');
  assert.strictEqual(r[0].title, 'Crossroads');
  assert.strictEqual(r[0].year, '1988', 'of the exact duplicates, the best-scoring one is kept');
  assert.ok(!r.some(function (x) { return x.title === 'Unrelated'; }));
  var keysSeen = {};
  r.forEach(function (x) { var k = x.title + '|' + x.artist; assert.ok(!keysSeen[k], 'duplicate ' + k); keysSeen[k] = 1; });
});
test('artist credits with join phrases are joined', function () {
  var r = A.sgRank('song', [{ title: 'Song', 'artist-credit': [{ name: 'A', joinphrase: ' & ' }, { name: 'B' }], score: 1 }]);
  assert.strictEqual(r[0].artist, 'A & B');
});
test('ranking copes with missing and odd fields', function () {
  assert.deepStrictEqual(JSON.parse(JSON.stringify(A.sgRank('x', null))), []);
  assert.deepStrictEqual(JSON.parse(JSON.stringify(A.sgRank('x', [null, {}, { title: 'x' }]))).map(function (o) { return o.title; }), ['x']);
});
test('track length formats as m:ss', function () {
  assert.strictEqual(A.sgFmtLen(253000), '4:13');
  assert.strictEqual(A.sgFmtLen(60000), '1:00');
  assert.strictEqual(A.sgFmtLen(0), '');
  assert.strictEqual(A.sgFmtLen(-5), '');
});
test('Wikipedia URL is encoded, asks for CORS, and picks the page with a summary', function () {
  var u = A.sgWikiUrl('Cross Road Blues & more');
  assert.ok(/origin=\*/.test(u) && /explaintext=1/.test(u) && /gsrsearch=Cross%20Road%20Blues%20%26%20more/.test(u), u);
  var p = A.sgWikiPick({ query: { pages: { '123': { title: 'Cross Road Blues', extract: 'A song.', fullurl: 'https://en.wikipedia.org/wiki/Cross_Road_Blues' } } } });
  assert.strictEqual(p.title, 'Cross Road Blues');
  assert.strictEqual(p.url, 'https://en.wikipedia.org/wiki/Cross_Road_Blues');
});
test('Wikipedia result is rejected when empty or when the link is not a Wikipedia link', function () {
  assert.strictEqual(A.sgWikiPick(null), null);
  assert.strictEqual(A.sgWikiPick({}), null);
  assert.strictEqual(A.sgWikiPick({ query: { pages: { '1': { title: 'x', extract: '', fullurl: 'https://en.wikipedia.org/wiki/x' } } } }), null);
  assert.strictEqual(A.sgWikiPick({ query: { pages: { '1': { title: 'x', extract: 'text', fullurl: 'javascript:alert(1)' } } } }), null);
  assert.strictEqual(A.sgWikiPick({ query: { pages: { '1': { title: 'x', extract: 'text', fullurl: 'https://evil.example/x' } } } }), null);
});

console.log('\n' + passed + ' passed, ' + failed + ' failed');
process.exit(failed ? 1 : 0);
