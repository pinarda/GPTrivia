export const JOKER_RANDOMIZE_VALUE = '__JOKER_RANDOMIZE__';

export function pickJokerRouletteIndex(roundIds, randomFn = Math.random) {
  if (!Array.isArray(roundIds) || roundIds.length === 0) {
    return null;
  }

  const boundedRandom = Math.min(Math.max(randomFn(), 0), 0.999999999);
  return Math.floor(boundedRandom * roundIds.length);
}

export function buildJokerRouletteSequence(
  roundIds,
  finalIndex,
  {
    minDelay = 35,
    maxDelay = 720,
    easingPower = 1.75,
    fastDurationMs = 500,
    slowdownCycles = 3,
    holdLongerForRoundIds = [],
    latePhaseThresholdMs = 3000,
    latePhaseHoldMultiplier = 1.1,
  } = {},
) {
  if (!Array.isArray(roundIds) || roundIds.length === 0 || finalIndex == null) {
    return [];
  }

  const normalizedFinalIndex = Math.max(0, Math.min(finalIndex, roundIds.length - 1));
  const fastSteps = Math.max(roundIds.length, Math.round(fastDurationMs / minDelay));
  const baseSlowdownSteps = Math.max(
    roundIds.length,
    Math.ceil(roundIds.length * slowdownCycles),
  );
  const baseSteps = fastSteps + baseSlowdownSteps;
  const remainderNeeded = (
    normalizedFinalIndex - ((baseSteps - 1) % roundIds.length) + roundIds.length
  ) % roundIds.length;
  const totalSteps = baseSteps + remainderNeeded;
  const slowdownStepCount = Math.max(1, totalSteps - fastSteps);

  const baseSequence = Array.from({ length: totalSteps }, (_, stepIndex) => {
    const isFastPhase = stepIndex < fastSteps;
    const slowdownIndex = Math.max(0, stepIndex - fastSteps);
    const progress = slowdownStepCount <= 1 ? 1 : slowdownIndex / (slowdownStepCount - 1);
    const easedProgress = Math.pow(progress, easingPower);

    return {
      roundId: roundIds[stepIndex % roundIds.length],
      delay: isFastPhase
        ? minDelay
        : Math.round(minDelay + easedProgress * (maxDelay - minDelay)),
    };
  });

  const highlightedHoldIds = new Set(
    (Array.isArray(holdLongerForRoundIds) ? holdLongerForRoundIds : []).filter(Boolean),
  );
  const totalBaseDuration = baseSequence.reduce((sum, step) => sum + step.delay, 0);
  let elapsedBaseDuration = 0;

  return baseSequence.map(step => {
    const isLatePhase = (totalBaseDuration - elapsedBaseDuration) <= latePhaseThresholdMs;
    const shouldHoldLonger = (
      highlightedHoldIds.has(step.roundId)
      && isLatePhase
      && latePhaseHoldMultiplier > 1
    );
    elapsedBaseDuration += step.delay;

    return {
      ...step,
      delay: shouldHoldLonger ? Math.round(step.delay * latePhaseHoldMultiplier) : step.delay,
      shouldHoldLonger,
    };
  });
}
