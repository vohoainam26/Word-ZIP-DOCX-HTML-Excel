/**
 * TMĐT Exam Studio — Settings, Backup & Data Audit View
 */
import { icon } from '../icons.js';
import {
  getState,
  exportProgressJson,
  importProgressJson,
  resetAllProgress,
} from '../storage.js';
import {
  escapeHtml,
  renderThemeSwitcher,
  bindThemeSwitchers,
  showToast,
  showConfirmDialog,
} from '../components.js';

export function renderSettings(root, { bank, onRefreshShell }) {
  const userState = getState();
  const meta = bank.metadata;

  root.innerHTML = `
    <div class="page-container">
      <div class="section-head">
        <div>
          <h1 style="margin:0;font-size:1.45rem">Sao lưu & Cài đặt</h1>
          <p class="section-sub">Quản lý giao diện, sao lưu dữ liệu giữa laptop và điện thoại, và báo cáo thẩm định ngân hàng câu hỏi</p>
        </div>
      </div>

      <div class="settings-grid">
        <section class="card card-pad">
          <h2 class="section-title" style="margin-bottom:var(--sp-2)">Giao diện & Trải nghiệm</h2>
          <p class="section-sub" style="margin-bottom:var(--sp-4)">Chọn chế độ sáng, tối hoặc tự động theo hệ điều hành</p>
          <div style="margin-bottom:var(--sp-5)">
            ${renderThemeSwitcher(userState.theme)}
          </div>

          <h3 style="font-size:0.95rem;margin:0 0 var(--sp-3)">Phím tắt trên máy tính (khi đang làm đề)</h3>
          <div style="display:grid;gap:8px;font-size:0.88rem;color:var(--text-secondary)">
            <div><span class="kbd">A</span> <span class="kbd">B</span> <span class="kbd">C</span> <span class="kbd">D</span> hoặc <span class="kbd">1</span>–<span class="kbd">4</span> — Chọn nhanh phương án trả lời</div>
            <div><span class="kbd">Enter</span> — Chuyển sang câu tiếp theo sau khi đã xem giải thích</div>
            <div><span class="kbd">←</span> / <span class="kbd">→</span> — Điều hướng lùi hoặc tiến giữa các câu</div>
            <div><span class="kbd">M</span> — Đánh dấu / bỏ đánh dấu câu hỏi cần học lại</div>
          </div>
        </section>

        <section class="card card-pad">
          <h2 class="section-title" style="margin-bottom:var(--sp-2)">Lưu trữ & Chuyển thiết bị</h2>
          <p class="section-sub" style="margin-bottom:var(--sp-4)">
            Ứng dụng đang chạy độc lập trên trình duyệt (IndexedDB). Tiến độ chỉ lưu trên thiết bị hiện tại; hãy xuất tệp JSON để sao lưu hoặc chuyển sang điện thoại/laptop khác.
          </p>

          <div style="display:flex;flex-direction:column;gap:var(--sp-3)">
            <button type="button" class="btn btn-primary" id="export-backup-btn">
              ${icon('download')}
              <span>Xuất tệp sao lưu tiến độ (.json)</span>
            </button>

            <label class="btn btn-secondary" for="import-backup-input" style="cursor:pointer">
              ${icon('upload')}
              <span>Khôi phục tiến độ từ tệp (.json)</span>
            </label>
            <input type="file" id="import-backup-input" accept=".json,application/json" hidden />

            <button type="button" class="btn btn-ghost" id="reset-progress-btn" style="color:var(--error);justify-content:flex-start;margin-top:var(--sp-2)">
              ${icon('rotateCcw', 'icon-sm')}
              <span>Xóa toàn bộ tiến độ học tập trên thiết bị này</span>
            </button>
          </div>
        </section>
      </div>

      <section class="card card-pad" style="margin-top:var(--sp-5)">
        <div class="section-head">
          <div>
            <h2 class="section-title">Báo cáo xử lý & loại trùng ngân hàng câu hỏi</h2>
            <p class="section-sub">Dữ liệu đã được trích xuất và thẩm định từ hai tài liệu Word gốc</p>
          </div>
          <span class="badge badge-success">Schema v${escapeHtml(bank.schemaVersion)}</span>
        </div>

        <div class="results-metrics-row" style="margin-top:0">
          <div class="mini-metric">
            <span>Đọc từ Bộ 280 (File A)</span>
            <strong>${meta.fileARead} câu</strong>
          </div>
          <div class="mini-metric">
            <span>Đọc từ Bộ 150 (File B)</span>
            <strong>${meta.fileBRead} câu</strong>
          </div>
          <div class="mini-metric">
            <span>Câu trùng đã loại</span>
            <strong>${meta.duplicatesRemoved} câu</strong>
          </div>
          <div class="mini-metric">
            <span>Tổng câu duy nhất</span>
            <strong style="color:var(--primary)">${meta.totalUnique} câu</strong>
          </div>
        </div>

        <div class="results-metrics-row">
          <div class="mini-metric">
            <span>Câu đã xác minh đáp án</span>
            <strong style="color:var(--success)">${meta.verifiedCount} câu</strong>
          </div>
          <div class="mini-metric">
            <span>Câu chưa xác minh</span>
            <strong style="color:var(--warning)">${meta.unverifiedCount} câu</strong>
          </div>
          <div class="mini-metric">
            <span>Đề thi 50 câu cố định</span>
            <strong>${meta.examCount} đề</strong>
          </div>
          <div class="mini-metric">
            <span>Độ bao phủ ngân hàng</span>
            <strong style="color:var(--success)">${meta.examStats?.coveragePercent}%</strong>
          </div>
        </div>
      </section>
    </div>
  `;

  bindThemeSwitchers(root, () => {
    if (onRefreshShell) onRefreshShell();
  });

  root.querySelector('#export-backup-btn')?.addEventListener('click', () => {
    const json = exportProgressJson();
    const blob = new Blob([json], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    const dateStamp = new Date().toISOString().slice(0, 10);
    a.href = url;
    a.download = `tmdt-exam-studio-backup-${dateStamp}.json`;
    a.click();
    URL.revokeObjectURL(url);
    showToast('Đã xuất tệp sao lưu tiến độ.');
  });

  root.querySelector('#import-backup-input')?.addEventListener('change', async (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const text = await file.text();
      importProgressJson(text);
      showToast('Khôi phục tiến độ thành công!');
      if (onRefreshShell) onRefreshShell();
      renderSettings(root, { bank, onRefreshShell });
    } catch (err) {
      showToast(`Lỗi khôi phục: ${err.message}`);
    } finally {
      e.target.value = '';
    }
  });

  root.querySelector('#reset-progress-btn')?.addEventListener('click', async () => {
    const ok = await showConfirmDialog({
      title: 'Xóa toàn bộ tiến độ?',
      message: 'Tất cả lịch sử làm bài, đánh dấu và thống kê chương trên thiết bị này sẽ bị xóa vĩnh viễn. Bạn nên xuất sao lưu trước nếu cần.',
      confirmLabel: 'Xóa dữ liệu',
      cancelLabel: 'Hủy',
      danger: true,
    });
    if (!ok) return;
    resetAllProgress();
    showToast('Đã đặt lại toàn bộ tiến độ học tập.');
    if (onRefreshShell) onRefreshShell();
    renderSettings(root, { bank, onRefreshShell });
  });
}
