export function getScoreCellJokerAction(currentJokerRounds, roundId, secondaryJokerMode = false) {
  const normalizedRounds = Array.isArray(currentJokerRounds)
    ? currentJokerRounds.filter(Boolean)
    : [];
  const roundIsJoker = Boolean(roundId && normalizedRounds.includes(roundId));

  if (roundIsJoker) {
    return {
      label: 'Clear Joker',
      mode: 'clear',
    };
  }

  if (secondaryJokerMode && normalizedRounds.length === 1) {
    return {
      label: 'Add as 2nd Joker',
      mode: 'secondary',
    };
  }

  if (secondaryJokerMode && normalizedRounds.length >= 2) {
    return {
      label: 'Replace 2nd Joker',
      mode: 'secondary',
    };
  }

  return {
    label: 'Set as Joker',
    mode: 'primary',
  };
}
