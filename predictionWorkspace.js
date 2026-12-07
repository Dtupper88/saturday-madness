
export function resolvePredictedBracket(officialGames, picks = {}) {
  const games = officialGames.map(g => ({...g, team1:g.team1?{...g.team1}:null, team2:g.team2?{...g.team2}:null, predictedWinner:null}));
  const byId = new Map(games.map(g=>[g.id,g]));
  for (const g of games) {
    if (g.feederGameIds?.length) {
      const [leftId,rightId]=g.feederGameIds;
      g.team1=byId.get(leftId)?.predictedWinner ? {...byId.get(leftId).predictedWinner} : null;
      g.team2=byId.get(rightId)?.predictedWinner ? {...byId.get(rightId).predictedWinner} : null;
    }
    const pickedId=picks[g.id];
    if (pickedId && g.team1 && g.team2 && [g.team1.id,g.team2.id].includes(pickedId))
      g.predictedWinner=pickedId===g.team1.id?g.team1:g.team2;
  }
  return games;
}
export function choosePrediction(officialGames, currentPicks, gameId, teamId) {
  const resolved=resolvePredictedBracket(officialGames,currentPicks);
  const game=resolved.find(g=>g.id===gameId);
  if (!game) throw new Error('Matchup not found.');
  if (!game.team1 || !game.team2) throw new Error('Choose winners in the earlier round first.');
  if (![game.team1.id,game.team2.id].includes(teamId)) throw new Error('That team is not in this matchup.');
  const next={...currentPicks,[gameId]:teamId};
  // Re-resolve in bracket order and discard any later pick whose participants changed.
  const check=resolvePredictedBracket(officialGames,next);
  for (const g of check) if (next[g.id] && !g.predictedWinner) delete next[g.id];
  return next;
}
export function predictionCompletion(officialGames,picks) {
  const resolved=resolvePredictedBracket(officialGames,picks);
  const chosen=resolved.filter(g=>g.predictedWinner).length;
  return {chosen,total:31,complete:chosen===31,percent:Math.round(chosen/31*100)};
}
export function comparePicks(myPicks,otherPicks,officialGames) {
  const games=officialGames.map(g=>({gameId:g.id,round:g.roundName,myPick:myPicks?.[g.id]??null,otherPick:otherPicks?.[g.id]??null,same:!!myPicks?.[g.id]&&myPicks[g.id]===otherPicks?.[g.id]}));
  const comparable=games.filter(g=>g.myPick&&g.otherPick);
  return {games,agreements:comparable.filter(g=>g.same).length,differences:comparable.filter(g=>!g.same).length,compared:comparable.length};
}
