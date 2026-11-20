import {
  getDisplayNameForPlayerField,
  getPlayerFieldForName,
  getRoundScoreValue,
} from './playerScores';

function roundToDisplay(value) {
  return typeof value === 'number' ? parseFloat(value.toFixed(2)) : value;
}

function isNumericScore(value) {
  return typeof value === 'number' && !Number.isNaN(value);
}

function normalizeCreatorName(name) {
  if (name === 'Dad') {
    return 'Dan';
  }
  if (name === 'Mom') {
    return 'Debi';
  }
  return name;
}

function getScoreFieldForCreator(name) {
  const normalizedName = normalizeCreatorName(name || '');
  return getPlayerFieldForName(normalizedName);
}

function getRoundCreatorNames(round) {
  return [round?.creator, round?.secondary_creator]
    .map(name => normalizeCreatorName(name || ''))
    .filter(Boolean);
}

function getSelectedJokerRounds(selectedRoundSelection) {
  if (Array.isArray(selectedRoundSelection)) {
    return [...new Set(
      selectedRoundSelection.filter(title => title && title !== 'Select')
    )].slice(0, 2);
  }

  if (selectedRoundSelection && selectedRoundSelection !== 'Select') {
    return [selectedRoundSelection];
  }

  return [];
}

function getJokerRoundWeight(selectedRoundTitles) {
  return selectedRoundTitles.length > 1 ? 0.5 : 1;
}

function playerMatchesCreator(roundCreator, player) {
  const playerName = getDisplayNameForPlayerField(player);
  if (playerName === 'Dan') {
    return roundCreator === 'Dad' || roundCreator === 'Dan';
  }
  if (playerName === 'Debi') {
    return roundCreator === 'Mom' || roundCreator === 'Debi';
  }
  return roundCreator === playerName;
}

function playerMatchesAnyCreator(round, player) {
  return getRoundCreatorNames(round).some(roundCreator => playerMatchesCreator(roundCreator, player));
}

export function getEffectiveRoundScore(scores, player, round) {
  const scoreMap = scores?.[player];
  if (scoreMap && Object.prototype.hasOwnProperty.call(scoreMap, round.title)) {
    return scoreMap[round.title];
  }
  return getRoundScoreValue(round, player);
}

export function getDisplayedRoundScore(scores, player, round) {
  return roundToDisplay(getEffectiveRoundScore(scores, player, round));
}

export function isMedianScoreAssigned(medianScoreAssignments, player, roundTitle) {
  const assignedRounds = medianScoreAssignments?.[player];
  if (Array.isArray(assignedRounds)) {
    return assignedRounds.includes(roundTitle);
  }
  return assignedRounds === roundTitle;
}

export function getRoundScoreForDisplay(rounds, scores, player, round, medianScores, medianScoreAssignments) {
  const usesMedian = (
    !playerMatchesAnyCreator(round, player) &&
    isMedianScoreAssigned(medianScoreAssignments, player, round.title)
  );
  if (usesMedian) {
    const roundIndex = (rounds || []).indexOf(round);
    const medianScore = medianScores?.[roundIndex];
    return isNumericScore(medianScore) ? roundToDisplay(medianScore) : null;
  }

  return getDisplayedRoundScore(scores, player, round);
}

function getSelectedCreatorRoundMedian(rounds, player, selectedRoundTitle, medianScores) {
  if (!selectedRoundTitle || selectedRoundTitle === 'Select') {
    return null;
  }

  const selectedRoundIndex = (rounds || []).findIndex(round => {
    return round.title === selectedRoundTitle && playerMatchesAnyCreator(round, player);
  });
  if (selectedRoundIndex === -1) {
    return null;
  }

  const medianScore = medianScores?.[selectedRoundIndex];
  return isNumericScore(medianScore) ? medianScore : null;
}

export function getDisplayedJokerBonus(
  rounds,
  scores,
  player,
  selectedRoundSelection,
  medianScores,
  medianScoreAssignments,
) {
  const selectedRoundTitles = getSelectedJokerRounds(selectedRoundSelection);
  if (!selectedRoundTitles.length) {
    return null;
  }

  const roundWeight = getJokerRoundWeight(selectedRoundTitles);
  let total = 0;
  let hasValue = false;

  selectedRoundTitles.forEach(selectedRoundTitle => {
    const selectedCreatorMedian = getSelectedCreatorRoundMedian(rounds, player, selectedRoundTitle, medianScores);
    if (isNumericScore(selectedCreatorMedian)) {
      total += selectedCreatorMedian * roundWeight;
      hasValue = true;
      return;
    }

    const selectedRound = (rounds || []).find(round => round.title === selectedRoundTitle);
    if (!selectedRound) {
      return;
    }

    const score = getRoundScoreForDisplay(
      rounds,
      scores,
      player,
      selectedRound,
      medianScores,
      medianScoreAssignments,
    );
    if (isNumericScore(score)) {
      total += score * roundWeight;
      hasValue = true;
    }
  });

  return hasValue ? roundToDisplay(total) : null;
}

