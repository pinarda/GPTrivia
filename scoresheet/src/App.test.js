import {
  applyPresentationFieldsForSelectedDate,
  applyPatchToPresentationSnapshot,
  applyPatchToRoundSnapshot,
  buildScoresheetPatch,
  buildPresentationState,
  makeRoundSnapshot,
  normalizeMedianScoreAssignments,
  normalizeSelectedRounds,
  shouldIgnoreScoresheetMessage,
} from './sync';
import {
  getCrownTheme,
  getCrownStreak,
  getDisplayNameForPlayer,
  getInheritedCrownedWinner,
  getPlayerFieldForName,
  triggerCrownWinnerAnimation,
} from './crown';
import { DEFAULT_VISIBLE_PLAYERS } from './defaultPlayers';
import {
  getRoundLabels,
  resolveRoundSelections,
  resolvePresentationPlayers,
  resolveScoresheetDate,
} from './presentationData';
import {
  buildJokerRouletteSequence,
  JOKER_RANDOMIZE_VALUE,
  pickJokerRouletteIndex,
} from './jokerRoulette';
import {
  getPlayerIconUrl,
  readPlayerIconMap,
} from './playerIcons';
import {
  readPlayerColorMap,
} from './playerColors';
import {
  applyCooperativeScoreEntry,
  extractPlayersFromRounds,
  getDisplayNameForPlayerField,
  getRoundExtraScores,
  getRoundScoreValue,
  getPlayerStorageKey,
  removePlayerFromRound,
  setRoundCreator,
} from './playerScores';
import {
  getNormalizedStylePoints,
  getStylePointTheme,
  getStylePointTier,
  hasStylePointAward,
  incrementStylePoint,
  setStylePointValue,
} from './stylePoints';
import { getScoreCellJokerAction } from './scoreCellMenu';
import {
  comparePlayersForDisplay,
  getDisplayedCreatorBonus,
  getDisplayedFinalTotal,
  getDisplayedJokerBonus,
  getRoundMedian,
  getHighestScoringRoundIds,
  getRoundScoreForDisplay,
  getSortableFinalTotal,
} from './scoreTotals';

