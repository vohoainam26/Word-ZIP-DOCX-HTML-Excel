/**
 * TMĐT Exam Studio — Results & Attempt History View
 */
import { icon } from '../icons.js';
import { computeSessionSummary, formatDuration, formatRelativeDate } from '../engine.js';
import { getState, getExamAttemptStats } from '../storage.js';
import { escapeHtml, renderExplanationPanel } from '../components.js';

export function renderResults(root, { bank, attemptId }) {
  const userState = getState();
  const attempt = (userState.attempts || []).find((a) => a.id === attemptId);

  if (!attempt) {
    root.innerHTML = `
      <div class="page-container">
        <div class="empty-state">
          <div class="empty-state-icon">${icon('alertTriangle')}</div>
          <h3>Không tìm thấy kết quả bài làm</h3>
          <p>Dữ liệu lần làm bài này không tồn tại hoặc đã bị xóa khỏi trình duyệt.</p>
          <a href="#/" class="btn btn-primary">Quay về Dashboard</a>
        </div>
      </div>
    `;
    return;
  }

  const qMap = Object.fromEntries(bank.questions.map((q) => [q.id, q]));
  const questions = (attempt.questionIds || []).map((id) => qMap[id]).filter(Boolean);
  const fullSummary = computeSessionSummary(questions, attempt.answers || {}, attempt.durationSec || 0);
  const examStats = getExamAttemptStats(attempt.examId);
  const bookmarks = new Set(userState.bookmarks || []);

  const scorePct = fullSummary.accuracyPercent ?? 0;
  const bestPct = examStats.best?.summary?.accuracyPercent ?? scorePct;
  const isNewBest = examStats.count > 1 && examStats.best?.id === attempt.id;

  const retakeHref =
    attempt.kind === 'fixed-exam'
      ? `#/exam/${attempt.examId}?retake=1`
      : `#/practice/${attempt.practiceMode || 'random'}${attempt.practiceParam ? '/' + attempt.practiceParam : ''}?retake=1`;

  let headline = 'Hoàn thành bài kiểm tra!';
  if (scorePct >= 90) headline = 'Xuất sắc! Nắm vững kiến thức.';
  else if (scorePct >= 75) headline = 'Rất tốt! Tiếp tục củng cố các chương còn sai.';
  else if (scorePct >= 50) headline = 'Đạt mức trung bình khá — Cần ôn thêm câu sai.';
  else headline = 'Cần ôn tập kỹ hơn ở các chương trọng tâm.';

  const weakHtml =
    fullSummary.weakChapters.length > 0
      ? `<div class="warning-box" style="margin-top:var(--sp-4)">
           ${icon('info', 'icon-sm')}
           <div><strong>Gợi ý học thêm:</strong> Bạn nên ôn lại ${fullSummary.weakChapters.map((c) => `Chương ${c.chapter} (${c.accuracy}%)`).join(', ')}.</div>
         </div>`
      : '';

  root.innerHTML = `
    <div class="page-container">
      <div class="section-head" style="margin-bottom:var(--sp-4)">
        <div>
          <a href="#/" class="btn btn-ghost btn-sm" style="padding-left:0;margin-bottom:4px">
            ${icon('arrowLeft', 'icon-sm')}
            <span>Quay về Dashboard</span>
          </a>
          <h1 style="margin:0;font-size:1.35rem">${escapeHtml(attempt.title)}</h1>
          <p class="section-sub">Hoàn thành lúc ${escapeHtml(formatRelativeDate(attempt.finishedAt))}</p>
        </div>
        <div style="display:flex;flex-wrap:wrap;gap:var(--sp-2)">
          ${fullSummary.wrongCount > 0 ? `<a href="#/practice/wrong" class="btn btn-primary btn-sm">${icon('rotateCcw', 'icon-sm')}<span>Ôn lại câu sai (${fullSummary.wrongCount})</span></a>` : ''}
          <a href="${escapeHtml(retakeHref)}" class="btn btn-secondary btn-sm">${icon('zap', 'icon-sm')}<span>Làm lại đề</span></a>
        </div>
      </div>

      <section class="results-hero" aria-label="Tổng quan điểm số">
        <div class="score-ring" style="--pct:${scorePct}">
          <div class="score-ring-inner">
            <strong>${fullSummary.accuracyPercent !== null ? `${scorePct}%` : '—'}</strong>
            <span>${fullSummary.correctCount}/${fullSummary.verifiedTotal} hợp lệ</span>
          </div>
        </div>

        <div style="width:100%">
          <div style="display:flex;flex-wrap:wrap;align-items:center;gap:var(--sp-2);margin-bottom:4px">
            <h2 style="margin:0;font-size:1.2rem">${escapeHtml(headline)}</h2>
            ${isNewBest ? `<span class="badge badge-success">${icon('award', 'icon-sm')} Kỷ lục mới</span>` : ''}
          </div>
          <p class="section-sub">
            Lần làm hiện tại: <strong>${scorePct}%</strong> • Kết quả tốt nhất của đề này: <strong>${bestPct}%</strong> (Tổng ${examStats.count} lượt làm)
          </p>

          <div class="results-metrics-row">
            <div class="mini-metric">
              <span>Câu đúng</span>
              <strong style="color:var(--success)">${fullSummary.correctCount}</strong>
            </div>
            <div class="mini-metric">
              <span>Câu sai</span>
              <strong style="color:var(--error)">${fullSummary.wrongCount}</strong>
            </div>
            <div class="mini-metric">
              <span>Chưa trả lời</span>
              <strong>${fullSummary.unansweredCount}</strong>
            </div>
            <div class="mini-metric">
              <span>Thời gian làm bài</span>
              <strong>${formatDuration(fullSummary.durationSec)}</strong>
            </div>
          </div>

          ${
            fullSummary.unverifiedCount > 0
              ? `<p style="margin:var(--sp-3) 0 0;font-size:0.82rem;color:var(--warning)">
                   * Đề này có ${fullSummary.unverifiedCount} câu chưa xác minh đáp án nên không tính vào mẫu số điểm (${fullSummary.verifiedTotal} câu hợp lệ).
                 </p>`
              : ''
          }
          ${weakHtml}
        </div>
      </section>

      <div class="dashboard-analytics" style="margin-top:0">
        <section class="card card-pad">
          <div class="section-head">
            <div>
              <h2 class="section-title">Kết quả theo chương</h2>
              <p class="section-sub">Phân tích điểm số trên các chương trong đề</p>
            </div>
          </div>
          <div class="chapter-bars">
            ${fullSummary.chapterBreakdown
              .map((ch) => {
                const pct = ch.accuracy ?? 0;
                const chObj = bank.metadata.chapters.find((x) => x.id === ch.chapter);
                return `
                  <div class="chapter-bar-row">
                    <div class="chapter-bar-name">Ch ${ch.chapter}. ${escapeHtml(chObj?.title || '')}</div>
                    <div class="progress-track">
                      <div class="progress-fill ${pct >= 75 ? 'success' : ''}" style="width:${pct}%"></div>
                    </div>
                    <div class="chapter-bar-stat">${ch.correct}/${ch.verifiedTotal} (${ch.accuracy !== null ? pct + '%' : '—'})</div>
                  </div>`;
              })
              .join('')}
          </div>
        </section>

        <section class="card card-pad">
          <div class="section-head">
            <div>
              <h2 class="section-title">Lịch sử các lần làm đề này</h2>
              <p class="section-sub">Lưu toàn bộ lịch sử, không ghi đè lượt trước</p>
            </div>
          </div>
          <div class="history-table-wrap">
            <table class="history-table">
              <thead>
                <tr>
                  <th>Lượt</th>
                  <th>Thời điểm</th>
                  <th>Kết quả</th>
                  <th>Thời gian</th>
                  <th></th>
                </tr>
              </thead>
              <tbody>
                ${examStats.list
                  .map(
                    (it, i) => `
                    <tr style="${it.id === attempt.id ? 'background:var(--primary-soft)' : ''}">
                      <td><strong>#${examStats.list.length - i}</strong>${it.id === examStats.best?.id ? ' <span class="badge badge-success">Tốt nhất</span>' : ''}</td>
                      <td>${escapeHtml(formatRelativeDate(it.finishedAt))}</td>
                      <td><strong>${it.summary?.accuracyPercent ?? 0}%</strong> (${it.summary?.correctCount}/${it.summary?.verifiedTotal})</td>
                      <td>${formatDuration(it.durationSec)}</td>
                      <td>${it.id === attempt.id ? '<span class="badge badge-primary">Đang xem</span>' : `<a href="#/results/${escapeHtml(it.id)}" style="color:var(--primary);font-weight:600">Xem</a>`}</td>
                    </tr>`
                  )
                  .join('')}
              </tbody>
            </table>
          </div>
        </section>
      </div>

      <section id="review-answers-section" aria-labelledby="review-heading">
        <div class="section-head">
          <div>
            <h2 class="section-title" id="review-heading">Xem lại toàn bộ đáp án & giải thích</h2>
            <p class="section-sub">Kiểm tra lại từng câu hỏi trong bài làm</p>
          </div>
          <div class="filter-pills" role="group" aria-label="Lọc danh sách câu xem lại">
            <button type="button" class="filter-pill active" data-rev-filter="all">Tất cả (${fullSummary.totalQuestions})</button>
            <button type="button" class="filter-pill" data-rev-filter="wrong">Câu sai (${fullSummary.wrongCount})</button>
            <button type="button" class="filter-pill" data-rev-filter="unanswered">Chưa trả lời (${fullSummary.unansweredCount})</button>
            <button type="button" class="filter-pill" data-rev-filter="marked">Đã đánh dấu</button>
          </div>
        </div>

        <div style="display:flex;flex-wrap:wrap;gap:var(--sp-2);margin-bottom:var(--sp-4)">
          <button type="button" class="btn btn-primary btn-sm" id="jump-to-review-btn">${icon('eye', 'icon-sm')}<span>Xem toàn bộ đáp án</span></button>
          <a href="#/" class="btn btn-secondary btn-sm">${icon('home', 'icon-sm')}<span>Quay về Dashboard</span></a>
        </div>

        <div id="review-list">
          ${fullSummary.details
            .map((d) => {
              const q = d.question;
              const isMarked = bookmarks.has(q.id);
              let statusCls = 'correct';
              let badgeHtml = `<span class="badge badge-success">Đúng</span>`;
              if (!d.isVerified) {
                statusCls = 'unverified';
                badgeHtml = `<span class="badge badge-warning">Chưa xác minh</span>`;
              } else if (!d.answered) {
                statusCls = 'unanswered';
                badgeHtml = `<span class="badge badge-neutral">Chưa trả lời</span>`;
              } else if (!d.isCorrect) {
                statusCls = 'wrong';
                badgeHtml = `<span class="badge badge-error">Sai (Chọn ${d.selectedLetter})</span>`;
              }

              return `
                <article
                  class="review-item-card ${statusCls}"
                  data-rev-status="${!d.isVerified ? 'unverified' : !d.answered ? 'unanswered' : d.isCorrect ? 'correct' : 'wrong'}"
                  data-rev-marked="${isMarked ? '1' : '0'}"
                >
                  <div class="question-meta-row" style="margin-bottom:var(--sp-3)">
                    <div class="question-tags">
                      <span class="question-id-pill">Câu ${d.index + 1} (${escapeHtml(q.id)})</span>
                      <span class="badge badge-neutral">Chương ${q.chapter}</span>
                      ${badgeHtml}
                      ${isMarked ? `<span class="badge badge-warning">${icon('bookmarkFilled', 'icon-sm')} Đã đánh dấu</span>` : ''}
                    </div>
                  </div>
                  <p style="margin:0 0 var(--sp-3);font-weight:600">${escapeHtml(q.question)}</p>
                  <div style="display:grid;gap:6px;margin-bottom:var(--sp-3);font-size:0.9rem">
                    ${['A', 'B', 'C', 'D']
                      .map((l) => {
                        const isRight = d.isVerified && l === q.answer;
                        const isPicked = l === d.selectedLetter;
                        let style = 'padding:8px 12px;border-radius:8px;border:1px solid var(--border);';
                        if (isRight) style = 'padding:8px 12px;border-radius:8px;border:1.5px solid var(--success);background:var(--success-soft);font-weight:600;';
                        else if (isPicked && d.isVerified && !d.isCorrect) style = 'padding:8px 12px;border-radius:8px;border:1.5px solid var(--error);background:var(--error-soft);';
                        else if (isPicked && !d.isVerified) style = 'padding:8px 12px;border-radius:8px;border:1.5px solid var(--warning);background:var(--warning-soft);';
                        return `<div style="${style}"><strong>${l}.</strong> ${escapeHtml(q.options[l])}</div>`;
                      })
                      .join('')}
                  </div>
                  ${renderExplanationPanel(q)}
                </article>`;
            })
            .join('')}
        </div>
      </section>
    </div>
  `;

  root.querySelector('#jump-to-review-btn')?.addEventListener('click', () => {
    root.querySelector('[data-rev-filter="all"]')?.click();
    root.querySelector('#review-list')?.scrollIntoView({ behavior: 'smooth' });
  });

  const revBtns = root.querySelectorAll('[data-rev-filter]');
  const revCards = root.querySelectorAll('#review-list .review-item-card');
  revBtns.forEach((btn) => {
    btn.addEventListener('click', () => {
      const f = btn.dataset.revFilter;
      revBtns.forEach((b) => b.classList.toggle('active', b === btn));
      revCards.forEach((c) => {
        if (f === 'all') c.hidden = false;
        else if (f === 'marked') c.hidden = c.dataset.revMarked !== '1';
        else c.hidden = c.dataset.revStatus !== f;
      });
    });
  });
}
