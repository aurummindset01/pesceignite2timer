import test from 'node:test';
import assert from 'node:assert/strict';
import {
  DOOM_ORBIT_REVOLUTIONS,
  DOOM_WELCOME_DURATION_MS,
  DOOM_WELCOME_MESSAGE,
  EIGHT_HOURS_MS,
  FINAL_EXPLOSION_DURATION_MS,
  FINAL_TENSION_WINDOW_MS,
  INTRO_MASK_CRACK_DURATION_MS,
  advanceLogoIndex,
  calculateRemainingMsFromRatio,
  clampRemainingMs,
  computeClockHands,
  computeDoomOrbitAngle,
  computeDoomWelcomeState,
  computeFinalExplosionStage,
  computeIntroCrackProgress,
  detectFinalTenSecondCue,
  detectHourlyCrossing,
  detectPeriodicEffect,
  formatCountdown,
  formatHourlyDoomMessage,
  getActiveAgendaSession,
  getBlastBannerText,
  getReactorAlertPhase,
  isWholeHourCheckpoint,
  shouldShowIntroMask,
  shouldTriggerIgnitionBlast,
  type AgendaItem,
} from './timerLogic';

test('computeFinalExplosionStage explodes then fades smoothly into a blank blackout screen', () => {
  assert.equal(FINAL_EXPLOSION_DURATION_MS, 2_300);

  const start = computeFinalExplosionStage(0);
  assert.equal(start.stage, 'exploding');
  assert.equal(start.blackoutOpacity, 0);

  const mid = computeFinalExplosionStage(1_500);
  assert.equal(mid.stage, 'exploding');
  assert.ok(mid.blackoutOpacity > 0.3 && mid.blackoutOpacity < 0.9);

  const done = computeFinalExplosionStage(FINAL_EXPLOSION_DURATION_MS);
  assert.equal(done.stage, 'blank');
  assert.equal(done.blackoutOpacity, 1);
});

test('detectFinalTenSecondCue fires exclusively for final 10 seconds (10 down to 0) without double-firing', () => {
  assert.equal(FINAL_TENSION_WINDOW_MS, 10_000);

  // Silent outside final 10 seconds
  assert.equal(detectFinalTenSecondCue(EIGHT_HOURS_MS, EIGHT_HOURS_MS - 33), null);
  assert.equal(detectFinalTenSecondCue(15_050, 14_980), null);
  assert.equal(detectFinalTenSecondCue(11_020, 10_980), null);

  // Entering 10s boundary -> fires 10
  assert.equal(detectFinalTenSecondCue(10_030, 9_980), 10);
  // Continuing inside the same second -> null
  assert.equal(detectFinalTenSecondCue(9_980, 9_940), null);

  // Crossing 9s, 5s, 1s boundaries
  assert.equal(detectFinalTenSecondCue(9_020, 8_990), 9);
  assert.equal(detectFinalTenSecondCue(5_015, 4_985), 5);
  assert.equal(detectFinalTenSecondCue(1_020, 990), 1);

  // Reaching 00:00:00.000 -> fires 0 completion cue
  assert.equal(detectFinalTenSecondCue(30, 0), 0);
  assert.equal(detectFinalTenSecondCue(0, 0), null);
});

test('computeDoomWelcomeState enlarges Dr. Doom to announce Welcome to Doomsday and returns cleanly', () => {
  assert.equal(DOOM_WELCOME_MESSAGE, 'Welcome to Doomsday!');
  assert.equal(DOOM_WELCOME_DURATION_MS, 6_400);

  const rising = computeDoomWelcomeState(300);
  assert.equal(rising.phase, 'rising');
  assert.ok(rising.scale > 1 && rising.scale < 3.15);

  const speaking = computeDoomWelcomeState(2_500);
  assert.equal(speaking.phase, 'speaking');
  assert.ok(speaking.scale >= 3.0);
  assert.equal(speaking.bubbleOpacity, 1);

  const returning = computeDoomWelcomeState(5_900);
  assert.equal(returning.phase, 'returning');
  assert.ok(returning.scale > 1 && returning.scale < 3.15);
  assert.equal(returning.bubbleOpacity, 0);

  const done = computeDoomWelcomeState(DOOM_WELCOME_DURATION_MS);
  assert.equal(done.phase, 'complete');
  assert.equal(done.scale, 1);
  assert.equal(done.bubbleOpacity, 0);
});