describe('scoresheet sync helpers', () => {
  test('buildScoresheetPatch only includes changed round and presentation fields', () => {
    const state = {
      rounds: [
        {
          id: 1,
          title: 'Round 1',
          creator: 'Alex',
          secondary_creator: '',
          major_category: 'Science',
          minor_category1: 'Physics',
          minor_category2: 'Space',
          date: '2026-03-12',
          round_number: 1,
          max_score: 10,
          replay: false,
          cooperative: false,
          notes: '',
          link: 'https://example.com/round-1',
          score_alex: 8.5,
          score_megan: 7,
        },
      ],
      selectedRounds: { score_alex: [1] },
      medianScoreAssignments: {},
      players: ['score_alex', 'score_megan'],
      host: 'Jenny',
      scorekeeper: 'Megan',
      tiebreakWinner: '',
      notes: 'Updated notes',
      stylePoints: { Alex: 1.5 },
      selectedDate: '2026-03-12',
      serverRoundSnapshot: {
        1: {
          creator: 'Alex',
          secondary_creator: '',
          title: 'Round 1',
          major_category: 'Science',
          minor_category1: 'Physics',
          minor_category2: 'Space',
          date: '2026-03-12',
          round_number: 1,
          max_score: 10,
          replay: false,
          cooperative: false,
          notes: '',
          link: 'https://example.com/round-1',
          score_alex: 5,
          score_megan: 7,
          score_ichigo: null,
          score_jenny: null,
          score_zach: null,
          score_debi: null,
          score_dan: null,
          score_chris: null,
          score_drew: null,
          score_tom: null,
          score_jeff: null,
          score_paige: null,
          score_dillon: null,
          extra_scores: {},
        },
      },
      serverPresentationSnapshot: {
        round_names: ['Round 1'],
        creator_list: ['Alex'],
        joker_round_indices: {},
        median_score_assignments: {},
        player_list: { score_alex: 'score_alex', score_megan: 'score_megan' },
        host: 'Alex',
        scorekeeper: 'Megan',
        tiebreak_winner: '',
        crowned_winner: '',
        notes: '',
        style_points: {},
      },
    };

    expect(buildScoresheetPatch(state)).toEqual({
      round_updates: [
        {
          id: 1,
          fields: {
            score_alex: 8.5,
          },
        },
      ],
      presentation_updates: {
        host: 'Jenny',
        joker_round_indices: { alex: 1 },
        notes: 'Updated notes',
        style_points: { Alex: 1.5 },
      },
      selected_date: '2026-03-12',
    });
  });

  test('shouldIgnoreScoresheetMessage only ignores matching sender and mutation ids', () => {
    const pendingMutationIds = new Set(['mutation-1']);

    expect(
      shouldIgnoreScoresheetMessage(
        { client_id: 'client-1', mutation_id: 'mutation-1' },
        'client-1',
        pendingMutationIds,
      ),
    ).toBe(true);

    expect(
      shouldIgnoreScoresheetMessage(
        { client_id: 'client-2', mutation_id: 'mutation-1' },
        'client-1',
        pendingMutationIds,
      ),
    ).toBe(false);

    expect(
      shouldIgnoreScoresheetMessage(
        { client_id: 'client-1', mutation_id: 'mutation-2' },
        'client-1',
        pendingMutationIds,
      ),
    ).toBe(false);
  });

  test('applyPatch helpers merge updates into stored snapshots', () => {
    const nextRoundSnapshot = applyPatchToRoundSnapshot(
      {
        1: { title: 'Round 1', score_alex: 5 },
      },
      [
        { id: 1, fields: { score_alex: 8.5 } },
        { id: 2, fields: { title: 'Round 2', score_megan: 7 } },
      ],
    );
    const nextPresentationSnapshot = applyPatchToPresentationSnapshot(
      {
        host: 'Alex',
        style_points: {},
      },
      {
        host: 'Jenny',
        style_points: { Alex: '1.5' },
      },
    );

    expect(nextRoundSnapshot).toEqual({
      1: { title: 'Round 1', score_alex: 8.5 },
      2: { title: 'Round 2', score_megan: 7 },
    });
    expect(nextPresentationSnapshot.host).toBe('Jenny');
    expect(nextPresentationSnapshot.style_points).toEqual({ Alex: 1.5 });
  });

  test('joker and median selections round trip as IDs, including after a rename or reorder', () => {
    const rounds = [{ id: 8, title: 'Renamed' }, { id: 6, title: 'Other' }];
    const selections = { score_alex: [6, 8], score_megan: [8] };
    const jokers = normalizeSelectedRounds(selections);
    const medians = normalizeMedianScoreAssignments(selections);
    expect(jokers).toEqual({ alex: [6, 8], megan: 8 });
    expect(medians).toEqual({ alex: [6, 8], megan: [8] });
    expect(resolveRoundSelections(JSON.stringify(jokers), rounds, 2)).toEqual(selections);
    expect(resolveRoundSelections(medians, rounds)).toEqual(selections);
  });

  test('legacy selections resolve to the first matching column, not every duplicate or a numeric ID', () => {
    const rounds = [
      { id: 1984, title: 'Shared' }, { id: 4, title: 'Shared' }, { id: 8, title: '1984' },
    ];
    expect([...getRoundLabels(rounds).values()]).toEqual(['R1: Shared', 'R2: Shared', '1984']);
    expect(resolveRoundSelections({ alex: ['Shared', '1984'], jenny: 4, debi: 45 }, rounds)).toEqual({
      score_alex: [1984, 8], score_jenny: [4],
    });
  });

  test('editing a creator changes only the targeted same-named round and its score', () => {
    const rounds = [
      { id: 42, round_number: 1, title: 'Shared', creator: 'Megan', score_alex: 8, date: '2026-03-12' },
      { id: 31, round_number: 2, title: 'Shared', creator: 'Jenny', score_alex: 5, date: '2026-03-12' },
    ];
    const patch = buildScoresheetPatch({
      selectedDate: '2026-03-12',
      rounds: [rounds[0], setRoundCreator(rounds[1], 'creator', 'Alex')],
      serverRoundSnapshot: Object.fromEntries(rounds.map(round => [round.id, makeRoundSnapshot(round)])),
      serverPresentationSnapshot: buildPresentationState({ rounds }),
    });
    expect(patch.round_updates).toEqual([{ id: 31, fields: { creator: 'Alex', score_alex: null } }]);
    expect(patch.presentation_updates).toEqual({ creator_list: ['Megan', 'Alex'] });
  });

  test('applyPresentationFieldsForSelectedDate updates the selected presentation row in memory', () => {
    expect(
      applyPresentationFieldsForSelectedDate(
        [
          { name: '03.11.2026', crowned_winner: 'Alex', notes: '' },
          { name: '03.12.2026', crowned_winner: '', notes: '' },
        ],
        '2026-03-12',
        { crowned_winner: 'Megan' },
      ),
    ).toEqual([
      { name: '03.11.2026', crowned_winner: 'Alex', notes: '' },
      { name: '03.12.2026', crowned_winner: 'Megan', notes: '' },
    ]);
  });

  test('applyPresentationFieldsForSelectedDate inserts a new presentation row when the night is missing', () => {
    expect(
      applyPresentationFieldsForSelectedDate(
        [
          { name: '03.11.2026', crowned_winner: 'Alex', notes: '' },
        ],
        '2026-03-12',
        { crowned_winner: 'Megan' },
      ),
    ).toEqual([
      { name: '03.11.2026', crowned_winner: 'Alex', notes: '' },
      { name: '03.12.2026', presentation_id: '', crowned_winner: 'Megan' },
    ]);
  });
});

