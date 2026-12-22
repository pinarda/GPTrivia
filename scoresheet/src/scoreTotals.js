import {
  getMergedRoundScoreMap,
  getPlayerFieldForName,
  getRoundScoreValue,
} from './playerScores';

function roundToDisplay(value) {
  return typeof value === 'number' ? parseFloat(value.toFixed(2)) : value;
}

function isNumericScore(value) {
  return typeof value === 'number' && !Number.isNaN(value);
}

export function playerMatchesAnyCreator(round, player) {
  return Boolean(player) && [round?.creator, round?.secondary_creator]
    .some(name => getPlayerFieldForName(name) === player);
}

export function isMedianScoreAssigned(assignments, player, roundId) {
  return Boolean(assignments?.[player]?.includes(roundId));
}

export function getRoundMedian(round, assignments) {
  const scores = Object.entries(getMergedRoundScoreMap(round))
    .filter(([field, value]) => (
      isNumericScore(value) &&
      !playerMatchesAnyCreator(round, field) &&
      !isMedianScoreAssigned(assignments, field, round.id)
    ))
    .map(([, value]) => value)
    .sort((a, b) => a - b);
  if (!scores.length) return null;

  const middle = Math.floor(scores.length / 2);
  return scores.length % 2 ? scores[middle] : (scores[middle - 1] + scores[middle]) / 2;
}

export function getRoundScoreForDisplay(round, player, medianScores, assignments) {
  const usesMedian = !playerMatchesAnyCreator(round, player) &&
    isMedianScoreAssigned(assignments, player, round.id);
  return roundToDisplay(usesMedian ? medianScores?.[round.id] ?? null : getRoundScoreValue(round, player));
}

export function getDisplayedJokerBonus(rounds, player, selectedIds, medianScores, assignments) {
  const selected = rounds.filter(round => selectedIds?.includes(round.id));
  const weight = selected.length > 1 ? 0.5 : 1;
  let total = null;
  for (const round of selected) {
    const creatorMedian = playerMatchesAnyCreator(round, player) ? medianScores?.[round.id] : null;
    const score = creatorMedian ?? getRoundScoreForDisplay(round, player, medianScores, assignments);
    if (isNumericScore(score)) total = (total ?? 0) + score * weight;
  }
  return roundToDisplay(total);
}

export function getDisplayedCreatorBonus(rounds, player, medianScores) {
  let total = null;
  for (const round of rounds) {
    const median = medianScores?.[round.id];
    if (playerMatchesAnyCreator(round, player) && isNumericScore(median)) {
      total = (total ?? 0) + median;
    }
  }
  return roundToDisplay(total);
}

export function getDisplayedFinalTotal(rounds, player, selectedIds, medianScores, assignments) {
  const values = [
    ...rounds.map(round => getRoundScoreForDisplay(round, player, medianScores, assignments)),
    getDisplayedCreatorBonus(rounds, player, medianScores),
    getDisplayedJokerBonus(rounds, player, selectedIds, medianScores, assignments),
  ].filter(isNumericScore);
  return values.length ? roundToDisplay(values.reduce((sum, value) => sum + value, 0)) : null;
}

export function getSortableFinalTotal(...args) {
  return getDisplayedFinalTotal(...args) ?? 0;
}

export function getHighestScoringRoundIds(rounds, player, medianScores, assignments) {
  let highestScore = null;
  let highestIds = [];
  for (const round of rounds) {
    const score = getRoundScoreForDisplay(round, player, medianScores, assignments);
    if (!isNumericScore(score)) continue;
    if (highestScore === null || score > highestScore) {
      highestScore = score;
      highestIds = [round.id];
    } else if (score === highestScore) {
      highestIds.push(round.id);
    }
  }
  return highestIds;
}

export function comparePlayersForDisplay({
  playerA,
  playerB,
  players,
  rounds,
  selectedRounds,
  medianScores,
  medianScoreAssignments,
  tiebreakWinner,
  isSortAscending = false,
}) {
  const totalScoreA = getSortableFinalTotal(
    rounds,
    playerA,
    selectedRounds?.[playerA],
    medianScores,
    medianScoreAssignments,
  );
  const totalScoreB = getSortableFinalTotal(
    rounds,
    playerB,
    selectedRounds?.[playerB],
    medianScores,
    medianScoreAssignments,
  );
  const scoreDifference = isSortAscending ? totalScoreA - totalScoreB : totalScoreB - totalScoreA;

  if (scoreDifference !== 0) {
    return scoreDifference;
  }

  const normalizedTiebreakWinner = getPlayerFieldForName(tiebreakWinner);
  if (normalizedTiebreakWinner) {
    if (playerA === normalizedTiebreakWinner && playerB !== normalizedTiebreakWinner) {
      return -1;
    }
    if (playerB === normalizedTiebreakWinner && playerA !== normalizedTiebreakWinner) {
      return 1;
    }
  }

  const playerOrder = Array.isArray(players) ? players : [];
  const playerAIndex = playerOrder.indexOf(playerA);
  const playerBIndex = playerOrder.indexOf(playerB);
  if (playerAIndex !== -1 && playerBIndex !== -1 && playerAIndex !== playerBIndex) {
    return playerAIndex - playerBIndex;
  }

  return String(playerA || '').localeCompare(String(playerB || ''));
}
