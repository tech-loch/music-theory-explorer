/* Study tab theory tests. Run with:  node tests/study.test.js
   Pulls the ST logic block out of index.html, so it tests the shipped code. */
'use strict';
var fs=require('fs'),path=require('path'),vm=require('vm'),assert=require('assert');
var html=fs.readFileSync(path.join(__dirname,'..','index.html'),'utf8');
var block=html.match(/\/\* ST:BEGIN[\s\S]*?\/\* ST:END \*\//)[0];
var ctx={};vm.createContext(ctx);
vm.runInContext(block+'\nthis.api={build:build,F:F,up:up,pc:pc,GEN:GEN,nameChord:nameChord,streak:streak};',ctx);
var A=ctx.api,n=0;
function eq(a,b){assert.strictEqual(a,b);n++;}
function sp(r,f){return A.build(r,A.F[f]).join(' ');}
eq(sp('C','major'),'C D E F G A B');
eq(sp('F#','major'),'F# G# A# B C# D# E#');
eq(sp('Db','major'),'Db Eb F Gb Ab Bb C');
eq(sp('A','minor'),'A B C D E F G');
eq(sp('Eb','min'),'Eb Gb Bb');
eq(sp('B','dim'),'B D F');
eq(sp('G','dom7'),'G B D F');
eq(sp('B','m7b5'),'B D F A');
eq(sp('A','blues'),'A C D Eb E G');
eq(sp('E','minpent'),'E G A B D');
eq(sp('D','dorian'),'D E F G A B C');
eq(sp('F','lydian'),'F G A B C D E');
eq(A.nameChord([0,4,7]).join(),'C');
eq(A.nameChord([9,0,4]).join(),'Am');
assert.ok(A.nameChord([0,4,7,9]).indexOf('Am7')>=0);n++;
eq(A.streak({'2026-12-29':1,'2026-12-30':1},'2026-12-30'),2);
eq(A.streak({'2026-12-29':1},'2026-12-30'),1);
eq(A.streak({'2026-12-28':1},'2026-12-30'),0);
eq(A.streak({'2026-12-31':1,'2027-01-01':1},'2027-01-01'),2);
/* every generator, many times: answer is offered once, four distinct choices, no double accidentals */
var seed=1;function rnd(){seed=(seed*16807)%2147483647;return seed/2147483647;}
Object.keys(A.GEN).forEach(function(g){
  for(var i=0;i<3000;i++){
    var q=A.GEN[g](rnd);
    assert.strictEqual(q.o.filter(function(o){return o===q.a;}).length,1,g+' '+q.q);
    assert.strictEqual(new Set(q.o).size,4,g+' '+q.q+' '+q.o);
    assert.ok(!/undefined|##|bb(?![a-z])/.test(q.q+' '+q.a+' '+q.o.join(' ')),g+' '+q.q+' '+q.o);
  }
  n++;
});
console.log(n+' checks passed');