describe('scoresheet crown helpers', () => {
  test('uses the immediately previous presentation for the inherited crown', () => {
    expect(
      getInheritedCrownedWinner(
        [
          { name: '03.10.2026', crowned_winner: 'Alex' },
          { name: '03.11.2026', crowned_winner: 'Megan' },
          { name: '03.12.2026', crowned_winner: '' },
        ],
        '2026-03-12',
      ),
    ).toBe('Megan');
  });

  test('matches crowned winners to score fields case-insensitively', () => {
    expect(getPlayerFieldForName(['score_alex', 'score_megan'], 'mEgAn')).toBe('score_megan');
    expect(getDisplayNameForPlayer('score_alex')).toBe('Alex');
  });

  test('shows the inherited streak before the current night is crowned', () => {
    expect(
      getCrownStreak(
        [
          { name: '03.10.2026', crowned_winner: 'Megan' },
          { name: '03.11.2026', crowned_winner: 'Megan' },
          { name: '03.12.2026', crowned_winner: '' },
        ],
        '2026-03-12',
        'Megan',
        '',
      ),
    ).toBe(2);
  });

  test('extends the streak once the current night is explicitly crowned', () => {
    expect(
      getCrownStreak(
        [
          { name: '03.10.2026', crowned_winner: 'Megan' },
          { name: '03.11.2026', crowned_winner: 'Megan' },
          { name: '03.12.2026', crowned_winner: 'Megan' },
        ],
        '2026-03-12',
        'Megan',
        'Megan',
      ),
    ).toBe(3);
  });

  test('computes the streak for an explicitly crowned past night so the historic crown tier matches', () => {
    const streak = getCrownStreak(
      [
        { name: '03.10.2026', crowned_winner: 'Alex' },
        { name: '03.11.2026', crowned_winner: 'Alex' },
        { name: '03.12.2026', crowned_winner: 'Alex' },
        { name: '03.13.2026', crowned_winner: '' },
      ],
      '2026-03-12',
      'Alex',
      'Alex',
    );

    expect(streak).toBe(3);
    expect(getCrownTheme(streak).fill).toBe('#f3bc34');
  });

  test('maps streak tiers to bronze, silver, gold, diamond, and purple crown themes', () => {
    expect(getCrownTheme(1).fill).toBe('#b87333');
    expect(getCrownTheme(1).textFill).toBe('#111111');
    expect(getCrownTheme(2).fill).toBe('#d6e9f5');
    expect(getCrownTheme(2).trim).toBe('#ffffff');
    expect(getCrownTheme(3).fill).toBe('#f3bc34');
    expect(getCrownTheme(3).trim).toBe('#fff6c8');
    expect(getCrownTheme(4).fill).toBe('#7edcff');
    expect(getCrownTheme(4).sparkle).toBe('#ffffff');
    expect(getCrownTheme(5).fill).toBe('#8a5bff');
    expect(getCrownTheme(5).textFill).toBe('#24104d');
  });

  test('dispatches the crown-winner snake animation event', () => {
    const dispatchSpy = jest.spyOn(window, 'dispatchEvent');

    triggerCrownWinnerAnimation();

    expect(dispatchSpy).toHaveBeenCalledWith(expect.objectContaining({ type: 'scoresheet:crown-winner' }));
    dispatchSpy.mockRestore();
  });
});

