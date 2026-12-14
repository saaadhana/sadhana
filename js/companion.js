/**
 * Adaptive Devotional Companion (Rule-Based, Zero Paid AI APIs)
 *
 * Principles:
 * - Appreciates sincere effort.
 * - Encourages steady practice.
 * - Suggests achievable next steps.
 * - Never shames devotees for missed practices.
 * - Never claims to be Srila Prabhupada or fabricates scriptural references.
 */

export function generateCompanionFeedback(todayEntry, recentEntries, profile) {
  const japaTarget = profile?.japaTarget ?? 16;
  const readingTarget = profile?.readingTargetMin ?? 30;
  const hearingTarget = profile?.hearingTargetMin ?? 30;

  const rounds = todayEntry?.japaRounds ?? 0;
  const reading = todayEntry?.readingMin ?? 0;
  const hearing = todayEntry?.hearingMin ?? 0;
  const service = todayEntry?.serviceMin ?? 0;

  const insights = [];

  // 1. Appreciate sincere effort
  if (rounds >= japaTarget) {
    insights.push(
      `Wonderful consistency—you have completed your ${japaTarget} rounds today. May your chanting continue to deepen in attentiveness.`
    );
  } else if (rounds > 0) {
    const remaining = japaTarget - rounds;
    insights.push(
      `Every round chanted with sincerity is a lasting treasure (${rounds}/${japaTarget} completed). Taking 15 quiet minutes for ${Math.min(2, remaining)} more round${remaining > 1 ? 's' : ''} is a gentle next step.`
    );
  } else {
    insights.push(
      'Beginning with even one or two unhurried rounds sets a peaceful spiritual tone for the entire day.'
    );
  }

  // 2. Encourage balanced hearing & reading
  if (reading === 0 && hearing === 0) {
    insights.push(
      'Suggestion: Even 10–15 minutes of reading Bhagavad-gītā As It Is or hearing a Śrīmad-Bhāgavatam class will nourish your chanting.'
    );
  } else if (reading >= readingTarget && hearing >= hearingTarget) {
    insights.push(
      'Your balance of hearing and reading today is inspiring—śravaṇam and kīrtanam strengthen each other.'
    );
  } else if (reading < readingTarget) {
    insights.push(
      `You have read ${reading} min today. Reading one more short purport can help reach your ${readingTarget}-minute goal.`
    );
  }

  // 3. Appreciate service or worship
  if (service > 0 || todayEntry?.aratiAttended || todayEntry?.deityCompleted) {
    insights.push(
      'Offering practical service and worship helps keep Krishna at the center of daily life.'
    );
  }

  // 4. Gentle 7-day trend
  const last7 = (recentEntries || []).slice(-7);
  const activeDays = last7.filter((e) => (e.japaRounds || 0) > 0 || (e.readingMin || 0) > 0).length;
  if (activeDays >= 5) {
    insights.push(`Steady week: you practiced on ${activeDays} of the last 7 days.`);
  }

  return {
    headline: rounds >= japaTarget ? 'Steady & Joyful Practice' : 'Every Sincere Step Counts',
    message: insights.slice(0, 2).join(' '),
    nextStep:
      rounds < japaTarget
        ? `Chant ${Math.min(4, japaTarget - rounds)} attentive round(s)`
        : reading < readingTarget
          ? `Read ${readingTarget - reading} min from Srila Prabhupada's books`
          : 'Offer gratitude and rest in Krishna consciousness',
    referenceNote: 'Inspired by Bhagavad-gītā 2.40 — no sincere spiritual effort is ever lost.',
  };
}
