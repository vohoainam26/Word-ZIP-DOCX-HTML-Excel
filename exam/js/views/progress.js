/**
 * TMĐT Exam Studio — Practice Modes & Study Progress View
 */
import { icon } from '../icons.js';
import { computeStudyProgress, buildPracticeQuestions, formatDuration, formatRelativeDate } from '../engine.js';
import { getState } from '../storage.js';
import { escapeHtml } from '../components.js';

export function renderProgress(root, { bank }) {
  const userState = getState();
  const progress = computeStudyProgress(bank, userState);
  const highErrorCount = buildPracticeQuestions('high-error', bank, userState).length;
  const attempts = userState.attempts || [];

  root.innerHTML = `
    <div class="page-container">
      <div class="section-head">
        <div>
          <h1 style="margin:0;font-size:1.45rem">Luyện tập thông minh & Tiến độ</h1>
          <p class="section-sub">Tập trung vào lỗ hổng kiến thức, câu hay sai, câu đã đánh dấu và ôn theo từng chương</p>
        </div>
      </div>

      <section aria-labelledby="practice-modes-title">
        <h2 class="section-title" id="practice-modes-title" style="margin-bottom:var(--sp-3)">Chế độ luyện tập chuyên sâu</h2>
        <div class="practice-grid">
          <article class="practice-card">
            <div>
              <div class="exam-card-top">
                <span class="badge badge-primary">50 câu</span>
                ${icon('zap')}
              </div>
              <h3 class="exam-card-title">Đề ngẫu nhiên 50 câu</h3>
              <p class="exam-card-meta">Trộn ngẫu nhiên 50 câu không lặp lại từ toàn bộ ngân hàng ${progress.totalUnique} câu.</p>
            </div>
            <a href="#/practice/random?retake=1" class="btn btn-primary btn-sm">Tạo đề ngẫu nhiên</a>
          </article>

          <article class="practice-card">
            <div>
              <div class="exam-card-top">
                <span class="badge ${progress.wrongActiveCount > 0 ? 'badge-error' : 'badge-success'}">${progress.wrongActiveCount} câu</span>
                ${icon('rotateCcw')}
              </div>
              <h3 class="exam-card-title">Ôn tập câu từng trả lời sai</h3>
              <p class="exam-card-meta">Ưu tiên những câu trả lời sai nhiều lần để chuyển thành kiến thức thành thạo.</p>
            </div>
            <a href="#/practice/wrong?retake=1" class="btn ${progress.wrongActiveCount > 0 ? 'btn-primary' : 'btn-secondary'} btn-sm">
              ${progress.wrongActiveCount > 0 ? `Ôn ngay (${progress.wrongActiveCount} câu)` : 'Không có câu sai'}
            </a>
          </article>

          <article class="practice-card">
            <div>
              <div class="exam-card-top">
                <span class="badge badge-warning">${progress.bookmarkedCount} câu</span>
                ${icon('bookmarkFilled')}
              </div>
              <h3 class="exam-card-title">Ôn tập câu đã đánh dấu</h3>
              <p class="exam-card-meta">Làm lại toàn bộ danh sách câu hỏi quan trọng hoặc câu khó mà bạn đã gắn cờ.</p>
            </div>
            <a href="#/practice/bookmarked?retake=1" class="btn btn-secondary btn-sm">
              ${progress.bookmarkedCount > 0 ? `Ôn tập (${progress.bookmarkedCount} câu)` : 'Chưa có câu đánh dấu'}
            </a>
          </article>

          <article class="practice-card">
            <div>
              <div class="exam-card-top">
                <span class="badge badge-neutral">${progress.unseenCount} câu</span>
                ${icon('eye')}
              </div>
              <h3 class="exam-card-title">Luyện câu chưa từng làm</h3>
              <p class="exam-card-meta">Mở rộng độ phủ ngân hàng với những câu bạn chưa từng tiếp cận trước đây.</p>
            </div>
            <a href="#/practice/unseen?retake=1" class="btn btn-secondary btn-sm">
              ${progress.unseenCount > 0 ? `Học câu mới (${progress.unseenCount})` : 'Đã gặp 100% câu'}
            </a>
          </article>

          <article class="practice-card">
            <div>
              <div class="exam-card-top">
                <span class="badge badge-warning">${highErrorCount} câu</span>
                ${icon('alertTriangle')}
              </div>
              <h3 class="exam-card-title">Câu có tỷ lệ sai cao</h3>
              <p class="exam-card-meta">Sắp xếp từ những câu bạn từng làm sai nhiều lần nhất để củng cố trí nhớ dài hạn.</p>
            </div>
            <a href="#/practice/high-error?retake=1" class="btn btn-secondary btn-sm">
              ${highErrorCount > 0 ? `Luyện ngay (${highErrorCount} câu)` : 'Chưa ghi nhận lỗi'}
            </a>
          </article>
        </div>
      </section>

      <section class="card card-pad" style="margin-bottom:var(--sp-6)" aria-labelledby="chapter-practice-title">
        <div class="section-head">
          <div>
            <h2 class="section-title" id="chapter-practice-title">Ôn tập theo từng chương (10 chương)</h2>
            <p class="section-sub">Theo dõi độ phủ và độ chính xác chi tiết từng chuyên đề</p>
          </div>
        </div>
        <div class="chapter-practice-grid">
          ${progress.chapterStats
            .map((ch) => {
              const cov = Math.round((ch.encountered / ch.total) * 100);
              return `
                <div style="padding:var(--sp-4);border:1px solid var(--border);border-radius:var(--radius-md);background:var(--bg-subtle);display:flex;flex-direction:column;gap:var(--sp-3)">
                  <div style="display:flex;justify-content:space-between;align-items:flex-start;gap:var(--sp-2)">
                    <div>
                      <strong style="font-size:0.95rem">Chương ${ch.id}: ${escapeHtml(ch.title)}</strong>
                      <div style="font-size:0.8rem;color:var(--text-muted);margin-top:2px">
                        Đã gặp ${ch.encountered}/${ch.total} câu (${cov}%) • Chính xác: ${ch.accuracy !== null ? `${ch.accuracy}%` : 'Chưa có'}
                      </div>
                    </div>
                    <a href="#/practice/chapter/${ch.id}?retake=1" class="btn btn-secondary btn-sm">Luyện (${ch.total})</a>
                  </div>
                  <div class="progress-track">
                    <div class="progress-fill ${ch.accuracy >= 80 ? 'success' : ''}" style="width:${cov}%"></div>
                  </div>
                </div>`;
            })
            .join('')}
        </div>
      </section>

      <section class="card card-pad" aria-labelledby="all-attempts-title">
        <div class="section-head">
          <div>
            <h2 class="section-title" id="all-attempts-title">Lịch sử các lần làm bài (${attempts.length})</h2>
            <p class="section-sub">Tất cả bài thi và bài luyện tập đã hoàn thành</p>
          </div>
        </div>
        ${
          attempts.length
            ? `<div class="history-table-wrap">
                 <table class="history-table">
                   <thead>
                     <tr>
                       <th>Bài làm</th>
                       <th>Thời gian nộp</th>
                       <th>Kết quả</th>
                       <th>Thời lượng</th>
                       <th></th>
                     </tr>
                   </thead>
                   <tbody>
                     ${attempts
                       .slice(0, 30)
                       .map(
                         (a) => `
                         <tr>
                           <td><strong>${escapeHtml(a.title)}</strong></td>
                           <td>${escapeHtml(formatRelativeDate(a.finishedAt))}</td>
                           <td><strong>${a.summary?.accuracyPercent ?? 0}%</strong> (${a.summary?.correctCount}/${a.summary?.verifiedTotal})</td>
                           <td>${formatDuration(a.durationSec)}</td>
                           <td><a href="#/results/${escapeHtml(a.id)}" class="btn btn-ghost btn-sm">Xem chi tiết</a></td>
                         </tr>`
                       )
                       .join('')}
                   </tbody>
                 </table>
               </div>`
            : `<div class="empty-state" style="border:0;padding:var(--sp-6) 0">
                 <p>Bạn chưa hoàn thành bài thi nào. Hãy bắt đầu <a href="#/exam/DE_01" style="color:var(--primary);font-weight:700">Đề 01</a> để ghi nhận kết quả đầu tiên.</p>
               </div>`
        }
      </section>
    </div>
  `;
}
