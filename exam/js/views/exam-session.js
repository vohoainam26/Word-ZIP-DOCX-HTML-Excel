/**
 * TMĐT Exam Studio — Exam & Practice Session View
 * Immediate feedback, locked answers, explanation panel, 50-question navigator, and keyboard shortcuts.
 */
import { icon } from '../icons.js';
import {
  evaluateQuestion,
  computeSessionSummary,
  buildPracticeQuestions,
  formatDuration,
  isTypingTarget,
} from '../engine.js';
import {
  getState,
  saveState,
  saveActiveSession,
  removeActiveSession,
  recordQuestionAnswer,
  toggleBookmark,
  addCompletedAttempt,
  setThemePreference,
} from '../storage.js';
import {
  escapeHtml,
  renderThemeSwitcher,
  bindThemeSwitchers,
  renderExplanationPanel,
  showToast,
  showConfirmDialog,
} from '../components.js';

function resolveSessionDescriptor({ bank, route }) {
  const userState = getState();
  const qMap = Object.fromEntries(bank.questions.map((q) => [q.id, q]));

  if (route.name === 'exam') {
    const exam = bank.exams.find((e) => e.id === route.id);
    if (!exam) return null;
    const sessionId = `fixed_${exam.id}`;
    const existing = userState.activeSessions?.[sessionId];

    if (existing && !route.retake) {
      return {
        session: { ...existing },
        questions: existing.questionIds.map((id) => qMap[id]).filter(Boolean),
      };
    }

    const freshSession = {
      id: sessionId,
      kind: 'fixed-exam',
      examId: exam.id,
      title: `${exam.code} — ${exam.title}`,
      questionIds: [...exam.questionIds],
      answers: {},
      currentIndex: 0,
      startedAt: new Date().toISOString(),
      elapsedSeconds: 0,
    };
    saveActiveSession(freshSession);
    return {
      session: freshSession,
      questions: freshSession.questionIds.map((id) => qMap[id]).filter(Boolean),
    };
  }

  // Practice modes
  const mode = route.mode;
  const param = route.param || null;
  const sessionId = `practice_${mode}${param ? '_' + param : ''}`;
  const existing = userState.activeSessions?.[sessionId];

  if (existing && !route.retake && existing.questionIds?.length) {
    return {
      session: { ...existing },
      questions: existing.questionIds.map((id) => qMap[id]).filter(Boolean),
    };
  }

  const list = buildPracticeQuestions(mode, bank, userState, param);
  const modeTitles = {
    random: 'Đề ngẫu nhiên 50 câu',
    chapter: `Ôn tập Chương ${param}`,
    wrong: 'Ôn lại các câu trả lời sai',
    bookmarked: 'Ôn lại câu đã đánh dấu',
    unseen: 'Luyện tập câu chưa từng học',
    'high-error': 'Luyện tập câu hay sai nhất',
  };

  if (!list.length) {
    return {
      emptyMode: mode,
      title: modeTitles[mode] || 'Luyện tập',
      questions: [],
    };
  }

  const freshSession = {
    id: sessionId,
    kind: 'practice',
    examId: sessionId,
    practiceMode: mode,
    practiceParam: param,
    title: modeTitles[mode] || 'Luyện tập',
    questionIds: list.map((q) => q.id),
    answers: {},
    currentIndex: 0,
    startedAt: new Date().toISOString(),
    elapsedSeconds: 0,
  };
  saveActiveSession(freshSession);
  return {
    session: freshSession,
    questions: list,
  };
}

