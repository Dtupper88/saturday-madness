import test from 'node:test';
import assert from 'node:assert/strict';
import {buildTournament,recordFinalScore,clearGameResult,getChampion,getProgress} from './bracketEngine.js';
const regions=['N','S','E','W'].map((r)=>Array.from({length:8},(_,i)=>({id:r+i,name:r+' Team '+(i+1),seed:i+1})));
test('builds 31 games with four regions',()=>{const g=buildTournament(regions);assert.equal(g.length,31);assert.equal(g.filter(x=>x.round===0).length,16);assert.equal(g.filter(x=>x.round===1).length,8);});
test('advances winners through the championship',()=>{let g=buildTournament(regions);for(let round=0;round<5;round++){const ids=g.filter(x=>x.round===round).map(x=>x.id);for(const id of ids){const x=g.find(y=>y.id===id);g=recordFinalScore(g,id,20,10);}}assert.ok(getChampion(g));assert.equal(getProgress(g).completed,31);});
test('correcting a result clears dependent advancement',()=>{let g=buildTournament(regions);g=recordFinalScore(g,'R32-0-0',21,14);g=recordFinalScore(g,'R32-0-1',17,10);g=recordFinalScore(g,'S16-0-0',28,7);g=clearGameResult(g,'R32-0-0');assert.equal(g.find(x=>x.id==='S16-0-0').winnerId,null);assert.equal(g.find(x=>x.id==='S16-0-0').team1,null);});
test('rejects tied and invalid scores',()=>{const g=buildTournament(regions);assert.throws(()=>recordFinalScore(g,'R32-0-0',7,7));assert.throws(()=>recordFinalScore(g,'R32-0-0',-1,2));});