test('computeIntroCrackProgress tracks 10-second cracking and shattering phases accurately', () => {
  assert.equal(INTRO_MASK_CRACK_DURATION_MS, 10_000);
  const start = computeIntroCrackProgress(0, 14);
  assert.equal(start.countdownSeconds, 10);
  assert.equal(start.stage, 'cracking');
  assert.equal(start.activeCrackCount, 1);

  const mid = computeIntroCrackProgress(5000, 14);
  assert.equal(mid.countdownSeconds, 5);
  assert.equal(mid.stage, 'cracking');
  assert.ok(mid.activeCrackCount >= 7);

  const shatter = computeIntroCrackProgress(9100, 14);
  assert.equal(shatter.countdownSeconds, 1);
  assert.equal(shatter.stage, 'shattering');
  assert.equal(shatter.activeCrackCount, 14);

  const done = computeIntroCrackProgress(10_000, 14);
  assert.equal(done.countdownSeconds, 0);
  assert.equal(done.stage, 'complete');

  assert.equal(shouldShowIntroMask(EIGHT_HOURS_MS, false, false), true);
  assert.equal(shouldShowIntroMask(EIGHT_HOURS_MS, false, true), false);
  assert.equal(shouldShowIntroMask(EIGHT_HOURS_MS, true, false), false);
  assert.equal(shouldShowIntroMask(4 * 3_600_000, false, false), false);
});

test('computeDoomOrbitAngle sweeps exactly 3 full 360-degree revolutions smoothly', () => {
  assert.equal(DOOM_ORBIT_REVOLUTIONS, 3);
  assert.equal(computeDoomOrbitAngle(0), 0);
  assert.ok(Math.abs(computeDoomOrbitAngle(0.5) - Math.PI * 3) < 1e-9);
  assert.ok(Math.abs(computeDoomOrbitAngle(1) - Math.PI * 6) < 1e-9);
  assert.equal(computeDoomOrbitAngle(-0.2), 0);
  assert.ok(Math.abs(computeDoomOrbitAngle(1.5) - Math.PI * 6) < 1e-9);
});

test('formatCountdown renders 8:00:00.000 cleanly at full duration', () => {
  const parts = formatCountdown(EIGHT_HOURS_MS);
  assert.equal(parts.hours, '08');
  assert.equal(parts.minutes, '00');
  assert.equal(parts.seconds, '00');
  assert.equal(parts.milliseconds, '000');
  assert.equal(parts.progressRatio, 0);
  assert.equal(parts.reactorPhase, 'normal');
  assert.equal(parts.isComplete, false);
  assert.equal(parts.isFinalMinute, false);
});

test('formatCountdown clamps negative and overflow values safely', () => {
  assert.equal(clampRemainingMs(-500), 0);
  assert.equal(clampRemainingMs(EIGHT_HOURS_MS + 99999), EIGHT_HOURS_MS);

  const zero = formatCountdown(-120);
  assert.equal(zero.hours, '00');
  assert.equal(zero.minutes, '00');
  assert.equal(zero.seconds, '00');
  assert.equal(zero.milliseconds, '000');
  assert.equal(zero.isComplete, true);
  assert.equal(zero.progressRatio, 1);
  assert.equal(zero.reactorPhase, 'critical');
});

test('calculateRemainingMsFromRatio maps cursor drag progress ratios accurately', () => {
  assert.equal(calculateRemainingMsFromRatio(0), EIGHT_HOURS_MS);
  assert.equal(calculateRemainingMsFromRatio(0.5), 4 * 3_600_000);
  assert.equal(calculateRemainingMsFromRatio(0.875), 1 * 3_600_000);
  assert.equal(calculateRemainingMsFromRatio(0.96875), 15 * 60_000);
  assert.equal(calculateRemainingMsFromRatio(1), 0);
  assert.equal(calculateRemainingMsFromRatio(-0.4), EIGHT_HOURS_MS);
  assert.equal(calculateRemainingMsFromRatio(1.7), 0);
  assert.equal(calculateRemainingMsFromRatio(Number.NaN), EIGHT_HOURS_MS);
});