export function renderExamSession(root, { bank, route, navigate }) {
  const resolved = resolveSessionDescriptor({ bank, route });

  if (!resolved) {
    root.innerHTML = `
      <div class="page-container">
        <div class="empty-state">
          <div class="empty-state-icon">${icon('alertTriangle')}</div>
          <h3>Không tìm thấy đề thi</h3>
          <p>Mã đề thi được yêu cầu không tồn tại trong hệ thống.</p>
          <a href="#/" class="btn btn-primary">Quay về Dashboard</a>
        </div>
      </div>
    `;
    return () => {};
  }

  if (resolved.emptyMode) {
    root.innerHTML = `
      <div class="page-container">
        <div class="empty-state">
          <div class="empty-state-icon">${icon('checkCircle')}</div>
          <h3>Không còn câu hỏi trong mục "${escapeHtml(resolved.title)}"</h3>
          <p>Tuyệt vời! Hiện không có câu nào phù hợp danh sách này (ví dụ bạn chưa có câu sai hoặc đã hoàn thành hết câu mới).</p>
          <div style="display:flex;justify-content:center;gap:10px;flex-wrap:wrap">
            <a href="#/progress" class="btn btn-primary">Chọn chế độ luyện tập khác</a>
            <a href="#/" class="btn btn-secondary">Về Dashboard</a>
          </div>
        </div>
      </div>
    `;
    return () => {};
  }

  const { session, questions } = resolved;
  let navCollapsed = Boolean(getState().navCollapsed);
  let elapsedTick = session.elapsedSeconds || 0;
  let sheetOpen = false;
  let isDestroyed = false;
  let isFinished = false;

  // Timer updates elapsed seconds every 1s & persists every 5s
  const timerId = window.setInterval(() => {
    if (isDestroyed || document.hidden) return;
    elapsedTick += 1;
    session.elapsedSeconds = elapsedTick;
    const timerEl = root.querySelector('#session-timer-text');
    if (timerEl) timerEl.textContent = formatDuration(elapsedTick);
    if (elapsedTick % 5 === 0) {
      saveActiveSession(session);
    }
  }, 1000);

  function getNavCellClass(q, idx) {
    const picked = session.answers[q.id];
    const classes = ['nav-cell'];
    if (idx === session.currentIndex) classes.push('is-current');
    if (picked) {
      const ev = evaluateQuestion(q, picked);
      if (!ev.isVerified) classes.push('is-unverified');
      else classes.push(ev.isCorrect ? 'is-correct' : 'is-incorrect');
    }
    return classes.join(' ');
  }

  function renderNavigatorCells() {
    const bookmarks = new Set(getState().bookmarks || []);
    return questions
      .map(
        (q, idx) => `
        <button
          type="button"
          class="${getNavCellClass(q, idx)}"
          data-jump-idx="${idx}"
          aria-label="Câu ${idx + 1}${bookmarks.has(q.id) ? ', đã đánh dấu' : ''}"
          aria-current="${idx === session.currentIndex ? 'true' : 'false'}"
        >
          <span>${idx + 1}</span>
          ${bookmarks.has(q.id) ? '<span class="nav-cell-mark" aria-hidden="true"></span>' : ''}
        </button>`
      )
      .join('');
  }

  function renderMain() {
    const q = questions[session.currentIndex];
    const picked = session.answers[q.id] || null;
    const ev = evaluateQuestion(q, picked);
    const bookmarks = new Set(getState().bookmarks || []);
    const isMarked = bookmarks.has(q.id);
    const total = questions.length;
    const answeredCount = Object.keys(session.answers).length;
    const progressPct = Math.round((answeredCount / total) * 100);
    const userState = getState();

    // Answer Feedback HTML
    let feedbackHtml = '';
    if (ev.answered) {
      if (!ev.isVerified) {
        feedbackHtml = `
          <div class="answer-feedback unverified" role="status" aria-live="polite">
            ${icon('alertTriangle')}
            <span>Câu hỏi chưa xác minh đáp án — Không tính vào điểm chấm chính thức</span>
          </div>
        `;
      } else if (ev.isCorrect) {
        feedbackHtml = `
          <div class="answer-feedback correct" role="status" aria-live="polite">
            ${icon('checkCircle')}
            <span>Chính xác!</span>
          </div>
        `;
      } else {
        feedbackHtml = `
          <div class="answer-feedback incorrect" role="status" aria-live="polite">
            ${icon('xCircle')}
            <span>Chưa chính xác — Đáp án đúng là ${escapeHtml(ev.correctAnswer)}</span>
          </div>
        `;
      }
    }

    // Unverified pre-answer warning notice
    const unverifiedBanner = q.unverified
      ? `
        <div class="warning-box" style="margin-top:0;margin-bottom:var(--sp-4)">
          ${icon('alertTriangle', 'icon-sm')}
          <div><strong>Cảnh báo dữ liệu:</strong> Câu hỏi này được đánh dấu <em>CHƯA XÁC MINH</em> trong tài liệu gốc vì chưa đủ căn cứ khẳng định phương án đúng tuyệt đối. Bạn vẫn có thể chọn phương án để xem ghi chú, nhưng câu này sẽ không bị tính sai vào điểm số chính thức.</div>
        </div>`
      : '';

    const optionsHtml = ['A', 'B', 'C', 'D']
      .map((letter) => {
        const optText = q.options[letter];
        const cls = ['answer-option'];
        let stateIcon = '';

        if (ev.answered) {
          if (!ev.isVerified) {
            if (letter === ev.selectedLetter) cls.push('is-unverified-pick');
            else cls.push('is-dimmed');
          } else {
            if (letter === ev.correctAnswer) {
              cls.push('is-correct');
              stateIcon = icon('checkCircle', 'option-state-icon');
            } else if (letter === ev.selectedLetter) {
              cls.push('is-incorrect');
              stateIcon = icon('xCircle', 'option-state-icon');
            } else {
              cls.push('is-dimmed');
            }
          }
        }

        return `
          <button
            type="button"
            class="${cls.join(' ')}"
            data-pick-option="${letter}"
            ${ev.answered ? 'disabled aria-disabled="true"' : ''}
          >
            <span class="option-key">${letter}</span>
            <span class="option-text">${escapeHtml(optText)}</span>
            ${stateIcon}
          </button>`;
      })
      .join('');

    const navLegendHtml = `
      <div class="navigator-legend">
        <span class="legend-dot"><i style="background:var(--success-soft);border:1px solid var(--success)"></i>Đúng</span>
        <span class="legend-dot"><i style="background:var(--error-soft);border:1px solid var(--error)"></i>Sai</span>
        <span class="legend-dot"><i style="background:var(--surface);border:1px solid var(--border)"></i>Chưa làm</span>
        <span class="legend-dot"><i style="background:var(--warning);border-radius:50%"></i>Đánh dấu</span>
      </div>
    `;

    root.innerHTML = `
      <header class="session-header">
        <div class="session-header-inner">
          <div class="session-title-group">
            <a href="#/" class="icon-btn" id="session-back-btn" title="Về Dashboard" aria-label="Về Dashboard">
              ${icon('arrowLeft')}
            </a>
            <div class="session-title-meta">
              <strong>${escapeHtml(session.title)}</strong>
              <span>Câu ${session.currentIndex + 1}/${total} • <span class="btn-label-hide-xs">Đã trả lời </span>${answeredCount}/${total} • ${icon('clock', 'icon-sm')} <span id="session-timer-text">${formatDuration(elapsedTick)}</span></span>
            </div>
          </div>

          <div class="session-header-actions">
            <button type="button" class="icon-btn desktop-nav-toggle" id="toggle-nav-btn" title="Ẩn/hiện bảng câu hỏi" aria-label="Ẩn hoặc hiện bảng điều hướng câu hỏi">
              ${icon('panelRight')}
            </button>
            <span class="session-theme-desktop">${renderThemeSwitcher(userState.theme)}</span>
            <button type="button" class="icon-btn session-theme-mobile" id="quick-theme-btn" title="Chuyển chế độ sáng/tối" aria-label="Chuyển chế độ sáng tối">
              ${icon(document.documentElement.getAttribute('data-theme') === 'dark' ? 'sun' : 'moon')}
            </button>
            <button type="button" class="btn btn-primary btn-sm" id="finish-exam-btn">
              <span>Nộp bài</span>
            </button>
          </div>
        </div>
        <div class="session-progress-bar">
          <div class="progress-track" aria-label="Tiến độ hoàn thành ${progressPct}%">
            <div class="progress-fill" style="width:${progressPct}%"></div>
          </div>
        </div>
      </header>

      <div class="session-layout ${navCollapsed ? 'nav-collapsed' : ''}">
        <main class="session-main-col" aria-label="Nội dung câu hỏi">
          <article class="question-card">
            <div class="question-meta-row">
              <div class="question-tags">
                <span class="question-id-pill">Câu ${session.currentIndex + 1}/${total} (${escapeHtml(q.id)})</span>
                <span class="badge badge-primary">Chương ${q.chapter}: ${escapeHtml(q.chapterTitle)}</span>
                ${(q.warnings?.length && !q.unverified) ? `<span class="badge badge-warning">${icon('alertTriangle', 'icon-sm')} Có lưu ý</span>` : ''}
              </div>

              <button
                type="button"
                class="btn btn-sm ${isMarked ? 'btn-primary' : 'btn-secondary'}"
                id="bookmark-btn"
                aria-pressed="${isMarked}"
                title="Đánh dấu câu hỏi để học lại (Phím M)"
              >
                ${icon(isMarked ? 'bookmarkFilled' : 'bookmark', 'icon-sm')}
                <span>${isMarked ? 'Đã đánh dấu' : 'Đánh dấu'}</span>
              </button>
            </div>

            ${unverifiedBanner}

            <h2 class="question-text">${escapeHtml(q.question)}</h2>

            <div class="options-list" role="group" aria-label="Bốn lựa chọn đáp án">
              ${optionsHtml}
            </div>

            ${feedbackHtml}
            ${ev.answered ? renderExplanationPanel(q) : ''}
          </article>

          <div class="session-footer-bar">
            <button type="button" class="btn btn-secondary btn-sm" id="prev-q-btn" ${session.currentIndex === 0 ? 'disabled' : ''}>
              ${icon('chevronLeft', 'icon-sm')}
              <span><span class="btn-label-hide-xs">Câu trước</span><span class="btn-label-show-xs">Trước</span></span>
            </button>

            <div class="session-footer-mid">
              <button type="button" class="btn btn-secondary btn-sm mobile-grid-btn" id="open-sheet-btn">
                ${icon('grid', 'icon-sm')}
                <span>${session.currentIndex + 1}/${total}</span>
              </button>
            </div>

            ${
              session.currentIndex < total - 1
                ? `<button type="button" class="btn btn-primary btn-sm" id="next-q-btn">
                    <span><span class="btn-label-hide-xs">Câu tiếp theo</span><span class="btn-label-show-xs">Tiếp theo</span></span>
                    ${icon('chevronRight', 'icon-sm')}
                  </button>`
                : `<button type="button" class="btn btn-primary btn-sm" id="finish-exam-bottom-btn">
                    <span><span class="btn-label-hide-xs">Hoàn thành bài</span><span class="btn-label-show-xs">Hoàn thành</span></span>
                    ${icon('check', 'icon-sm')}
                  </button>`
            }
          </div>

          <div class="shortcut-hints" aria-hidden="true">
            <span><span class="kbd">A</span>–<span class="kbd">D</span> hoặc <span class="kbd">1</span>–<span class="kbd">4</span> Chọn đáp án</span>
            <span><span class="kbd">Enter</span> Câu tiếp theo</span>
            <span><span class="kbd">←</span> / <span class="kbd">→</span> Chuyển câu</span>
            <span><span class="kbd">M</span> Đánh dấu</span>
          </div>
        </main>

        <aside class="session-aside" ${navCollapsed ? 'hidden' : ''} aria-label="Bảng điều hướng câu hỏi">
          <div class="navigator-panel">
            <div class="section-head" style="margin-bottom:var(--sp-3)">
              <strong style="font-size:0.9rem">Bảng câu hỏi (${answeredCount}/${total})</strong>
            </div>
            <div class="navigator-grid">
              ${renderNavigatorCells()}
            </div>
            ${navLegendHtml}
          </div>
        </aside>
      </div>

      ${
        sheetOpen
          ? `<div class="sheet-backdrop" id="nav-sheet-backdrop" role="dialog" aria-modal="true" aria-label="Danh sách câu hỏi">
              <div class="bottom-sheet">
                <div class="section-head" style="margin-bottom:var(--sp-3)">
                  <strong>Chọn câu hỏi (${answeredCount}/${total})</strong>
                  <button type="button" class="icon-btn" id="close-sheet-btn" aria-label="Đóng bảng câu hỏi">${icon('x')}</button>
                </div>
                <div class="navigator-grid">
                  ${renderNavigatorCells()}
                </div>
                ${navLegendHtml}
              </div>
            </div>`
          : ''
      }
    `;

    bindEvents();
  }

  function handleSelectOption(letter) {
    const q = questions[session.currentIndex];
    if (session.answers[q.id]) return; // Locked once answered!

    session.answers = { ...session.answers, [q.id]: letter };
    recordQuestionAnswer(q, letter);
    saveActiveSession(session);
    renderMain();

    // Gently scroll explanation into view on small mobile screens if off-screen
    if (window.innerWidth <= 768) {
      requestAnimationFrame(() => {
        const expEl = root.querySelector('.explanation-panel');
        if (expEl) {
          const rect = expEl.getBoundingClientRect();
          if (rect.bottom > window.innerHeight - 64) {
            expEl.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
          }
        }
      });
    }
  }

  function jumpToQuestion(idx) {
    const bounded = Math.max(0, Math.min(questions.length - 1, idx));
    session.currentIndex = bounded;
    sheetOpen = false;
    saveActiveSession(session);
    renderMain();
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }

  async function finishExam() {
    const total = questions.length;
    const answeredCount = Object.keys(session.answers).length;
    if (answeredCount < total) {
      const ok = await showConfirmDialog({
        title: 'Nộp bài sớm?',
        message: `Bạn mới trả lời ${answeredCount}/${total} câu. Những câu chưa chọn đáp án sẽ được tính là chưa trả lời. Bạn vẫn muốn xem kết quả ngay?`,
        confirmLabel: 'Xem kết quả ngay',
        cancelLabel: 'Tiếp tục làm bài',
      });
      if (!ok) return;
    }

    const summary = computeSessionSummary(questions, session.answers, elapsedTick);
    // Strip verbose details array when saving lightweight attempt record
    const compactSummary = {
      totalQuestions: summary.totalQuestions,
      verifiedTotal: summary.verifiedTotal,
      unverifiedCount: summary.unverifiedCount,
      unverifiedAnsweredCount: summary.unverifiedAnsweredCount,
      answeredCount: summary.answeredCount,
      answeredVerifiedCount: summary.answeredVerifiedCount,
      correctCount: summary.correctCount,
      wrongCount: summary.wrongCount,
      unansweredCount: summary.unansweredCount,
      accuracyPercent: summary.accuracyPercent,
      durationSec: summary.durationSec,
      chapterBreakdown: summary.chapterBreakdown,
      weakChapters: summary.weakChapters,
    };

    const attemptId = `ATT_${Date.now()}`;
    addCompletedAttempt({
      id: attemptId,
      sessionId: session.id,
      kind: session.kind,
      examId: session.examId,
      practiceMode: session.practiceMode || null,
      practiceParam: session.practiceParam || null,
      title: session.title,
      questionIds: session.questionIds,
      answers: session.answers,
      startedAt: session.startedAt,
      finishedAt: new Date().toISOString(),
      durationSec: elapsedTick,
      summary: compactSummary,
    });

    removeActiveSession(session.id);
    isFinished = true;
    navigate(`#/results/${attemptId}`);
  }

  function bindEvents() {
    bindThemeSwitchers(root);

    root.querySelector('#quick-theme-btn')?.addEventListener('click', () => {
      const isDark = document.documentElement.getAttribute('data-theme') === 'dark';
      setThemePreference(isDark ? 'light' : 'dark');
      renderMain();
    });

    root.querySelectorAll('[data-pick-option]').forEach((btn) => {
      btn.addEventListener('click', () => handleSelectOption(btn.dataset.pickOption));
    });

    root.querySelectorAll('[data-jump-idx]').forEach((btn) => {
      btn.addEventListener('click', () => jumpToQuestion(Number(btn.dataset.jumpIdx)));
    });

    root.querySelector('#bookmark-btn')?.addEventListener('click', () => {
      const q = questions[session.currentIndex];
      const added = toggleBookmark(q.id);
      showToast(added ? 'Đã đánh dấu câu hỏi để học lại.' : 'Đã bỏ đánh dấu câu hỏi.');
      renderMain();
    });

    root.querySelector('#prev-q-btn')?.addEventListener('click', () => {
      if (session.currentIndex > 0) jumpToQuestion(session.currentIndex - 1);
    });

    root.querySelector('#next-q-btn')?.addEventListener('click', () => {
      if (session.currentIndex < questions.length - 1) jumpToQuestion(session.currentIndex + 1);
    });

    root.querySelector('#finish-exam-btn')?.addEventListener('click', finishExam);
    root.querySelector('#finish-exam-bottom-btn')?.addEventListener('click', finishExam);

    root.querySelector('#toggle-nav-btn')?.addEventListener('click', () => {
      navCollapsed = !navCollapsed;
      const st = getState();
      st.navCollapsed = navCollapsed;
      saveState(st);
      renderMain();
    });

    root.querySelector('#open-sheet-btn')?.addEventListener('click', () => {
      sheetOpen = true;
      renderMain();
    });

    root.querySelector('#close-sheet-btn')?.addEventListener('click', () => {
      sheetOpen = false;
      renderMain();
    });

    root.querySelector('#nav-sheet-backdrop')?.addEventListener('click', (e) => {
      if (e.target.id === 'nav-sheet-backdrop') {
        sheetOpen = false;
        renderMain();
      }
    });
  }

  function onKeyDown(e) {
    if (isDestroyed || isTypingTarget(e.target)) return;
    if (document.querySelector('.modal-backdrop')) return; // Don't hijack inside modal

    const key = e.key.toLowerCase();
    const mapKey = { a: 'A', b: 'B', c: 'C', d: 'D', '1': 'A', '2': 'B', '3': 'C', '4': 'D' };
    const q = questions[session.currentIndex];

    if (mapKey[key] && !session.answers[q.id]) {
      e.preventDefault();
      handleSelectOption(mapKey[key]);
      return;
    }

    if (e.key === 'Enter' && session.answers[q.id]) {
      e.preventDefault();
      if (session.currentIndex < questions.length - 1) {
        jumpToQuestion(session.currentIndex + 1);
      } else {
        finishExam();
      }
      return;
    }

    if (e.key === 'ArrowLeft' && session.currentIndex > 0) {
      e.preventDefault();
      jumpToQuestion(session.currentIndex - 1);
      return;
    }

    if (e.key === 'ArrowRight' && session.currentIndex < questions.length - 1) {
      e.preventDefault();
      jumpToQuestion(session.currentIndex + 1);
      return;
    }

    if (key === 'm') {
      e.preventDefault();
      const added = toggleBookmark(q.id);
      showToast(added ? 'Đã đánh dấu câu hỏi để học lại.' : 'Đã bỏ đánh dấu câu hỏi.');
      renderMain();
      return;
    }

    if (e.key === 'Escape' && sheetOpen) {
      sheetOpen = false;
      renderMain();
    }
  }

  document.addEventListener('keydown', onKeyDown);
  renderMain();

  // Return cleanup callback for router
  return () => {
    isDestroyed = true;
    window.clearInterval(timerId);
    document.removeEventListener('keydown', onKeyDown);
    if (!isFinished) {
      saveActiveSession(session);
    }
  };
}
