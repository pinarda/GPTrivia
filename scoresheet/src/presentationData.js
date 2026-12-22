import { getPlayerFieldForName } from './playerScores';

export function parsePresentationJson(value, fallback) {
  if (value === null || value === undefined || value === '') {
    return fallback;
  }

  if (typeof value === 'object') {
    return value;
  }

  if (typeof value !== 'string') {
    return fallback;
  }

  try {
    return JSON.parse(value);
  } catch {
    // Older responses use Python dictionary syntax.
  }
  try {
    return JSON.parse(
      value
        .replace(/'/g, '"')
        .replace(/^"/, '"')
        .replace(/"$/, '"')
        .replace(/~~~~/g, "'"),
    );
  } catch (error) {
    return fallback;
  }
}

export function resolvePresentationPlayers(playerList, defaultPlayers) {
  const parsedPlayerList = parsePresentationJson(playerList, {});
  if (!parsedPlayerList || Object.keys(parsedPlayerList).length === 0) {
    return [...defaultPlayers];
  }

  return Object.keys(parsedPlayerList)
    .map(player => getPlayerFieldForName(player))
    .filter(Boolean);
}

// Legacy selections were titles. Numbers are database IDs, even when a title is numeric.
export function resolveRoundSelections(stored, rounds, limit = rounds.length) {
  const selections = {};
  const validIds = new Set(rounds.map(round => round.id));
  for (const [player, selection] of Object.entries(parsePresentationJson(stored, {}) || {})) {
    const field = getPlayerFieldForName(player);
    const refs = Array.isArray(selection) ? selection : [selection];
    const ids = refs.map(ref => {
      if (typeof ref === 'number') return ref;
      if (!ref || ref === 'Select' || typeof ref !== 'string') return null;
      return rounds.find(round => round.title === ref.replace(/~~~~/g, "'"))?.id;
    }).filter(id => validIds.has(id));
    if (field && ids.length) selections[field] = [...new Set(ids)].slice(0, limit);
  }
  return selections;
}

export function getRoundLabels(rounds) {
  const counts = new Map();
  rounds.forEach(({ title }) => counts.set(title, (counts.get(title) || 0) + 1));
  return new Map(rounds.map(({ id, title }, index) => [
    id,
    !title ? `Round ${index + 1}` : counts.get(title) > 1 ? `R${index + 1}: ${title}` : title,
  ]));
}

export function resolveScoresheetDate(selectedDate, requestedDate, availableDates) {
  const normalizedDates = Array.isArray(availableDates) ? availableDates.filter(Boolean) : [];
  const isValidDateString = (value) => /^\d{4}-\d{2}-\d{2}$/.test(String(value || ''));

  if (selectedDate && isValidDateString(selectedDate)) {
    return selectedDate;
  }

  if (requestedDate && isValidDateString(requestedDate)) {
    return requestedDate;
  }

  if (!normalizedDates.length) {
    return '';
  }

  return [...normalizedDates].sort().reverse()[0] || '';
}
