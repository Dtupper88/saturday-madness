// Pure tournament engine: 32 teams, four regions, 31 games.
export const REGIONS = ['North', 'South', 'East', 'West'];
export const ROUND_NAMES = ['Round of 32', 'Sweet 16', 'Elite Eight', 'Final Four', 'National Championship'];

export function buildTournament(teamsByRegion) {
  if (!Array.isArray(teamsByRegion) || teamsByRegion.length !== 4) throw new Error('Exactly four regions are required.');
  const games = [];
  for (let r = 0; r < 4; r++) {
    const teams = teamsByRegion[r];
    if (!Array.isArray(teams) || teams.length !== 8) throw new Error(`${REGIONS[r]} must contain exactly eight teams.`);
    const seen = new Set();
    for (const t of teams) {
      if (!t?.id || !t?.name || seen.has(t.id)) throw new Error('Every team needs a unique id and a name.');
      seen.add(t.id);
    }
    const pairs = [[0,7],[3,4],[1,6],[2,5]];
    pairs.forEach(([a,b], i) => games.push(makeGame(`R32-${r}-${i}`, 0, REGIONS[r], i, teams[a], teams[b])));
    for (let i = 0; i < 2; i++) games.push(makeGame(`S16-${r}-${i}`, 1, REGIONS[r], i, null, null, [`R32-${r}-${i*2}`,`R32-${r}-${i*2+1}`]));
    games.push(makeGame(`E8-${r}`, 2, REGIONS[r], 0, null, null, [`S16-${r}-0`,`S16-${r}-1`]));
  }
  games.push(makeGame('FF-0', 3, 'Final Four', 0, null, null, ['E8-0','E8-1']));
  games.push(makeGame('FF-1', 3, 'Final Four', 1, null, null, ['E8-2','E8-3']));
  games.push(makeGame('NCG', 4, 'Championship', 0, null, null, ['FF-0','FF-1']));
  return games;
}
function makeGame(id, round, region, slot, team1, team2, feederGameIds=[]) {
  return {id, round, roundName:ROUND_NAMES[round], region, slot, team1:team1 ? {...team1} : null, team2:team2 ? {...team2} : null, feederGameIds, score1:null, score2:null, winnerId:null, status:'upcoming', venue:null, kickoff:null, neutral:round>=3};
}
export function resolveTournament(games) {
  const result = games.map(g => ({...g, team1:g.team1?{...g.team1}:null, team2:g.team2?{...g.team2}:null}));
  const byId = new Map(result.map(g => [g.id,g]));
  for (const game of result) {
    if (game.feederGameIds.length) {
      const [a,b] = game.feederGameIds.map(id => byId.get(id));
      game.team1 = a?.winnerId ? {...(a.winnerId===a.team1?.id?a.team1:a.team2)} : null;
      game.team2 = b?.winnerId ? {...(b.winnerId===b.team1?.id?b.team1:b.team2)} : null;
      // A downstream result is invalidated if its participants changed.
      if (!game.team1 || !game.team2 || ![game.team1.id,game.team2.id].includes(game.winnerId)) {
        game.winnerId=null; game.score1=null; game.score2=null; game.status='upcoming';
      }
    }
    if (game.winnerId && (!game.team1 || !game.team2 || ![game.team1.id,game.team2.id].includes(game.winnerId))) {
      game.winnerId=null; game.score1=null; game.score2=null; game.status='upcoming';
    }
  }
  return result;
}
export function recordFinalScore(games, gameId, score1, score2) {
  if (!Number.isInteger(score1) || !Number.isInteger(score2) || score1 < 0 || score2 < 0) throw new Error('Enter non-negative whole-number scores.');
  if (score1 === score2) throw new Error('A completed game must have a winner; tied scores are not allowed.');
  const current = resolveTournament(games);
  const game = current.find(g => g.id === gameId);
  if (!game) throw new Error('Game not found.');
  if (!game.team1 || !game.team2) throw new Error('Both teams must be determined before this game can be completed.');
  game.score1=score1; game.score2=score2; game.winnerId=score1>score2?game.team1.id:game.team2.id; game.status='completed';
  return resolveTournament(current);
}
export function clearGameResult(games, gameId) {
  const current=resolveTournament(games), game=current.find(g=>g.id===gameId);
  if (!game) throw new Error('Game not found.');
  game.score1=null; game.score2=null; game.winnerId=null; game.status='upcoming';
  return resolveTournament(current);
}
export function getChampion(games) {
  const g=games.find(x=>x.id==='NCG');
  return g?.winnerId ? (g.winnerId===g.team1?.id?g.team1:g.team2) : null;
}
export function getProgress(games) {
  const completed=games.filter(g=>g.status==='completed').length;
  return {completed,total:31,percent:Math.round(completed/31*100)};
}
