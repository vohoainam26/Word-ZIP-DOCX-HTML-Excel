/**
 * TMĐT Exam Studio — Domain Engine
 * Pure scoring, practice selection, insights, and text utilities.
 */

export function normalizeText(str) {
  return String(str || '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/đ/g, 'd')
    .replace(/Đ/g, 'D')
    .toLowerCase()
    .trim();
}

export function formatDuration(totalSeconds) {
  const sec = Math.max(0, Math.floor(Number(totalSeconds) || 0));
  const m = Math.floor(sec / 60);
  const s = sec % 60;
  if (m >= 60) {
    const h = Math.floor(m / 60);
    const remM = m % 60;
    return `${h}g ${String(remM).padStart(2, '0')}p`;
  }
  return `${m}p ${String(s).padStart(2, '0')}s`;
}

export function formatRelativeDate(isoStr) {
  if (!isoStr) return 'Chưa có';
  const d = new Date(isoStr);
  if (Number.isNaN(d.getTime())) return 'Chưa có';
  return d.toLocaleString('vi-VN', {
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
}

/**
 * Scores a single question safely. Unverified questions are NEVER marked wrong or counted in scored total.
 */
export function evaluateQuestion(question, selectedLetter) {
  if (!selectedLetter) {
    return {
      answered: false,
      isVerified: !question.unverified,
      isCorrect: null,
      selectedLetter: null,
      correctAnswer: question.unverified ? null : question.answer,
    };
  }

  if (question.unverified || !question.answer) {
    return {
      answered: true,
      isVerified: false,
      isCorrect: null,
      selectedLetter,
      correctAnswer: null,
    };
  }

  return {
    answered: true,
    isVerified: true,
    isCorrect: selectedLetter === question.answer,
    selectedLetter,
    correctAnswer: question.answer,
  };
}

/**
 * Computes full summary for an exam or practice session.
 * Strict rule: score accuracy denominator uses ONLY verified questions (`verifiedTotal`), never unverified ones.
 */
export function computeSessionSummary(questions, answersMap, durationSec = 0) {
  let correctCount = 0;
  let wrongCount = 0;
  let unansweredCount = 0;
  let unverifiedCount = 0;
  let unverifiedAnsweredCount = 0;
  let verifiedTotal = 0;
  let answeredVerifiedCount = 0;

  const chapterMap = new Map();
  for (let c = 1; c <= 10; c++) {
    chapterMap.set(c, {
      chapter: c,
      total: 0,
      verifiedTotal: 0,
      correct: 0,
      wrong: 0,
      unanswered: 0,
      unverified: 0,
    });
  }

  const details = questions.map((q, index) => {
    const picked = answersMap[q.id] || null;
    const evalRes = evaluateQuestion(q, picked);
    const chStat = chapterMap.get(q.chapter);
    if (chStat) chStat.total += 1;

    if (!evalRes.isVerified) {
      unverifiedCount += 1;
      if (evalRes.answered) unverifiedAnsweredCount += 1;
      if (chStat) chStat.unverified += 1;
    } else {
      verifiedTotal += 1;
      if (chStat) chStat.verifiedTotal += 1;

      if (!evalRes.answered) {
        unansweredCount += 1;
        if (chStat) chStat.unanswered += 1;
      } else {
        answeredVerifiedCount += 1;
        if (evalRes.isCorrect) {
          correctCount += 1;
          if (chStat) chStat.correct += 1;
        } else {
          wrongCount += 1;
          if (chStat) chStat.wrong += 1;
        }
      }
    }

    return {
      index,
      question: q,
      ...evalRes,
    };
  });

  const accuracyPercent =
    verifiedTotal > 0 ? Math.round((correctCount / verifiedTotal) * 1000) / 10 : null;

  const answeredAccuracyPercent =
    answeredVerifiedCount > 0
      ? Math.round((correctCount / answeredVerifiedCount) * 1000) / 10
      : null;

  const chapterBreakdown = Array.from(chapterMap.values())
    .filter((ch) => ch.total > 0)
    .map((ch) => ({
      ...ch,
      accuracy: ch.verifiedTotal > 0 ? Math.round((ch.correct / ch.verifiedTotal) * 100) : null,
    }));

  const weakChapters = chapterBreakdown
    .filter((ch) => ch.verifiedTotal >= 2 && ch.accuracy !== null && ch.accuracy < 70)
    .sort((a, b) => a.accuracy - b.accuracy);

  return {
    totalQuestions: questions.length,
    verifiedTotal,
    unverifiedCount,
    unverifiedAnsweredCount,
    answeredCount: answeredVerifiedCount + unverifiedAnsweredCount,
    answeredVerifiedCount,
    correctCount,
    wrongCount,
    unansweredCount,
    accuracyPercent,
    answeredAccuracyPercent,
    durationSec,
    chapterBreakdown,
    weakChapters,
    details,
  };
}

/**
 * Generates deterministic or balanced random 50-question sets and targeted practice queues.
 */
export function buildPracticeQuestions(mode, bank, userState, param = null) {
  const all = bank.questions;
  const stats = userState.questionStats || {};
  const bookmarks = new Set(userState.bookmarks || []);

  if (mode === 'random') {
    const pool = [...all];
    for (let i = pool.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [pool[i], pool[j]] = [pool[j], pool[i]];
    }
    return pool.slice(0, 50);
  }

  if (mode === 'chapter') {
    const ch = Number(param);
    return all.filter((q) => q.chapter === ch);
  }

  if (mode === 'wrong') {
    return all
      .filter((q) => (stats[q.id]?.wrongCount || 0) > 0 && stats[q.id]?.lastResult === 'wrong')
      .sort((a, b) => (stats[b.id]?.wrongCount || 0) - (stats[a.id]?.wrongCount || 0));
  }

  if (mode === 'high-error') {
    return all
      .filter((q) => (stats[q.id]?.wrongCount || 0) > 0)
      .sort((a, b) => {
        const sa = stats[a.id] || { wrongCount: 0, attempts: 1 };
        const sb = stats[b.id] || { wrongCount: 0, attempts: 1 };
        const rateA = sa.wrongCount / Math.max(1, sa.attempts);
        const rateB = sb.wrongCount / Math.max(1, sb.attempts);
        return rateB - rateA || sb.wrongCount - sa.wrongCount;
      });
  }

  if (mode === 'bookmarked') {
    return all.filter((q) => bookmarks.has(q.id));
  }

  if (mode === 'unseen') {
    return all.filter((q) => !stats[q.id] || (stats[q.id].attempts || 0) === 0);
  }

  return [];
}

/**
 * Computes overall user progress & Learning Insights across all 10 chapters.
 */
export function computeStudyProgress(bank, userState) {
  const questions = bank.questions;
  const stats = userState.questionStats || {};
  const bookmarks = new Set(userState.bookmarks || []);
  const attempts = userState.attempts || [];
  const sessions = userState.activeSessions || {};

  let encounteredCount = 0;
  let totalVerifiedAnswered = 0;
  let totalVerifiedCorrect = 0;
  let totalWrongOnce = 0;
  let masteredCount = 0;

  const chapterStats = bank.metadata.chapters.map((ch) => ({
    id: ch.id,
    title: ch.title,
    total: ch.count,
    encountered: 0,
    correctAttempts: 0,
    verifiedAttempts: 0,
    accuracy: null,
  }));
  const chLookup = Object.fromEntries(chapterStats.map((c) => [c.id, c]));

  questions.forEach((q) => {
    const st = stats[q.id];
    const ch = chLookup[q.chapter];
    if (st && st.attempts > 0) {
      encounteredCount += 1;
      if (ch) ch.encountered += 1;
      if (!q.unverified) {
        totalVerifiedAnswered += st.verifiedAttempts || 0;
        totalVerifiedCorrect += st.correctCount || 0;
        if (ch) {
          ch.verifiedAttempts += st.verifiedAttempts || 0;
          ch.correctAttempts += st.correctCount || 0;
        }
        if (st.lastResult === 'correct') masteredCount += 1;
        if (st.wrongCount > 0 && st.lastResult === 'wrong') totalWrongOnce += 1;
      }
    }
  });

  chapterStats.forEach((c) => {
    c.accuracy = c.verifiedAttempts > 0 ? Math.round((c.correctAttempts / c.verifiedAttempts) * 100) : null;
  });

  const overallAccuracy =
    totalVerifiedAnswered > 0 ? Math.round((totalVerifiedCorrect / totalVerifiedAnswered) * 100) : null;

  // Completed unique exams count (out of 20)
  const completedExamIds = new Set(
    attempts.filter((a) => a.kind === 'fixed-exam').map((a) => a.examId)
  );

  // Build insights ONLY when sample size >= 5 verified attempts in a chapter
  const insights = [];
  const qualifiedChapters = chapterStats.filter((c) => c.verifiedAttempts >= 5 && c.accuracy !== null);

  if (encounteredCount < 10) {
    insights.push({
      type: 'info',
      text: 'Hãy làm ít nhất 10 câu hỏi để hệ thống phân tích điểm mạnh và chương kiến thức cần ưu tiên ôn lại.',
    });
  } else if (qualifiedChapters.length > 0) {
    const lowest = [...qualifiedChapters].sort((a, b) => a.accuracy - b.accuracy)[0];
    const highest = [...qualifiedChapters].sort((a, b) => b.accuracy - a.accuracy)[0];

    if (lowest.accuracy < 80) {
      insights.push({
        type: 'warn',
        text: `Chương ${lowest.id} (${lowest.title}) đang có tỷ lệ đúng thấp nhất: ${lowest.accuracy}% (${lowest.correctAttempts}/${lowest.verifiedAttempts} lượt chấm điểm). Nên ưu tiên ôn tập chương này.`,
        actionRoute: `#/practice/chapter/${lowest.id}`,
        actionLabel: `Ôn Chương ${lowest.id}`,
      });
    }

    if (highest.id !== lowest.id && highest.accuracy >= 80) {
      insights.push({
        type: 'success',
        text: `Chương ${highest.id} (${highest.title}) đang đạt phong độ tốt nhất với ${highest.accuracy}% trả lời đúng.`,
      });
    }
  } else {
    insights.push({
      type: 'info',
      text: 'Bạn đã bắt đầu tích lũy dữ liệu học. Hoàn thành thêm câu hỏi ở từng chương (tối thiểu 5 câu/chương) để xem gợi ý chương yếu chính xác.',
    });
  }

  if (totalWrongOnce > 0) {
    insights.push({
      type: 'warn',
      text: `Hiện có ${totalWrongOnce} câu trả lời sai gần nhất đang chờ bạn ôn lại để nắm chắc kiến thức.`,
      actionRoute: '#/practice/wrong',
      actionLabel: 'Ôn câu sai ngay',
    });
  }

  const unseenCount = questions.length - encounteredCount;
  const activeExamSessions = Object.values(sessions).sort(
    (a, b) => new Date(b.updatedAt || 0) - new Date(a.updatedAt || 0)
  );

  return {
    totalUnique: questions.length,
    encounteredCount,
    unseenCount,
    masteredCount,
    wrongActiveCount: totalWrongOnce,
    bookmarkedCount: bookmarks.size,
    completedExamsCount: completedExamIds.size,
    completedExamIds,
    overallAccuracy,
    totalStudySeconds: userState.totalStudySeconds || 0,
    streakDays: computeStreakDays(userState.studyDates || []),
    chapterStats,
    insights,
    activeSession: activeExamSessions[0] || null,
  };
}

export function computeStreakDays(studyDates) {
  if (!studyDates || !studyDates.length) return 0;
  const uniqueDays = Array.from(new Set(studyDates)).sort().reverse();
  const today = new Date();
  const toKey = (d) =>
    `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;

  const todayKey = toKey(today);
  const yest = new Date(today);
  yest.setDate(yest.getDate() - 1);
  const yestKey = toKey(yest);

  if (uniqueDays[0] !== todayKey && uniqueDays[0] !== yestKey) {
    return 0;
  }

  let streak = 1;
  let cursor = new Date(uniqueDays[0] + 'T00:00:00');
  for (let i = 1; i < uniqueDays.length; i++) {
    const prev = new Date(cursor);
    prev.setDate(prev.getDate() - 1);
    if (uniqueDays[i] === toKey(prev)) {
      streak += 1;
      cursor = prev;
    } else {
      break;
    }
  }
  return streak;
}

export function isTypingTarget(target) {
  if (!target) return false;
  const tag = (target.tagName || '').toLowerCase();
  if (tag === 'input' || tag === 'textarea' || tag === 'select') return true;
  if (target.isContentEditable) return true;
  return false;
}