function getCreatorBonusState(rounds, player, selectedRoundTitle, medianScores) {
  let total = 0;
  let hasValue = false;

  (rounds || [])
    .filter(round => playerMatchesAnyCreator(round, player))
    .forEach(round => {
      const medianScore = medianScores?.[rounds.indexOf(round)];
      if (isNumericScore(medianScore)) {
        total += medianScore;
        hasValue = true;
      }
    });

  return { total, hasValue };
}

export function getDisplayedCreatorBonus(rounds, player, selectedRoundTitle, medianScores) {
  const { total, hasValue } = getCreatorBonusState(rounds, player, selectedRoundTitle, medianScores);
  return hasValue ? roundToDisplay(total) : null;
}

function getDisplayedRoundTotalState(rounds, scores, player, medianScores, medianScoreAssignments) {
  let total = 0;
  let hasValue = false;

  (rounds || []).forEach(round => {
    const score = getRoundScoreForDisplay(
      rounds,
      scores,
      player,
      round,
      medianScores,
      medianScoreAssignments,
    );
    if (isNumericScore(score)) {
      total += score;
      hasValue = true;
    }
  });

  return { total, hasValue };
}

export function getSortableFinalTotal(
  rounds,
  scores,
  player,
  selectedRoundTitle,
  medianScores,
  medianScoreAssignments,
) {
  const displayedRoundTotal = (rounds || []).reduce((sum, round) => {
    const score = getRoundScoreForDisplay(
      rounds,
      scores,
      player,
      round,
      medianScores,
      medianScoreAssignments,
    );
    return sum + (isNumericScore(score) ? score : 0);
  }, 0);

  const creatorBonus = getDisplayedCreatorBonus(rounds, player, selectedRoundTitle, medianScores);
  const jokerBonus = getDisplayedJokerBonus(
    rounds,
    scores,
    player,
    selectedRoundTitle,
    medianScores,
    medianScoreAssignments,
  );

  return roundToDisplay(
    displayedRoundTotal +
    (isNumericScore(creatorBonus) ? creatorBonus : 0) +
    (isNumericScore(jokerBonus) ? jokerBonus : 0)
  ) || 0;
}

export function getHighestScoringRoundTitles(
  rounds,
  scores,
  player,
  medianScores,
  medianScoreAssignments,
) {
  let highestScore = null;
  let highestTitles = [];

  (rounds || []).forEach(round => {
    const score = getRoundScoreForDisplay(
      rounds,
      scores,
      player,
      round,
      medianScores,
      medianScoreAssignments,
    );
    if (!isNumericScore(score)) {
      return;
    }
    if (highestScore === null || score > highestScore) {
      highestScore = score;
      highestTitles = [round.title];
      return;
    }
    if (score === highestScore) {
      highestTitles.push(round.title);
    }
  });

  return highestTitles;
}

export function comparePlayersForDisplay({
  playerA,
  playerB,
  players,
  rounds,
  scores,
  selectedRounds,
  medianScores,
  medianScoreAssignments,
  tiebreakWinner,
  isSortAscending = false,
}) {
  const totalScoreA = getSortableFinalTotal(
    rounds,
    scores,
    playerA,
    selectedRounds?.[playerA],
    medianScores,
    medianScoreAssignments,
  );
  const totalScoreB = getSortableFinalTotal(
    rounds,
    scores,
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

export function getDisplayedFinalTotal(
  rounds,
  scores,
  player,
  selectedRoundTitle,
  medianScores,
  medianScoreAssignments,
) {
  const roundTotalState = getDisplayedRoundTotalState(
    rounds,
    scores,
    player,
    medianScores,
    medianScoreAssignments,
  );
  const creatorBonusState = getCreatorBonusState(rounds, player, selectedRoundTitle, medianScores);
  const jokerBonus = getDisplayedJokerBonus(
    rounds,
    scores,
    player,
    selectedRoundTitle,
    medianScores,
    medianScoreAssignments,
  );

  if (!roundTotalState.hasValue && !creatorBonusState.hasValue && !isNumericScore(jokerBonus)) {
    return null;
  }

  return roundToDisplay(
    roundTotalState.total +
    creatorBonusState.total +
    (isNumericScore(jokerBonus) ? jokerBonus : 0)
  );
}

export function clearCreatorScoreForRound(scores, players, roundTitle, newCreatorName) {
  const creatorNames = Array.isArray(newCreatorName) ? newCreatorName : [newCreatorName];
  const creatorFields = [...new Set(
    creatorNames
      .map(name => getScoreFieldForCreator(name))
      .filter(scoreField => scoreField && (players || []).includes(scoreField))
  )];

  if (!creatorFields.length) {
    return scores;
  }

  return creatorFields.reduce((nextScores, scoreField) => ({
    ...nextScores,
    [scoreField]: {
      ...(nextScores?.[scoreField] || {}),
      [roundTitle]: null,
    },
  }), scores);
}
