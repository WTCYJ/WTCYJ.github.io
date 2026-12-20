---
layout: default
title: 전체 글
permalink: /posts/
---
<section class="archive">
  <h1>{% include icon.html id="book" %} 전체 글 <small id="result-count" aria-live="polite">{{ site.posts | size }}</small></h1>
  <div class="search-box">
    {% include icon.html id="search" %}
    <input type="search" id="q" placeholder="제목 · 카테고리 · 태그 · 요약 검색" aria-label="글 검색" autocomplete="off">
    <button type="button" id="q-clear" aria-label="검색어 지우기" hidden>✕</button>
  </div>
  <div class="filter-bar">
    <button type="button" class="filter-btn" data-filter="all" aria-pressed="true">전체</button>
    {% for c in site.data.categories %}
      <button type="button" class="filter-btn" data-filter="{{ c.key }}" aria-pressed="false">{{ c.name }}</button>
    {% endfor %}
  </div>
  <div id="posts-container">
    {% for entry in site.posts %}{% include row.html entry=entry search=true %}{% endfor %}
  </div>
  <p id="no-match" hidden>검색 결과가 없습니다. 다른 검색어나 카테고리를 선택해 보세요.</p>
</section>

<script>
(function () {
  const items = [...document.querySelectorAll('#posts-container .row')];
  const input = document.getElementById('q');
  const clear = document.getElementById('q-clear');
  const count = document.getElementById('result-count');
  let category = 'all';

  function apply() {
    const terms = input.value.trim().toLowerCase().split(/\s+/).filter(Boolean);
    let shown = 0;

    for (const item of items) {
      const hay = item.dataset.search || '';
      const match = (category === 'all' || item.dataset.category === category)
                 && terms.every(t => hay.includes(t));
      item.hidden = !match;
      if (match) shown++;
    }

    count.textContent = shown;
    document.getElementById('no-match').hidden = shown > 0;
    clear.hidden = input.value === '';
  }

  input.addEventListener('input', apply);
  clear.addEventListener('click', () => { input.value = ''; input.focus(); apply(); });

  document.querySelector('.filter-bar').addEventListener('click', e => {
    const btn = e.target.closest('.filter-btn');
    if (!btn) return;
    category = btn.dataset.filter;
    document.querySelectorAll('.filter-btn').forEach(b => b.setAttribute('aria-pressed', String(b === btn)));
    apply();
  });

  // 외부 검색 링크의 ?q= 값도 지원합니다.
  const q = new URLSearchParams(location.search).get('q');
  if (q) { input.value = q; }
  window.addEventListener("pageshow", apply);
  apply();
})();
</script>
