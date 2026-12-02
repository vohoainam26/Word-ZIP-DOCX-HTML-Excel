/**
 * TMĐT Exam Studio — Application Entry & Lifecycle Controller
 */
import { initStorage, getState, applyTheme } from './storage.js';
import { computeStudyProgress } from './engine.js';
import { parseRoute, navigate } from './router.js';
import {
  renderSidebar,
  renderMobileTopbar,
  renderMobileNav,
  bindThemeSwitchers,
} from './components.js';
import { icon } from './icons.js';

let bankData = null;
let activeCleanup = null;

function renderLoadingShell(container) {
  container.innerHTML = `
    <div class="page-container" style="max-width:980px">
      <div class="skeleton" style="height:120px;margin-bottom:20px;border-radius:16px"></div>
      <div class="stats-grid" style="margin-bottom:20px">
        <div class="skeleton" style="height:96px;border-radius:12px"></div>
        <div class="skeleton" style="height:96px;border-radius:12px"></div>
        <div class="skeleton" style="height:96px;border-radius:12px"></div>
      </div>
      <div class="skeleton" style="height:280px;border-radius:16px"></div>
    </div>
  `;
}

async function renderCurrentRoute() {
  const appEl = document.getElementById('app');
  if (!appEl || !bankData) return;

  if (typeof activeCleanup === 'function') {
    try {
      activeCleanup();
    } catch {
      // ignore cleanup failures
    }
    activeCleanup = null;
  }

  const route = parseRoute(window.location.hash);

  if (route.focusMode) {
    appEl.innerHTML = `<div class="app-shell focus-mode" id="shell-root"><div id="view-slot" style="min-width:0"></div></div>`;
    const slot = document.getElementById('view-slot');
    const mod = await import('./views/exam-session.js?v=2');
    activeCleanup = mod.renderExamSession(slot, { bank: bankData, route, navigate });
    return;
  }

  const progress = computeStudyProgress(bankData, getState());
  appEl.innerHTML = `
    <div class="app-shell" id="shell-root">
      ${renderSidebar(route.navId, progress)}
      <div class="main-content">
        ${renderMobileTopbar()}
        <main id="view-slot"></main>
      </div>
      ${renderMobileNav(route.navId)}
    </div>
  `;

  bindThemeSwitchers(appEl, () => renderCurrentRoute());

  const slot = document.getElementById('view-slot');
  if (route.name === 'dashboard') {
    const mod = await import('./views/dashboard.js?v=2');
    mod.renderDashboard(slot, { bank: bankData, scrollToExams: route.scrollToExams });
  } else if (route.name === 'results') {
    const mod = await import('./views/results.js?v=2');
    mod.renderResults(slot, { bank: bankData, attemptId: route.attemptId });
  } else if (route.name === 'bank') {
    const mod = await import('./views/bank.js?v=2');
    mod.renderBank(slot, { bank: bankData });
  } else if (route.name === 'progress') {
    const mod = await import('./views/progress.js?v=2');
    mod.renderProgress(slot, { bank: bankData });
  } else if (route.name === 'settings') {
    const mod = await import('./views/settings.js?v=2');
    mod.renderSettings(slot, { bank: bankData, onRefreshShell: renderCurrentRoute });
  }

  window.scrollTo({ top: 0, behavior: 'auto' });
}

async function bootstrap() {
  const appEl = document.getElementById('app');
  renderLoadingShell(appEl);

  try {
    await initStorage();
    applyTheme(getState().theme);

    // Sync system theme updates live
    if (window.matchMedia) {
      window.matchMedia('(prefers-color-scheme: dark)').addEventListener('change', () => {
        if (getState().theme === 'system') applyTheme('system');
      });
    }

    const res = await fetch('data/bank.json', { cache: 'no-cache' });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    bankData = await res.json();

    window.addEventListener('hashchange', renderCurrentRoute);
    await renderCurrentRoute();

    if ('serviceWorker' in navigator) {
      navigator.serviceWorker.register('sw.js').catch(() => {});
    }
  } catch (err) {
    appEl.innerHTML = `
      <div class="page-container">
        <div class="empty-state">
          <div class="empty-state-icon">${icon('alertTriangle')}</div>
          <h3>Không tải được dữ liệu ngân hàng câu hỏi</h3>
          <p>${err?.message || 'Vui lòng kiểm tra kết nối mạng hoặc tải lại trang.'}</p>
          <button type="button" class="btn btn-primary" onclick="location.reload()">Tải lại trang</button>
        </div>
      </div>
    `;
  }
}

bootstrap();