describe('scoresheet player defaults', () => {
  test('only shows the default eight players before saved data expands the roster', () => {
    expect(DEFAULT_VISIBLE_PLAYERS).toEqual([
      'score_alex',
      'score_ichigo',
      'score_megan',
      'score_zach',
      'score_jenny',
      'score_debi',
      'score_dan',
      'score_chris',
    ]);
  });

  test('hydrates player and joker data from object payloads', () => {
    expect(
      resolvePresentationPlayers(
        { score_alex: 'score_alex', score_megan: 'score_megan' },
        DEFAULT_VISIBLE_PLAYERS,
      ),
    ).toEqual(['score_alex', 'score_megan']);

    expect(
      resolveRoundSelections({ alex: 'Round 1', megan: 7 }, [
        { id: 9, title: 'Round 1' }, { id: 7, title: 'Round 2' },
      ]),
    ).toEqual({ score_alex: [9], score_megan: [7] });
  });

  test('normalizes saved arbitrary player names into score fields', () => {
    expect(
      resolvePresentationPlayers(
        { 'Sam Guest': 'Sam Guest', score_alex: 'score_alex' },
        DEFAULT_VISIBLE_PLAYERS,
      ),
    ).toEqual(['score_sam guest', 'score_alex']);
  });

  test('preserves a saved empty-night roster instead of restoring default players', () => {
    expect(
      resolvePresentationPlayers(
        { score_alex: 'score_alex', score_megan: 'score_megan' },
        DEFAULT_VISIBLE_PLAYERS,
      ),
    ).toEqual(['score_alex', 'score_megan']);
  });

  test('only infers players from rounds when they actually have stored scores', () => {
    expect(
      extractPlayersFromRounds([
        { title: 'Round 1', score_alex: null, score_guest: null },
        { title: 'Round 2', score_alex: 5, extra_scores: { score_guest: 8 } },
      ]),
    ).toEqual(['score_alex', 'score_guest']);
  });

  test('resolves the current scoresheet date from saved, requested, or latest available dates', () => {
    expect(
      resolveScoresheetDate('2026-03-12', '2026-03-05', ['2026-03-12', '2026-03-05']),
    ).toBe('2026-03-12');

    expect(
      resolveScoresheetDate('', '2026-03-05', ['2026-03-12', '2026-03-05']),
    ).toBe('2026-03-05');

    expect(
      resolveScoresheetDate('2026-03-20', '', ['2026-03-12', '2026-03-05']),
    ).toBe('2026-03-20');

    expect(
      resolveScoresheetDate('', '2026-03-21', ['2026-03-12', '2026-03-05']),
    ).toBe('2026-03-21');

    expect(
      resolveScoresheetDate('', '', ['2026-03-05', '2026-03-12']),
    ).toBe('2026-03-12');
  });

  test('parses stringified extra_scores and ignores invalid ghost keys', () => {
    expect(
      getRoundExtraScores({
        extra_scores: "{'score_bobo the dodo': 8, '0': '{', '1': '}'}",
      }),
    ).toEqual({
      'score_bobo the dodo': 8,
    });
  });

  test('removing a player clears their stored scores for the night', () => {
    expect(
      removePlayerFromRound(
        {
          title: 'Round 1',
          score_alex: 6,
          score_guest: 9,
          extra_scores: { score_guest: 9 },
        },
        'score_guest',
      ),
    ).toEqual({
      title: 'Round 1',
      score_alex: 6,
      extra_scores: {},
    });

    expect(
      removePlayerFromRound(
        {
          title: 'Round 1',
          score_alex: 6,
          extra_scores: {},
        },
        'score_alex',
      ),
    ).toEqual({
      title: 'Round 1',
      score_alex: null,
      extra_scores: {},
    });
  });

  test('uses the same player storage keys for joker hydration as save payloads', () => {
    expect(getPlayerStorageKey('score_alex')).toBe('alex');
    expect(getPlayerStorageKey('score_sam guest')).toBe('sam guest');
    expect(getDisplayNameForPlayerField('score_sam guest')).toBe('Sam Guest');
  });

  test('copies the first cooperative non-creator score to the rest of the team', () => {
    const updatedRound = applyCooperativeScoreEntry({
      round: {
        title: 'Co-op Round',
        score_alex: null,
        score_megan: null,
        score_zach: null,
        extra_scores: {},
      },
      playerField: 'score_megan',
      newScore: 8,
      players: ['score_alex', 'score_megan', 'score_zach'],
      creatorName: 'Alex',
      isCooperative: true,
    });

    expect(getRoundScoreValue(updatedRound, 'score_alex')).toBeNull();
    expect(getRoundScoreValue(updatedRound, 'score_megan')).toBe(8);
    expect(getRoundScoreValue(updatedRound, 'score_zach')).toBe(8);
  });

  test('does not overwrite later cooperative teammate scores after the first entry', () => {
    const updatedRound = applyCooperativeScoreEntry({
      round: {
        title: 'Co-op Round',
        score_alex: null,
        score_megan: null,
        score_zach: 6,
        extra_scores: {},
      },
      playerField: 'score_megan',
      newScore: 8,
      players: ['score_alex', 'score_megan', 'score_zach'],
      creatorName: 'Alex',
      isCooperative: true,
    });

    expect(getRoundScoreValue(updatedRound, 'score_megan')).toBe(8);
    expect(getRoundScoreValue(updatedRound, 'score_zach')).toBe(6);
  });

  test('cooperative entry excludes both creators from copied team scores', () => {
    const updatedRound = applyCooperativeScoreEntry({
      round: {
        title: 'Co-op Round',
        score_alex: null,
        score_megan: null,
        score_zach: null,
        extra_scores: {},
      },
      playerField: 'score_zach',
      newScore: 8,
      players: ['score_alex', 'score_megan', 'score_zach'],
      creatorNames: ['Alex', 'Megan'],
      isCooperative: true,
    });

    expect(getRoundScoreValue(updatedRound, 'score_alex')).toBeNull();
    expect(getRoundScoreValue(updatedRound, 'score_megan')).toBeNull();
    expect(getRoundScoreValue(updatedRound, 'score_zach')).toBe(8);
  });
});

