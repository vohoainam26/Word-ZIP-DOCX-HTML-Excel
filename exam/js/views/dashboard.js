/**
 * TMĐT Exam Studio — Dashboard View
 */
import { icon } from '../icons.js';
import { computeStudyProgress, formatDuration } from '../engine.js';
import { getState } from '../storage.js';
import { renderExamCard, escapeHtml } from '../components.js';

export function renderDashboard(root, { bank, scrollToExams = false }) {
  const userState = getState();
  const progress = computeStudyProgress(bank, userState);

  // Determine primary CTA target ("Tiếp tục ôn tập")
  let primaryCtaHref = '#/exam/DE_01';
  let primaryCtaLabel = 'Bắt đầu Đề 01';
  if (progress.activeSession) {
    if (progress.activeSession.kind === 'fixed-exam') {
      primaryCtaHref = `#/exam/${progress.activeSession.examId}`;
      primaryCtaLabel = 'Tiếp tục ôn tập';
    } else {
      primaryCtaHref = `#/practice/${progress.activeSession.practiceMode || 'random'}${progress.activeSession.practiceParam ? '/' + progress.activeSession.practiceParam : ''}`;
      primaryCtaLabel = 'Tiếp tục bài luyện tập';
    }
  } else {
    const nextUnfinished = bank.exams.find((e) => !progress.completedExamIds.has(e.id));
    if (nextUnfinished) {
      primaryCtaHref = `#/exam/${nextUnfinished.id}`;
      primaryCtaLabel = nextUnfinished.id === 'DE_01' ? 'Tiếp tục ôn tập' : `Tiếp tục với ${nextUnfinished.code}`;
    } else {
      primaryCtaHref = '#/practice/random';
      primaryCtaLabel = 'Luyện đề ngẫu nhiên';
    }
  }

  const resumeBannerHtml = progress.activeSession
    ? `
      <div class="resume-banner">
        <div class="resume-info">
          <strong>Đang làm dở: ${escapeHtml(progress.activeSession.title)}</strong>
          <span>Đã trả lời ${Object.keys(progress.activeSession.answers || {}).length}/${progress.activeSession.questionIds.length} câu • Đang ở câu ${(progress.activeSession.currentIndex || 0) + 1}</span>
        </div>
        <a href="${escapeHtml(primaryCtaHref)}" class="btn btn-primary btn-sm">
          <span>Làm tiếp ngay</span>
          ${icon('arrowRight', 'icon-sm')}
        </a>
      </div>`
    : '';

  root.innerHTML = `
    <div class="page-container">
      <section class="hero-banner" aria-labelledby="hero-heading">
        <div>
          <div class="hero-eyebrow">
            ${icon('award', 'icon-sm')}
            <span>Ngân hàng 306 câu chuẩn hóa • 20 đề bao phủ 100%</span>
          </div>
          <h1 class="hero-title" id="hero-heading">Sẵn sàng chinh phục kỳ thi?</h1>
          <p class="hero-desc">
            Ôn luyện toàn diện 10 chương Quản trị tác nghiệp Thương mại điện tử với phản hồi đáp án tức thì, giải thích chi tiết và theo dõi tiến độ thông minh.
          </p>
        </div>
        <div class="hero-actions">
          <a href="${escapeHtml(primaryCtaHref)}" class="btn btn-primary btn-lg">
            ${icon('zap')}
            <span>${escapeHtml(primaryCtaLabel)}</span>
          </a>
          <a href="#/practice/random" class="btn btn-secondary btn-lg">
            ${icon('layers')}
            <span>Đề ngẫu nhiên 50 câu</span>
          </a>
        </div>
      </section>

      ${resumeBannerHtml}

      <section class="stats-grid" aria-label="Thống kê học tập">
        <div class="stat-card">
          <div>
            <div class="stat-label">Tổng câu ngân hàng</div>
            <div class="stat-value">${progress.totalUnique}</div>
            <div class="stat-sub">Gộp từ 430 câu, loại 124 câu trùng</div>
          </div>
          <div class="stat-icon">${icon('bookOpen')}</div>
        </div>

        <div class="stat-card">
          <div>
            <div class="stat-label">Số đề đã hoàn thành</div>
            <div class="stat-value">${progress.completedExamsCount}<span style="font-size:0.95rem;font-weight:600;color:var(--text-muted)"> / ${bank.exams.length}</span></div>
            <div class="stat-sub">Mỗi đề chuẩn 50 câu</div>
          </div>
          <div class="stat-icon">${icon('layers')}</div>
        </div>

        <div class="stat-card">
          <div>
            <div class="stat-label">Tỷ lệ trả lời đúng</div>
            <div class="stat-value">${progress.overallAccuracy !== null ? `${progress.overallAccuracy}%` : '—'}</div>
            <div class="stat-sub">Tính trên các câu đã chấm điểm</div>
          </div>
          <div class="stat-icon" style="color:var(--success);background:var(--success-soft)">${icon('checkCircle')}</div>
        </div>

        <div class="stat-card">
          <div>
            <div class="stat-label">Tổng số câu đã học</div>
            <div class="stat-value">${progress.encounteredCount}</div>
            <div class="stat-sub">${progress.masteredCount} câu làm đúng gần nhất</div>
          </div>
          <div class="stat-icon">${icon('chart')}</div>
        </div>

        <div class="stat-card">
          <div>
            <div class="stat-label">Số câu chưa từng học</div>
            <div class="stat-value">${progress.unseenCount}</div>
            <div class="stat-sub"><a href="#/practice/unseen" style="color:var(--primary);font-weight:600">Luyện câu mới ngay</a></div>
          </div>
          <div class="stat-icon">${icon('eye')}</div>
        </div>

        <div class="stat-card">
          <div>
            <div class="stat-label">Chuỗi ngày học tập</div>
            <div class="stat-value">${progress.streakDays} <span style="font-size:0.95rem;font-weight:600;color:var(--text-muted)">ngày</span></div>
            <div class="stat-sub">Tổng thời gian: ${formatDuration(progress.totalStudySeconds)}</div>
          </div>
          <div class="stat-icon" style="color:var(--warning);background:var(--warning-soft)">${icon('flame')}</div>
        </div>
      </section>

      <section class="dashboard-analytics" aria-label="Phân tích tiến độ">
        <div class="card card-pad">
          <div class="section-head">
            <div>
              <h2 class="section-title">Tiến độ theo 10 chương</h2>
              <p class="section-sub">Tỷ lệ câu đã tiếp cận và độ chính xác từng chương</p>
            </div>
            <a href="#/progress" class="btn btn-ghost btn-sm">Chi tiết</a>
          </div>
          <div class="chapter-bars">
            ${progress.chapterStats
              .map((ch) => {
                const covPct = Math.round((ch.encountered / ch.total) * 100);
                const accText = ch.accuracy !== null ? `${ch.accuracy}% đúng` : `${ch.encountered}/${ch.total}`;
                return `
                  <div class="chapter-bar-row">
                    <div class="chapter-bar-name" title="Chương ${ch.id}: ${escapeHtml(ch.title)}">Ch ${ch.id}. ${escapeHtml(ch.title)}</div>
                    <div class="progress-track" aria-label="Chương ${ch.id}: ${covPct}%">
                      <div class="progress-fill ${ch.accuracy >= 80 ? 'success' : ''}" style="width:${covPct}%"></div>
                    </div>
                    <div class="chapter-bar-stat">${accText}</div>
                  </div>`;
              })
              .join('')}
          </div>
        </div>

        <div class="card card-pad" style="display:flex;flex-direction:column;justify-content:space-between;gap:var(--sp-4)">
          <div>
            <div class="section-head">
              <div>
                <h2 class="section-title">Gợi ý ôn tập thông minh</h2>
                <p class="section-sub">Dựa trên kết quả thực tế của bạn</p>
              </div>
            </div>
            <div class="insights-list">
              ${progress.insights
                .map(
                  (ins) => `
                  <div class="insight-item ${ins.type === 'warn' ? 'warn' : ''}">
                    ${icon(ins.type === 'warn' ? 'alertTriangle' : ins.type === 'success' ? 'checkCircle' : 'info', 'icon-sm')}
                    <div style="flex:1">
                      <div>${escapeHtml(ins.text)}</div>
                      ${ins.actionRoute ? `<a href="${escapeHtml(ins.actionRoute)}" style="display:inline-block;margin-top:6px;color:var(--primary);font-weight:700;font-size:0.84rem">${escapeHtml(ins.actionLabel)} →</a>` : ''}
                    </div>
                  </div>`
                )
                .join('')}
            </div>
          </div>

          <div style="padding-top:var(--sp-3);border-top:1px solid var(--border);display:flex;flex-wrap:wrap;gap:var(--sp-2)">
            <a href="#/practice/wrong" class="btn btn-secondary btn-sm" style="flex:1">
              ${icon('rotateCcw', 'icon-sm')}
              <span>Ôn câu sai (${progress.wrongActiveCount})</span>
            </a>
            <a href="#/practice/bookmarked" class="btn btn-secondary btn-sm" style="flex:1">
              ${icon('bookmark', 'icon-sm')}
              <span>Đã đánh dấu (${progress.bookmarkedCount})</span>
            </a>
          </div>
        </div>
      </section>

      <section id="exams-list-section" aria-labelledby="exams-section-title">
        <div class="section-head">
          <div>
            <h2 class="section-title" id="exams-section-title">Hệ thống 20 đề thi mẫu (50 câu / đề)</h2>
            <p class="section-sub">Bao phủ 100% toàn bộ 306 câu hỏi không trùng lặp</p>
          </div>
          <div class="filter-pills" role="group" aria-label="Lọc trạng thái đề">
            <button type="button" class="filter-pill active" data-filter="all">Tất cả (20)</button>
            <button type="button" class="filter-pill" data-filter="unstarted">Chưa làm</button>
            <button type="button" class="filter-pill" data-filter="in-progress">Đang làm</button>
            <button type="button" class="filter-pill" data-filter="completed">Hoàn thành</button>
          </div>
        </div>

        <div class="exam-grid" id="dashboard-exam-grid">
          ${bank.exams.map((ex) => renderExamCard(ex, userState)).join('')}
        </div>
      </section>
    </div>
  `;

  // Bind exam filter pills
  const filterButtons = root.querySelectorAll('.filter-pill');
  const cards = root.querySelectorAll('#dashboard-exam-grid .exam-card');
  filterButtons.forEach((btn) => {
    btn.addEventListener('click', () => {
      const f = btn.dataset.filter;
      filterButtons.forEach((b) => b.classList.toggle('active', b === btn));
      cards.forEach((card) => {
        const match = f === 'all' || card.dataset.examStatus === f;
        card.hidden = !match;
      });
    });
  });

  if (scrollToExams) {
    requestAnimationFrame(() => {
      document.getElementById('exams-list-section')?.scrollIntoView({ behavior: 'smooth' });
    });
  }
}
