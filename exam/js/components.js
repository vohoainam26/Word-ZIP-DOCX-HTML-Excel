/**
 * TMĐT Exam Studio — Reusable UI Component Renderers
 */
import { icon } from './icons.js';
import { getState, setThemePreference, getExamAttemptStats } from './storage.js';
import { formatRelativeDate } from './engine.js';

export function escapeHtml(value) {
  return String(value ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

export function renderThemeSwitcher(currentTheme) {
  const opts = [
    { id: 'light', label: 'Sáng', ic: 'sun' },
    { id: 'dark', label: 'Tối', ic: 'moon' },
    { id: 'system', label: 'Tự động', ic: 'monitor' },
  ];
  return `
    <div class="theme-switcher" role="group" aria-label="Chọn giao diện sáng tối">
      ${opts
        .map(
          (o) => `
          <button type="button" class="theme-opt ${currentTheme === o.id ? 'active' : ''}" data-theme-set="${o.id}" aria-pressed="${currentTheme === o.id}" title="${o.label}">
            ${icon(o.ic, 'icon-sm')}
            <span class="btn-label-hide-xs">${o.label}</span>
          </button>`
        )
        .join('')}
    </div>
  `;
}

export function bindThemeSwitchers(container, onChange) {
  container.querySelectorAll('[data-theme-set]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const nextTheme = btn.dataset.themeSet;
      setThemePreference(nextTheme);
      container.querySelectorAll('[data-theme-set]').forEach((b) => {
        const active = b.dataset.themeSet === nextTheme;
        b.classList.toggle('active', active);
        b.setAttribute('aria-pressed', String(active));
      });
      if (onChange) onChange(nextTheme);
    });
  });
}

export function renderSidebar(activeRoute, progress) {
  const st = getState();
  const navItems = [
    { id: 'dashboard', route: '#/', label: 'Tổng quan & 20 Đề', ic: 'home' },
    { id: 'practice', route: '#/progress', label: 'Luyện tập & Tiến độ', ic: 'zap', badge: progress.wrongActiveCount > 0 ? progress.wrongActiveCount : null },
    { id: 'bank', route: '#/bank', label: 'Ngân hàng 306 câu', ic: 'search' },
    { id: 'settings', route: '#/settings', label: 'Sao lưu & Cài đặt', ic: 'settings' },
  ];

  return `
    <aside class="sidebar" aria-label="Điều hướng chính">
      <a href="#/" class="brand">
        <div class="brand-mark">${icon('logo', 'icon-lg')}</div>
        <div class="brand-text">
          <strong>TMĐT Exam Studio</strong>
          <span>Quản trị Tác nghiệp TMĐT</span>
        </div>
      </a>

      <div class="nav-group">
        <span class="nav-label">Học tập</span>
        ${navItems
          .map(
            (it) => `
            <a href="${it.route}" class="nav-item ${activeRoute === it.id ? 'active' : ''}" data-nav="${it.id}">
              ${icon(it.ic)}
              <span>${it.label}</span>
              ${it.badge ? `<span class="nav-badge" title="Số câu cần ôn lại">${it.badge}</span>` : ''}
            </a>`
          )
          .join('')}
      </div>

      <div class="sidebar-footer">
        <div class="sidebar-meta">
          <strong>Lưu tiến độ cục bộ</strong>
          <span>Tự động lưu trên trình duyệt. Hãy xuất file sao lưu nếu chuyển giữa laptop và điện thoại.</span>
        </div>
        ${renderThemeSwitcher(st.theme)}
      </div>
    </aside>
  `;
}

export function renderMobileTopbar() {
  const st = getState();
  return `
    <header class="mobile-topbar">
      <a href="#/" class="mobile-brand">
        <span class="brand-mark" style="width:32px;height:32px;border-radius:8px;">${icon('logo', 'icon-sm')}</span>
        <span>TMĐT Exam Studio</span>
      </a>
      ${renderThemeSwitcher(st.theme)}
    </header>
  `;
}

export function renderMobileNav(activeRoute) {
  const items = [
    { id: 'dashboard', route: '#/', label: 'Trang chủ', ic: 'home' },
    { id: 'exams-anchor', route: '#/exams', label: '20 Đề', ic: 'layers' },
    { id: 'practice', route: '#/progress', label: 'Luyện tập', ic: 'zap' },
    { id: 'bank', route: '#/bank', label: 'Ngân hàng', ic: 'search' },
    { id: 'settings', route: '#/settings', label: 'Cài đặt', ic: 'settings' },
  ];
  return `
    <nav class="mobile-nav" aria-label="Điều hướng di động">
      ${items
        .map(
          (it) => `
          <a href="${it.route}" class="mobile-nav-btn ${activeRoute === it.id ? 'active' : ''}">
            ${icon(it.ic)}
            <span>${it.label}</span>
          </a>`
        )
        .join('')}
    </nav>
  `;
}