test('shouldTriggerIgnitionBlast fires only on initial start from full 8-hour countdown', () => {
  assert.equal(shouldTriggerIgnitionBlast(false, true, EIGHT_HOURS_MS, false), true);
  assert.equal(shouldTriggerIgnitionBlast(false, true, EIGHT_HOURS_MS, true), false);
  assert.equal(shouldTriggerIgnitionBlast(true, false, EIGHT_HOURS_MS, false), false);
  assert.equal(shouldTriggerIgnitionBlast(false, true, 4 * 3_600_000, false), false);
});

test('isWholeHourCheckpoint and getBlastBannerText identify hourly blasts vs 30-min intervals', () => {
  const halfHour = detectHourlyCrossing(7.5 * 3_600_000 + 20, 7.5 * 3_600_000 - 20)!;
  const hour1 = detectHourlyCrossing(7 * 3_600_000 + 20, 7 * 3_600_000 - 20)!;
  const hour7 = detectHourlyCrossing(1 * 3_600_000 + 20, 1 * 3_600_000 - 20)!;
  const complete = detectHourlyCrossing(20, 0)!;

  assert.equal(isWholeHourCheckpoint(halfHour), false);
  assert.equal(isWholeHourCheckpoint(hour1), true);
  assert.equal(isWholeHourCheckpoint(hour7), true);
  assert.equal(isWholeHourCheckpoint(complete), true);

  assert.deepEqual(getBlastBannerText('start'), {
    headline: 'IGNITED',
    subtext: '8-Hour Challenge Started',
  });
  assert.deepEqual(getBlastBannerText('hourly', hour1), {
    headline: '1 HOUR DONE',
    subtext: '7 Hours Remaining',
  });
  assert.deepEqual(getBlastBannerText('hourly', hour7), {
    headline: '7 HOURS DONE',
    subtext: '1 Hour Remaining',
  });
  assert.deepEqual(getBlastBannerText('hourly', complete), {
    headline: 'TIME COMPLETE',
    subtext: '8 Hours Completed',
  });
});

test('formatCountdown formats sub-second precision and final-minute flags accurately', () => {
  const parts = formatCountdown(9_456);
  assert.equal(parts.hours, '00');
  assert.equal(parts.minutes, '00');
  assert.equal(parts.seconds, '09');
  assert.equal(parts.milliseconds, '456');
  assert.equal(parts.isFinalMinute, true);
  assert.equal(parts.isFinalTenSeconds, true);
  assert.equal(parts.reactorPhase, 'critical');
});

test('getReactorAlertPhase shifts to amber at 1 hour left and critical red at 15 minutes left', () => {
  assert.equal(getReactorAlertPhase(60 * 60_000 + 1), 'normal');
  assert.equal(getReactorAlertPhase(60 * 60_000), 'amber');
  assert.equal(getReactorAlertPhase(15 * 60_000 + 1), 'amber');
  assert.equal(getReactorAlertPhase(15 * 60_000), 'critical');
  assert.equal(getReactorAlertPhase(0), 'critical');
});

