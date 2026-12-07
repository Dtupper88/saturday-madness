import test from 'node:test';
import assert from 'node:assert/strict';
import {scorePrediction, comparePredictionEntries, rankPredictionEntries, PERFECT_BRACKET_POINTS} from './predictionEngine.js';
const completed = [];
for (let round=0; round<5; round++) {
  const count=[16,8,4,2,1][round];
  for (let i=0;i<count;i++) completed.push({
    id:`g${round}-${i}`,round,status:'completed',winnerId:`w${round}-${i}`,
    team1:{id:`w${round}-${i}`},team2:{id:`l${round}-${i}`},
    score1:round===4?31:20,score2:round===4?24:10
  });
}
completed[completed.length-1].id='NCG';
test('perfect bracket totals 800 points',()=>{
  const picks=Object.fromEntries(completed.map(g=>[g.id,g.winnerId]));
  const s=scorePrediction(completed,picks,{predictedTeam1Score:31,predictedTeam2Score:24,predictedWinnerScore:31});
  assert.equal(s.points,PERFECT_BRACKET_POINTS);
  assert.equal(s.correctPicks,31);
});
test('unplayed games do not count',()=>{
  const g=[{id:'x',round:0,status:'upcoming',winnerId:null}];
  assert.equal(scorePrediction(g,{x:'team'}).gradedPicks,0);
});
test('points rank first, then championship total difference, then winner score difference',()=>{
  const a={points:100,tieBreak:{combinedDifference:4,winnerScoreDifference:2}};
  const b={points:100,tieBreak:{combinedDifference:7,winnerScoreDifference:0}};
  const c={points:90,tieBreak:{combinedDifference:0,winnerScoreDifference:0}};
  assert.ok(comparePredictionEntries(a,b)<0);
  assert.ok(comparePredictionEntries(b,c)<0);
  assert.deepEqual(rankPredictionEntries([c,b,a]).map(x=>x.rank),[1,2,3]);
});