describe('scoresheet player icon helpers', () => {
  test('reads the embedded icon map from the DOM', () => {
    document.body.innerHTML = '<script id="scoresheet-player-icons" type="application/json">{\"Alex\":\"/media/profile_icons/alex_icon.png\"}</script>';

    expect(readPlayerIconMap(document)).toEqual({
      Alex: '/media/profile_icons/alex_icon.png',
    });
  });

  test('resolves a player icon by field name or display name', () => {
    const iconMap = {
      Alex: '/media/profile_icons/alex_icon.png',
    };

    expect(getPlayerIconUrl(iconMap, 'score_alex')).toBe('/media/profile_icons/alex_icon.png');
    expect(getPlayerIconUrl(iconMap, 'Alex')).toBe('/media/profile_icons/alex_icon.png');
    expect(getPlayerIconUrl(iconMap, 'score_unknown')).toBe('');
  });
});

describe('scoresheet player color helpers', () => {
  test('reads the embedded player color map from the DOM script tag', () => {
    document.body.innerHTML = '<script id="scoresheet-player-colors" type="application/json">{"Alex":"#123abc","score_alex":"#123abc"}</script>';

    expect(readPlayerColorMap()).toEqual({
      Alex: '#123abc',
      score_alex: '#123abc',
    });
  });
});

