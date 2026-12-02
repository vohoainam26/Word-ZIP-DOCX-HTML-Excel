/**
 * TMĐT Exam Studio — Question Bank Search & Explorer View
 */
import { icon } from '../icons.js';
import { normalizeText } from '../engine.js';
import { getState, toggleBookmark } from '../storage.js';
import { escapeHtml, renderExplanationPanel, showToast } from '../components.js';

export function renderBank(root, { bank }) {
  const userState = getState();
  const hasActiveSession = Object.keys(userState.activeSessions || {}).length > 0;
  const activeQuestionIds = new Set(
    Object.values(userState.activeSessions || {}).flatMap((s) => s.questionIds || [])
  );

  let searchTerm = '';
  let chapterFilter = 'all';
  let statusFilter = 'all';
  let pageLimit = 40;

  function getFilteredQuestions() {
    const qStats = getState().questionStats || {};
    const bookmarks = new Set(getState().bookmarks || []);
    const needle = normalizeText(searchTerm);

    return bank.questions.filter((q) => {
      if (chapterFilter !== 'all' && q.chapter !== Number(chapterFilter)) return false;

      const st = qStats[q.id];
      if (statusFilter === 'unseen' && st && st.attempts > 0) return false;
      if (statusFilter === 'correct' && st?.lastResult !== 'correct') return false;
      if (statusFilter === 'wrong' && st?.lastResult !== 'wrong') return false;
      if (statusFilter === 'bookmarked' && !bookmarks.has(q.id)) return false;
      if (statusFilter === 'warning' && !q.unverified && !(q.warnings && q.warnings.length)) return false;

      if (needle) {
        const hay = normalizeText(
          `${q.id} ${q.question} ${q.options.A} ${q.options.B} ${q.options.C} ${q.options.D} ${q.explanation}`
        );
        if (!hay.includes(needle)) return false;
      }
      return true;
    });
  }

  function renderListOnly() {
    const listWrap = root.querySelector('#bank-results-wrap');
    const countEl = root.querySelector('#bank-match-count');
    if (!listWrap || !countEl) return;

    const filtered = getFilteredQuestions();
    const visible = filtered.slice(0, pageLimit);
    const qStats = getState().questionStats || {};
    const bookmarks = new Set(getState().bookmarks || []);

    countEl.textContent = `Hiển thị ${visible.length} / ${filtered.length} câu hỏi phù hợp`;

    if (!visible.length) {
      listWrap.innerHTML = `
        <div class="empty-state">
          <div class="empty-state-icon">${icon('search')}</div>
          <h3>Không tìm thấy câu hỏi phù hợp</h3>
          <p>Hãy thử từ khóa khác hoặc đặt lại bộ lọc chương và trạng thái.</p>
        </div>
      `;
      return;
    }

    listWrap.innerHTML =
      visible
        .map((q) => {
          const st = qStats[q.id];
          const isMarked = bookmarks.has(q.id);
          const inActiveExam = activeQuestionIds.has(q.id);

          let statusBadge = '<span class="badge badge-neutral">Chưa học</span>';
          if (st?.lastResult === 'correct') statusBadge = '<span class="badge badge-success">Đã làm đúng</span>';
          else if (st?.lastResult === 'wrong') statusBadge = '<span class="badge badge-error">Đã làm sai</span>';
          else if (st?.lastResult === 'unverified') statusBadge = '<span class="badge badge-warning">Đã xem</span>';

          return `
            <article class="bank-item" data-bank-qid="${escapeHtml(q.id)}">
              <div class="question-meta-row" style="margin-bottom:var(--sp-3)">
                <div class="question-tags">
                  <span class="question-id-pill">${escapeHtml(q.id)}</span>
                  <span class="badge badge-primary">Chương ${q.chapter}</span>
                  ${statusBadge}
                  ${q.unverified ? `<span class="badge badge-warning">${icon('alertTriangle', 'icon-sm')} Chưa xác minh</span>` : q.warnings?.length ? `<span class="badge badge-warning">${icon('info', 'icon-sm')} Có cảnh báo</span>` : ''}
                </div>
                <button type="button" class="btn btn-sm ${isMarked ? 'btn-primary' : 'btn-secondary'}" data-bank-bm="${escapeHtml(q.id)}">
                  ${icon(isMarked ? 'bookmarkFilled' : 'bookmark', 'icon-sm')}
                  <span>${isMarked ? 'Đã lưu' : 'Đánh dấu'}</span>
                </button>
              </div>

              <p style="margin:0 0 var(--sp-3);font-weight:600;line-height:1.55">${escapeHtml(q.question)}</p>

              <div style="display:grid;gap:6px;margin-bottom:var(--sp-3);font-size:0.9rem">
                ${['A', 'B', 'C', 'D']
                  .map(
                    (l) => `<div style="padding:8px 12px;border-radius:8px;border:1px solid var(--border);background:var(--bg-subtle)" data-bank-opt="${l}"><strong>${l}.</strong> ${escapeHtml(q.options[l])}</div>`
                  )
                  .join('')}
              </div>

              <div style="display:flex;align-items:center;justify-content:space-between;flex-wrap:wrap;gap:var(--sp-2)">
                <button type="button" class="btn btn-secondary btn-sm" data-toggle-answer="${escapeHtml(q.id)}">
                  ${icon('eye', 'icon-sm')}
                  <span>${inActiveExam ? 'Mở khóa đáp án (đang có bài dở)' : 'Xem đáp án & giải thích'}</span>
                </button>
                <span style="font-size:0.78rem;color:var(--text-muted)">${escapeHtml(q.originRef || '')}</span>
              </div>

              <div class="bank-answer-box" id="bank-ans-${escapeHtml(q.id)}" hidden style="margin-top:var(--sp-3)">
                ${
                  q.unverified
                    ? `<div class="warning-box" style="margin-bottom:var(--sp-3)">${icon('alertTriangle', 'icon-sm')}<div>Câu hỏi chưa xác minh đáp án chắc chắn từ hai tài liệu nguồn.</div></div>`
                    : `<div class="badge badge-success" style="margin-bottom:var(--sp-3)">Đáp án đúng: ${escapeHtml(q.answer)}</div>`
                }
                ${renderExplanationPanel(q)}
              </div>
            </article>`;
        })
        .join('') +
      (filtered.length > visible.length
        ? `<div style="text-align:center;margin-top:var(--sp-4)">
             <button type="button" class="btn btn-secondary" id="bank-load-more">Hiển thị thêm (${filtered.length - visible.length} câu còn lại)</button>
           </div>`
        : '');

    // Bind events inside list
    listWrap.querySelectorAll('[data-toggle-answer]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const qid = btn.dataset.toggleAnswer;
        const box = document.getElementById(`bank-ans-${qid}`);
        if (!box) return;
        const willShow = box.hidden;
        box.hidden = !willShow;
        btn.innerHTML = `${icon(willShow ? 'eyeOff' : 'eye', 'icon-sm')}<span>${willShow ? 'Ẩn đáp án' : 'Xem đáp án & giải thích'}</span>`;

        const qObj = bank.questions.find((x) => x.id === qid);
        const card = btn.closest('.bank-item');
        if (qObj && !qObj.unverified && card) {
          card.querySelectorAll('[data-bank-opt]').forEach((optEl) => {
            const isAns = optEl.dataset.bankOpt === qObj.answer;
            optEl.style.borderColor = willShow && isAns ? 'var(--success)' : 'var(--border)';
            optEl.style.background = willShow && isAns ? 'var(--success-soft)' : 'var(--bg-subtle)';
          });
        }
      });
    });

    listWrap.querySelectorAll('[data-bank-bm]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const added = toggleBookmark(btn.dataset.bankBm);
        showToast(added ? 'Đã đánh dấu câu hỏi.' : 'Đã bỏ đánh dấu.');
        renderListOnly();
      });
    });

    listWrap.querySelector('#bank-load-more')?.addEventListener('click', () => {
      pageLimit += 40;
      renderListOnly();
    });
  }

  root.innerHTML = `
    <div class="page-container">
      <div class="section-head">
        <div>
          <h1 style="margin:0;font-size:1.45rem">Ngân hàng ${bank.questions.length} câu hỏi</h1>
          <p class="section-sub">Tra cứu theo từ khóa, chương kiến thức, trạng thái học tập và các câu có lưu ý thẩm định</p>
        </div>
      </div>

      ${
        hasActiveSession
          ? `<div class="warning-box" style="margin-bottom:var(--sp-4)">
               ${icon('info', 'icon-sm')}
               <div><strong>Chế độ chống lộ đáp án đang bật:</strong> Bạn đang có bài làm dở, nên toàn bộ đáp án và giải thích trong ngân hàng được thu gọn mặc định cho đến khi bạn chủ động bấm xem.</div>
             </div>`
          : ''
      }

      <div class="bank-controls">
        <input
          type="search"
          id="bank-search-input"
          class="input-control"
          placeholder="Tìm câu hỏi, thuật ngữ (VD: Sandcone, Six Sigma, Little)..."
          aria-label="Tìm kiếm câu hỏi theo từ khóa"
        />

        <select id="bank-chapter-select" class="input-control" aria-label="Lọc theo chương">
          <option value="all">Tất cả 10 chương (${bank.questions.length})</option>
          ${bank.metadata.chapters
            .map((ch) => `<option value="${ch.id}">Chương ${ch.id}: ${escapeHtml(ch.title)} (${ch.count})</option>`)
            .join('')}
        </select>

        <select id="bank-status-select" class="input-control" aria-label="Lọc theo trạng thái">
          <option value="all">Mọi trạng thái</option>
          <option value="unseen">Chưa học</option>
          <option value="correct">Đã trả lời đúng</option>
          <option value="wrong">Đã trả lời sai</option>
          <option value="bookmarked">Đã đánh dấu</option>
          <option value="warning">Có cảnh báo / Chưa xác minh (${bank.metadata.warningsCount})</option>
        </select>
      </div>

      <p id="bank-match-count" style="margin:0 0 var(--sp-3);font-size:0.86rem;color:var(--text-muted);font-weight:600"></p>

      <div id="bank-results-wrap"></div>
    </div>
  `;

  root.querySelector('#bank-search-input').addEventListener('input', (e) => {
    searchTerm = e.target.value;
    pageLimit = 40;
    renderListOnly();
  });

  root.querySelector('#bank-chapter-select').addEventListener('change', (e) => {
    chapterFilter = e.target.value;
    pageLimit = 40;
    renderListOnly();
  });

  root.querySelector('#bank-status-select').addEventListener('change', (e) => {
    statusFilter = e.target.value;
    pageLimit = 40;
    renderListOnly();
  });

  renderListOnly();
}
