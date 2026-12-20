(() => {
  const key = 'monkey-patch-pixel-theme';
  function render(value) {
    const light = value === 'light';
    document.documentElement.dataset.theme = light ? 'light' : 'dark';
    document.querySelector('meta[name="theme-color"]').content = light ? '#faf8ff' : '#05040c';
    const toggle = document.getElementById('theme-toggle');
    if (toggle) toggle.setAttribute('aria-label', light ? '다크 모드로 전환' : '라이트 모드로 전환');
  }
  function restore() {
    try { render(localStorage.getItem(key)); } catch { render('dark'); }
  }
  restore();
  window.addEventListener('storage', restore);
  document.addEventListener('DOMContentLoaded', () => {
    restore();
    if (document.body.classList.contains('player-only')) return;
    document.getElementById('theme-toggle').addEventListener('click', () => {
      const next = document.documentElement.dataset.theme === 'light' ? 'dark' : 'light';
      render(next);
      try { localStorage.setItem(key, next); } catch {}
    });
    const search = document.querySelector('.tools .find');
    const input = document.getElementById('q');
    document.addEventListener('keydown', e => {
      if (e.key !== '/' || e.ctrlKey || e.metaKey || e.altKey || e.target.closest('input, textarea, [contenteditable], dialog')) return;
      e.preventDefault();
      if (input) input.focus();
      else location.href = search.href;
    });
    if (input && location.hash === '#q') input.focus({preventScroll:true});
  });
})();