describe('scoresheet joker roulette helpers', () => {
  test('keeps a stable randomize sentinel value', () => {
    expect(JOKER_RANDOMIZE_VALUE).toBe('__JOKER_RANDOMIZE__');
  });

  test('picks a valid roulette index from the available rounds', () => {
    expect(pickJokerRouletteIndex([1, 2, 3], () => 0)).toBe(0);
    expect(pickJokerRouletteIndex([1, 2, 3], () => 0.61)).toBe(1);
    expect(pickJokerRouletteIndex([1, 2, 3], () => 0.99)).toBe(2);
    expect(pickJokerRouletteIndex([], () => 0.4)).toBeNull();
  });

  test('builds a slowing roulette sequence that lands on the requested round', () => {
    const sequence = buildJokerRouletteSequence(
      [1, 2, 3],
      1,
      { minDelay: 50, maxDelay: 200, fastDurationMs: 150, slowdownCycles: 1 },
    );

    expect(sequence.slice(0, 3).map(step => step.roundId)).toEqual([
      1,
      2,
      3,
    ]);
    expect(sequence.slice(0, 3).every(step => step.delay === 50)).toBe(true);
    expect(sequence[0].delay).toBeLessThan(sequence[sequence.length - 1].delay);
    expect(sequence[sequence.length - 1].roundId).toBe(2);
  });

  test('default roulette timing keeps a short fast phase and then slows down gradually', () => {
    const sequence = buildJokerRouletteSequence([1, 2, 3], 2);

    expect(sequence.slice(0, 14).every(step => step.delay <= 40)).toBe(true);
    const firstSlowdownStep = sequence.find(step => step.delay > 35);
    expect(firstSlowdownStep).toBeDefined();
    expect(firstSlowdownStep.delay).toBeLessThan(90);
    expect(sequence.length).toBeGreaterThan(22);
    expect(sequence.length).toBeLessThan(28);
    expect(sequence[sequence.length - 1].delay).toBeGreaterThanOrEqual(680);
    expect(sequence[sequence.length - 1].delay).toBeLessThanOrEqual(740);
    expect(sequence[sequence.length - 1].roundId).toBe(3);
  });

  test('extends late high-score highlights slightly longer during roulette slowdown', () => {
    const sequence = buildJokerRouletteSequence(
      [1, 2, 3],
      2,
      {
        minDelay: 50,
        maxDelay: 200,
        fastDurationMs: 150,
        slowdownCycles: 1,
        holdLongerForRoundIds: [2],
        latePhaseThresholdMs: 1000,
        latePhaseHoldMultiplier: 1.1,
      },
    );

    const extendedSteps = sequence.filter(step => step.roundId === 2 && step.shouldHoldLonger);
    expect(extendedSteps.length).toBeGreaterThan(0);
    expect(extendedSteps.every(step => step.delay > 50)).toBe(true);
  });
});

describe('scoresheet style point helpers', () => {
  test('normalizes stored style points to display names and numbers', () => {
    expect(
      getNormalizedStylePoints({
        'score_alex': '1',
        'bobo the dodo': '2.5',
        Unknown: '',
      }),
    ).toEqual({
      Alex: 1,
      'Bobo The Dodo': 2.5,
    });
  });

  test('incrementing a style point awards and preserves the running total', () => {
    expect(incrementStylePoint({ Alex: 1 }, 'score_alex')).toEqual({ Alex: 2 });
    expect(incrementStylePoint({}, 'bobo the dodo')).toEqual({ 'Bobo The Dodo': 1 });
  });

  test('setting and clearing style point values keeps award visibility in sync', () => {
    const withAward = setStylePointValue({}, 'score_alex', '1.5');
    expect(withAward).toEqual({ Alex: 1.5 });
    expect(hasStylePointAward(withAward, 'score_alex')).toBe(true);

    const withoutAward = setStylePointValue(withAward, 'Alex', '');
    expect(withoutAward).toEqual({});
    expect(hasStylePointAward(withoutAward, 'score_alex')).toBe(false);
  });

  test('maps style point totals to red, gold, and on-fire sunglasses tiers', () => {
    expect(getStylePointTier(1)).toBe('red');
    expect(getStylePointTier(2)).toBe('gold');
    expect(getStylePointTier(3)).toBe('fire');

    expect(getStylePointTheme({ Alex: 1 }, 'score_alex').frameFill).toBe('#d91e35');
    expect(getStylePointTheme({ Alex: 2 }, 'score_alex').frameFill).toBe('#e9bb35');
    expect(getStylePointTheme({ Alex: 3 }, 'score_alex').flame).toBe(true);
  });
});

