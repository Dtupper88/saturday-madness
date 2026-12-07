
import test from 'node:test';
import assert from 'node:assert/strict';
import {buildTournament} from './bracketEngine.js';
import {choosePrediction,resolvePredictedBracket,predictionCompletion,comparePicks} from './predictionWorkspace.js';
const regions=['N','S','E','W'].map(r=>Array.from({length:8},(_,i)=>({id:r+i,name:r+' '+i,seed:i+1})));
test('predicted winners populate later-round matchups',()=>{
 const g=buildTournament(regions); let p={};
 p=choosePrediction(g,p,'R32-0-0','N0'); p=choosePrediction(g,p,'R32-0-1','N3');
 const r=resolvePredictedBracket(g,p);
 assert.equal(r.find(x=>x.id==='S16-0-0').team1.id,'N0');
 assert.equal(r.find(x=>x.id==='S16-0-0').team2.id,'N3');
});
test('changing an earlier pick clears incompatible later picks',()=>{
 const g=buildTournament(regions); let p={};
 p=choosePrediction(g,p,'R32-0-0','N0'); p=choosePrediction(g,p,'R32-0-1','N3');
 p=choosePrediction(g,p,'S16-0-0','N0');
 p=choosePrediction(g,p,'R32-0-0','N7');
 assert.equal(p['S16-0-0'],undefined);
});
test('completion and comparison summarize picks',()=>{
 const g=buildTournament(regions); let a={},b={};
 a=choosePrediction(g,a,'R32-0-0','N0'); b=choosePrediction(g,b,'R32-0-0','N7');
 assert.equal(predictionCompletion(g,a).chosen,1);
 const c=comparePicks(a,b,g); assert.equal(c.differences,1); assert.equal(c.agreements,0);
});