test('detectHourlyCrossing and formatHourlyDoomMessage fire accurately on every 30-minute mark without double-firing', () => {
  // Initial start tick from 8:00:00 must NOT trigger
  assert.equal(detectHourlyCrossing(EIGHT_HOURS_MS, EIGHT_HOURS_MS - 33), null);

  // Crossing 7:30:00 remaining -> 30 mins done, 7 hrs 30 min left
  const halfHour1 = detectHourlyCrossing(7.5 * 3_600_000 + 40, 7.5 * 3_600_000 - 10);
  assert.deepEqual(halfHour1, {
    minutesDone: 30,
    minutesLeft: 450,
    hoursDone: 0.5,
    hoursLeft: 7.5,
    message: '30 mins done, 7 hrs 30 min left!',
  });

  // Exact boundary hit (7:30:00 + 20ms -> 7:30:00) followed by next tick does not double-fire
  assert.equal(detectHourlyCrossing(7.5 * 3_600_000 + 20, 7.5 * 3_600_000)?.minutesDone, 30);
  assert.equal(detectHourlyCrossing(7.5 * 3_600_000, 7.5 * 3_600_000 - 33), null);

  // Crossing 7:00:00 remaining -> 1 hour done, 7 hours left
  const hour1 = detectHourlyCrossing(7 * 3_600_000 + 40, 7 * 3_600_000 - 10);
  assert.equal(hour1?.message, '1 hour done, 7 hours left!');

  // Crossing 1:00:00 remaining -> 7 hours done, 1 hour left
  const hour7 = detectHourlyCrossing(1 * 3_600_000 + 15, 1 * 3_600_000 - 15);
  assert.equal(hour7?.message, '7 hours done, 1 hour left!');

  // Crossing 0:30:00 remaining -> 7 hrs 30 min done, 30 mins left
  const finalHalf = detectHourlyCrossing(0.5 * 3_600_000 + 15, 0.5 * 3_600_000 - 15);
  assert.equal(finalHalf?.message, '7 hrs 30 min done, 30 mins left!');

  // Completion crossing -> 8 hours done — Time is up!
  const done = detectHourlyCrossing(25, 0);
  assert.equal(done?.message, '8 hours done — Time is up!');
  assert.equal(formatHourlyDoomMessage(90, 390), '1 hr 30 min done, 6 hrs 30 min left!');
});

test('computeClockHands calculates exact continuous analog angles', () => {
  // 03:15:30.000 -> second=180deg, minute=93deg, hour=97.75deg
  const sampleDate = new Date(2026, 11, 14, 15, 15, 30, 0);
  const hands = computeClockHands(sampleDate);
  assert.equal(hands.secondDeg, 180);
  assert.equal(hands.minuteDeg, 93);
  assert.equal(hands.hourDeg, 97.75);
  assert.equal(hands.digitalTime, '03:15:30');
  assert.equal(hands.meridiem, 'PM');
  assert.equal(hands.formattedDate, '14 Dec 2026');
});

test('detectPeriodicEffect identifies hourly, quarter-hour, minute, final-minute, and completion crossings', () => {
  const hourly = detectPeriodicEffect(7 * 3_600_000 + 250, 7 * 3_600_000 - 50);
  assert.equal(hourly?.type, 'hourly_resonance');

  const quarter = detectPeriodicEffect(45 * 60_000 + 100, 45 * 60_000 - 10);
  assert.equal(quarter?.type, 'quarter_milestone');

  const minute = detectPeriodicEffect(12 * 60_000 + 100, 12 * 60_000 - 10);
  assert.equal(minute?.type, 'minute_pulse');

  const finalMin = detectPeriodicEffect(60_100, 59_900);
  assert.equal(finalMin?.type, 'final_countdown');

  const complete = detectPeriodicEffect(40, 0);
  assert.equal(complete?.type, 'completion');

  const none = detectPeriodicEffect(50_000, 49_500);
  assert.equal(none, null);
});

test('advanceLogoIndex wraps forward and backward cleanly', () => {
  assert.equal(advanceLogoIndex(5, 6, 1), 0);
  assert.equal(advanceLogoIndex(0, 6, -1), 5);
  assert.equal(advanceLogoIndex(2, 6, 1), 3);
});

test('getActiveAgendaSession resolves current and next session accurately', () => {
  const schedule: AgendaItem[] = [
    { id: '1', timeLabel: '9:00 – 10:00 AM', startMinutes: 540, endMinutes: 600, session: 'Inauguration' },
    { id: '2', timeLabel: '10:00 – 11:30 AM', startMinutes: 600, endMinutes: 690, session: 'Mentoring Round 1' },
  ];
  const during = getActiveAgendaSession(schedule, 565);
  assert.equal(during.current?.session, 'Inauguration');
  assert.equal(during.next?.session, 'Mentoring Round 1');

  const before = getActiveAgendaSession(schedule, 500);
  assert.equal(before.current, null);
  assert.equal(before.next?.session, 'Inauguration');
});
