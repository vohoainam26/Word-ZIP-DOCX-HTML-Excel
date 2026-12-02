/**
 * TMĐT Exam Studio — Hash Router (subpath-agnostic across GitHub Pages, Vercel, and localhost)
 */

export function parseRoute(hashStr = window.location.hash) {
  const raw = String(hashStr || '#/').replace(/^#/, '');
  const [pathPart, queryPart] = raw.split('?');
  const params = new URLSearchParams(queryPart || '');
  const retake = params.get('retake') === '1';
  const segments = (pathPart || '/').split('/').filter(Boolean);

  if (segments.length === 0) {
    return { name: 'dashboard', navId: 'dashboard', scrollToExams: false };
  }
  if (segments[0] === 'exams') {
    return { name: 'dashboard', navId: 'exams-anchor', scrollToExams: true };
  }
  if (segments[0] === 'exam' && segments[1]) {
    return { name: 'exam', id: segments[1], retake, focusMode: true };
  }
  if (segments[0] === 'practice' && segments[1]) {
    return {
      name: 'practice',
      mode: segments[1],
      param: segments[2] || null,
      retake,
      focusMode: true,
    };
  }
  if (segments[0] === 'results' && segments[1]) {
    return { name: 'results', navId: 'dashboard', attemptId: segments[1] };
  }
  if (segments[0] === 'bank') {
    return { name: 'bank', navId: 'bank' };
  }
  if (segments[0] === 'progress') {
    return { name: 'progress', navId: 'practice' };
  }
  if (segments[0] === 'settings') {
    return { name: 'settings', navId: 'settings' };
  }

  return { name: 'dashboard', navId: 'dashboard', scrollToExams: false };
}

export function navigate(hashRoute) {
  if (window.location.hash === hashRoute) {
    window.dispatchEvent(new HashChangeEvent('hashchange'));
  } else {
    window.location.hash = hashRoute;
  }
}