describe('scoresheet total helpers', () => {
  test('displayed total matches displayed row values and bonuses', () => {
    const rounds = [
      { id: 1, title: 'Round 1', creator: 'Megan', score_alex: 0.335 },
      { id: 2, title: 'Round 2', creator: 'Alex', score_alex: 1.555 },
      { id: 3, title: 'Round 3', creator: 'Jenny', score_alex: 2.005 },
    ];
    const medianScores = { 1: 0.444, 2: 0.888, 3: 0.111 };

    const displayedRoundSum = rounds.reduce(
      (sum, round) => sum + getRoundScoreForDisplay(round, 'score_alex'),
      0,
    );
    const displayedJokerBonus = getDisplayedJokerBonus(rounds, 'score_alex', [3], medianScores);
    const displayedCreatorBonus = getDisplayedCreatorBonus(rounds, 'score_alex', medianScores);

    expect(getDisplayedFinalTotal(rounds, 'score_alex', [3], medianScores)).toBe(
      parseFloat((displayedRoundSum + displayedJokerBonus + displayedCreatorBonus).toFixed(2)),
    );
  });

  test('tiebreak winner sorts above other players with the same total', () => {
    const rounds = [
      { id: 1, title: 'Round 1', creator: 'Alex', score_alex: 8, score_megan: 8 },
      { id: 2, title: 'Round 2', creator: 'Jenny', score_alex: 2, score_megan: 2 },
    ];
    const players = ['score_alex', 'score_megan'];

    expect(comparePlayersForDisplay({
      playerA: 'score_megan',
      playerB: 'score_alex',
      players,
      rounds,
      selectedRounds: {},
      medianScores: {},
      tiebreakWinner: 'Alex',
      isSortAscending: false,
    })).toBeGreaterThan(0);

    expect(comparePlayersForDisplay({
      playerA: 'score_alex',
      playerB: 'score_megan',
      players,
      rounds,
      selectedRounds: {},
      medianScores: {},
      tiebreakWinner: 'Alex',
      isSortAscending: true,
    })).toBeLessThan(0);
  });

  test('tiebreak winner does not jump above a player with a higher total', () => {
    const rounds = [
      { id: 1, title: 'Round 1', creator: 'Alex', score_alex: 8, score_megan: 10 },
      { id: 2, title: 'Round 2', creator: 'Jenny', score_alex: 2, score_megan: 2 },
    ];
    const players = ['score_alex', 'score_megan'];

    expect(comparePlayersForDisplay({
      playerA: 'score_alex',
      playerB: 'score_megan',
      players,
      rounds,
      selectedRounds: {},
      medianScores: {},
      tiebreakWinner: 'Alex',
      isSortAscending: false,
    })).toBeGreaterThan(0);
  });

  test('blank nights stay blank in creator bonus and total cells', () => {
    const rounds = [
      { id: 1, title: 'Round 1', creator: 'Megan', score_alex: null },
      { id: 2, title: 'Round 2', creator: 'Jenny', score_alex: null },
    ];

    expect(getDisplayedCreatorBonus(rounds, 'score_alex', {})).toBeNull();
    expect(getDisplayedFinalTotal(rounds, 'score_alex', [], {})).toBeNull();
    expect(getSortableFinalTotal(rounds, 'score_alex', [], {})).toBe(0);
  });

  test('actual entered zeroes still display as zero', () => {
    const rounds = [
      { id: 1, title: 'Round 1', creator: 'Alex', score_alex: 0 },
    ];

    expect(getDisplayedCreatorBonus(rounds, 'score_alex', { 1: 0 })).toBe(0);
    expect(getDisplayedJokerBonus(rounds, 'score_alex', [1], { 1: 0 })).toBe(0);
    expect(getDisplayedFinalTotal(rounds, 'score_alex', [1], { 1: 0 })).toBe(0);
  });

  test('creator and joker on the same round double-count the creator bonus', () => {
    const rounds = [
      { id: 1, title: 'Round 1', creator: 'Alex', score_alex: null },
      { id: 2, title: 'Round 2', creator: 'Megan', score_alex: 7 },
    ];
    const medianScores = { 1: 8.5, 2: 6 };

    expect(getDisplayedCreatorBonus(rounds, 'score_alex', medianScores)).toBe(8.5);
    expect(getDisplayedJokerBonus(rounds, 'score_alex', [1], medianScores)).toBe(8.5);
    expect(getDisplayedFinalTotal(rounds, 'score_alex', [1], medianScores)).toBe(24);
    expect(getSortableFinalTotal(rounds, 'score_alex', [1], medianScores)).toBe(24);
  });

  test('secondary creators receive creator bonus and joker bonus on their round', () => {
    const rounds = [
      { id: 1, title: 'Round 1', creator: 'Megan', secondary_creator: 'Alex', score_alex: null },
      { id: 2, title: 'Round 2', creator: 'Jenny', score_alex: 7 },
    ];
    const medianScores = { 1: 8.5, 2: 6 };

    expect(getDisplayedCreatorBonus(rounds, 'score_alex', medianScores)).toBe(8.5);
    expect(getDisplayedJokerBonus(rounds, 'score_alex', [1], medianScores)).toBe(8.5);
    expect(getDisplayedFinalTotal(rounds, 'score_alex', [1], medianScores)).toBe(24);
  });

  test('two joker rounds split the bonus evenly', () => {
    const rounds = [
      { id: 1, title: 'Round 1', creator: 'Megan', score_alex: 8 },
      { id: 2, title: 'Round 2', creator: 'Jenny', score_alex: 6 },
    ];

    expect(getDisplayedJokerBonus(rounds, 'score_alex', [1, 2], {})).toBe(7);
    expect(getDisplayedFinalTotal(rounds, 'score_alex', [1, 2], {})).toBe(21);
    expect(getSortableFinalTotal(rounds, 'score_alex', [1, 2], {})).toBe(21);
  });

  test('median assignments replace the visible score, total, and joker bonus', () => {
    const rounds = [
      { id: 1, title: 'Round 1', creator: 'Megan', score_alex: 2 },
      { id: 2, title: 'Round 2', creator: 'Jenny', score_alex: 6 },
    ];
    const medianScores = { 1: 8, 2: 5 };
    const medianAssignments = { score_alex: [1] };

    expect(getRoundScoreForDisplay(
      rounds[0],
      'score_alex',
      medianScores,
      medianAssignments,
    )).toBe(8);
    expect(getDisplayedJokerBonus(
      rounds,
      'score_alex',
      [1],
      medianScores,
      medianAssignments,
    )).toBe(8);
    expect(getDisplayedFinalTotal(
      rounds,
      'score_alex',
      [1],
      medianScores,
      medianAssignments,
    )).toBe(22);
  });

  test('score cell joker menu requires Alt to expose the second joker action', () => {
    expect(getScoreCellJokerAction([1], 2, false)).toEqual({
      label: 'Set as Joker',
      mode: 'primary',
    });

    expect(getScoreCellJokerAction([1], 2, true)).toEqual({
      label: 'Add as 2nd Joker',
      mode: 'secondary',
    });

    expect(getScoreCellJokerAction([1, 2], 3, true)).toEqual({
      label: 'Replace 2nd Joker',
      mode: 'secondary',
    });

    expect(getScoreCellJokerAction([1, 2], 2, false)).toEqual({
      label: 'Clear Joker',
      mode: 'clear',
    });
  });

  test('duplicate titles have independent scores, medians, and joker bonuses', () => {
    const rounds = [
      { id: 41, title: 'Shared', creator: 'Megan', score_alex: 1, score_zach: 7 },
      { id: 93, title: 'Shared', creator: 'Jenny', score_alex: 5, score_zach: 9 },
    ];
    const assignments = { score_alex: [93] };
    const medians = Object.fromEntries(rounds.map(round => [round.id, getRoundMedian(round, assignments)]));
    expect(medians).toEqual({ 41: 4, 93: 9 });
    expect(getDisplayedFinalTotal(rounds, 'score_alex', [], medians)).toBe(6);
    expect(getDisplayedFinalTotal(rounds, 'score_alex', [41], medians)).toBe(7);
    expect(getDisplayedFinalTotal(rounds, 'score_alex', [93], medians)).toBe(11);
    expect(getDisplayedFinalTotal(rounds, 'score_alex', [41, 93], medians)).toBe(9);
    expect(getDisplayedFinalTotal(rounds, 'score_alex', [93], medians, assignments)).toBe(19);
    expect(getDisplayedCreatorBonus(rounds, 'score_megan', medians)).toBe(4);
    expect(getDisplayedCreatorBonus(rounds, 'score_jenny', medians)).toBe(9);
    expect(getHighestScoringRoundIds(rounds, 'score_alex', medians, assignments)).toEqual([93]);
  });

  test('creator change clears the transformed creator score for tracked players', () => {
    expect(setRoundCreator({ score_dan: 7, score_alex: 5 }, 'creator', 'Dad'))
      .toMatchObject({ score_dan: null, score_alex: 5 });
  });

  test('creator change clears both creator scores when a round has two creators', () => {
    const round = { creator: 'Alex', score_alex: 5, score_megan: 7, score_zach: 9 };
    expect(setRoundCreator(round, 'secondary_creator', 'Megan'))
      .toMatchObject({ score_alex: null, score_megan: null, score_zach: 9 });
  });
});