export function renderExamCard(exam, userState) {
  const activeSession = userState.activeSessions?.[`fixed_${exam.id}`];
  const stats = getExamAttemptStats(exam.id);

  let statusBadge = '<span class="badge badge-neutral">Chưa làm</span>';
  let statusKey = 'unstarted';
  let actionLabel = 'Bắt đầu';
  let actionClass = 'btn-primary';
  let secondaryBtn = '';
  let scoreRow = '';

  if (activeSession) {
    const answered = Object.keys(activeSession.answers || {}).length;
    statusBadge = `<span class="badge badge-primary">Đang làm (${answered}/50)</span>`;
    statusKey = 'in-progress';
    actionLabel = 'Tiếp tục';
    actionClass = 'btn-primary';
    scoreRow = `
      <div class="exam-card-score">
        <span>Cập nhật gần nhất</span>
        <strong>${answered}/50 câu</strong>
      </div>
    `;
  } else if (stats.count > 0) {
    const bestPct = stats.best?.summary?.accuracyPercent ?? 0;
    const latestPct = stats.latest?.summary?.accuracyPercent ?? 0;
    statusBadge = `<span class="badge badge-success">${icon('check', 'icon-sm')} Hoàn thành</span>`;
    statusKey = 'completed';
    actionLabel = 'Làm lại';
    actionClass = 'btn-secondary';
    secondaryBtn = `<a href="#/results/${escapeHtml(stats.latest.id)}" class="btn btn-ghost btn-sm" title="Xem kết quả gần nhất">Xem lại</a>`;
    scoreRow = `
      <div class="exam-card-score">
        <div>
          <span>Cao nhất: <strong>${bestPct}%</strong></span>
          <div style="font-size:0.74rem;color:var(--text-muted)">Gần nhất: ${latestPct}% • ${stats.count} lượt</div>
        </div>
        <span style="font-size:0.74rem;color:var(--text-muted);text-align:right">${formatRelativeDate(stats.latest.finishedAt).split(',')[0]}</span>
      </div>
    `;
  } else {
    scoreRow = `
      <div class="exam-card-score" style="color:var(--text-muted)">
        <span>Bao phủ 10 chương</span>
        <strong>50 câu</strong>
      </div>
    `;
  }

  return `
    <article class="exam-card" data-exam-status="${statusKey}">
      <div>
        <div class="exam-card-top">
          <span class="exam-code">${escapeHtml(exam.code)}</span>
          ${statusBadge}
        </div>
        <h3 class="exam-card-title">${escapeHtml(exam.title)}</h3>
        <div class="exam-card-meta">50 câu${exam.unverifiedCount ? ` • ${exam.unverifiedCount} câu cần lưu ý` : ''}</div>
      </div>

      ${scoreRow}

      <div class="exam-card-actions">
        <a href="#/exam/${escapeHtml(exam.id)}" class="btn ${actionClass} btn-sm" data-start-exam="${escapeHtml(exam.id)}">${actionLabel}</a>
        ${secondaryBtn}
      </div>
    </article>
  `;
}

export function renderExplanationPanel(question) {
  const warningsHtml = (question.warnings || [])
    .map(
      (w) => `
      <div class="warning-box">
        ${icon('alertTriangle', 'icon-sm')}
        <div><strong>Lưu ý thẩm định:</strong> ${escapeHtml(w)}</div>
      </div>`
    )
    .join('');

  return `
    <div class="explanation-panel" aria-label="Giải thích đáp án">
      <h4 class="explanation-title">
        ${icon('bookOpen', 'icon-sm')}
        <span>Giải thích đáp án</span>
      </h4>
      <p class="explanation-body">${escapeHtml(question.explanation || 'Tài liệu gốc không kèm giải thích chi tiết thêm cho câu hỏi này.')}</p>
      ${warningsHtml}
      <div class="explanation-meta">
        <span><strong>Kiến thức:</strong> Chương ${question.chapter} — ${escapeHtml(question.chapterTitle)}</span>
        <span><strong>Mã câu:</strong> ${escapeHtml(question.id)}</span>
        ${question.source ? `<span><strong>Nguồn:</strong> ${escapeHtml(question.source)}</span>` : ''}
      </div>
    </div>
  `;
}

export function showToast(message, duration = 2600) {
  let container = document.getElementById('toast-container');
  if (!container) {
    container = document.createElement('div');
    container.id = 'toast-container';
    container.className = 'toast-container';
    container.setAttribute('aria-live', 'polite');
    document.body.appendChild(container);
  }
  const el = document.createElement('div');
  el.className = 'toast';
  el.innerHTML = `${icon('info', 'icon-sm')}<span>${escapeHtml(message)}</span>`;
  container.appendChild(el);
  setTimeout(() => {
    el.remove();
  }, duration);
}

export function showConfirmDialog({ title, message, confirmLabel = 'Xác nhận', cancelLabel = 'Hủy', danger = false }) {
  return new Promise((resolve) => {
    const backdrop = document.createElement('div');
    backdrop.className = 'modal-backdrop';
    backdrop.setAttribute('role', 'dialog');
    backdrop.setAttribute('aria-modal', 'true');
    backdrop.innerHTML = `
      <div class="modal-card">
        <h3>${escapeHtml(title)}</h3>
        <p>${escapeHtml(message)}</p>
        <div class="modal-actions">
          <button type="button" class="btn btn-secondary btn-sm" data-dialog-cancel>${escapeHtml(cancelLabel)}</button>
          <button type="button" class="btn ${danger ? 'btn-danger' : 'btn-primary'} btn-sm" data-dialog-ok>${escapeHtml(confirmLabel)}</button>
        </div>
      </div>
    `;
    const cleanup = (val) => {
      backdrop.remove();
      document.removeEventListener('keydown', onKey);
      resolve(val);
    };
    const onKey = (e) => {
      if (e.key === 'Escape') cleanup(false);
    };
    document.addEventListener('keydown', onKey);
    backdrop.addEventListener('click', (e) => {
      if (e.target === backdrop) cleanup(false);
    });
    backdrop.querySelector('[data-dialog-cancel]').addEventListener('click', () => cleanup(false));
    backdrop.querySelector('[data-dialog-ok]').addEventListener('click', () => cleanup(true));
    document.body.appendChild(backdrop);
    backdrop.querySelector('[data-dialog-ok]').focus();
  });
}
