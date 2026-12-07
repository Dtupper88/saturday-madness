import { ROUND_NAMES } from './bracketEngine.js';

export const ROUND_POINTS = Object.freeze([10, 20, 40, 80, 160]);
export const PERFECT_BRACKET_POINTS = 800;

export function scorePrediction(officialGames, picks, tieBreak = {}) {
  const gameById = new Map(officialGames.map(g => [g.id, g]));
  let points = 0, correctPicks = 0, gradedPicks = 0;
  const byRound = ROUND_POINTS.map(() => ({correct:0, graded:0, points:0}));
  for (const [gameId, predictedTeamId] of Object.entries(picks ?? {})) {
    const game = gameById.get(gameId);
    if (!game || game.status !== 'completed' || !game.winnerId) continue;
    const round = game.round;
    if (!Number.isInteger(round) || round < 0 || round > 4) continue;
    gradedPicks++;
    byRound[round].graded++;
    if (predictedTeamId === game.winnerId) {
      correctPicks++;
      points += ROUND_POINTS[round];
      byRound[round].correct++;
      byRound[round].points += ROUND_POINTS[round];
    }
  }
  const championship = gameById.get('NCG');
  const actualCombined = championship?.status === 'completed' &&
    Number.isInteger(championship.score1) && Number.isInteger(championship.score2)
      ? championship.score1 + championship.score2 : null;
  const actualWinnerScore = championship?.status === 'completed'
    ? (championship.winnerId === championship.team1?.id ? championship.score1 : championship.score2)
    : null;
  const predictedCombined = Number.isFinite(Number(tieBreak.predictedTeam1Score)) &&
    Number.isFinite(Number(tieBreak.predictedTeam2Score))
      ? Number(tieBreak.predictedTeam1Score) + Number(tieBreak.predictedTeam2Score) : null;
  const predictedWinnerScore = Number.isFinite(Number(tieBreak.predictedWinnerScore))
      ? Number(tieBreak.predictedWinnerScore) : null;
  return {
    points, correctPicks, gradedPicks,
    accuracy: gradedPicks ? Math.round(correctPicks / gradedPicks * 1000) / 10 : 0,
    byRound: byRound.map((r, i) => ({round:ROUND_NAMES[i], ...r})),
    tieBreak: {
      predictedCombined,
      actualCombined,
      combinedDifference: predictedCombined === null || actualCombined === null ? null : Math.abs(predictedCombined-actualCombined),
      predictedWinnerScore,
      actualWinnerScore,
      winnerScoreDifference: predictedWinnerScore === null || actualWinnerScore === null ? null : Math.abs(predictedWinnerScore-actualWinnerScore)
    }
  };
}

// Positive means a should rank above b. Tie-breakers only apply after points.
export function comparePredictionEntries(a, b) {
  if (a.points !== b.points) return b.points - a.points;
  const ac = a.tieBreak?.combinedDifference, bc = b.tieBreak?.combinedDifference;
  if (ac !== bc) {
    if (ac === null || ac === undefined) return 1;
    if (bc === null || bc === undefined) return -1;
    return ac - bc;
  }
  const aw = a.tieBreak?.winnerScoreDifference, bw = b.tieBreak?.winnerScoreDifference;
  if (aw !== bw) {
    if (aw === null || aw === undefined) return 1;
    if (bw === null || bw === undefined) return -1;
    return aw - bw;
  }
  return 0;
}

export function rankPredictionEntries(entries) {
  return [...entries].sort(comparePredictionEntries).map((entry, index) => ({...entry, rank:index+1}));
}
