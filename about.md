---
layout: default
title: 소개
permalink: /about/
---

{% assign p = site.data.profile %}


<div class="about-layout">
  <header class="sheet">
    <div class="avatar-grid"><img class="about-avatar" src="{{ '/assets/pixel/traveler.png' | relative_url }}" alt=""></div>
    <div class="sheet-info">
      <div class="role">SECURITY RESEARCHER &amp; EDUCATOR</div>
      <h1>{{ p.real_name }} <span>@{{ p.name }}</span></h1>
      <p>{{ p.role }}</p>
    </div>
  </header>
  <p class="bio"><b>*</b> {{ p.bio }}</p>
  <section>
    <h2 class="section-header">{% include icon.html id="folder" %} 경력 및 소속</h2>
    {% for job in p.career %}
      <div class="career">
        {% include icon.html id=job.icon %}
        <div>{{ job.title }} {% if job.status %}<small{% if job.status == '현직' %} class="active"{% endif %}>{{ job.status }}</small>{% endif %}</div>
        <span>{{ job.org }}</span>
      </div>
    {% endfor %}
  </section>
  <section>
    <h2 class="section-header">{% include icon.html id="star" %} 수상 및 활동</h2>
    {% for award in p.awards %}
      <div class="career">
        {% include icon.html id="star" %}
        <div>{{ award.title }} <strong>{{ award.result }}</strong></div>
        <span>{{ award.org }}</span>
      </div>
    {% endfor %}
  </section>

  {% if p.skills.size > 0 %}
  <div class="section-header" style="margin-top:2rem;">
    <span class="section-label">기술</span>
    <div class="section-line"></div>
  </div>

  {% for g in p.skills %}
    <div class="skill-group">
      <div class="skill-group-name">// {{ g.group }}</div>
      <div class="skill-list" style="margin-bottom:0;">
        {% for s in g.items %}<span class="skill-tag">{{ s }}</span>{% endfor %}
      </div>
    </div>
  {% endfor %}
  {% endif %}

  <div class="section-header" style="margin-top:2.5rem;">
    <span class="section-label">카테고리</span>
    <div class="section-line"></div>
  </div>

  <div class="categories-grid">
    {% for c in site.data.categories %}
      <a href="{{ '/category/' | append: c.slug | append: '/' | relative_url }}" class="cat-card" data-color="{{ c.color }}">
        {% include icon.html id=c.slug %}
        <div class="cat-name">{{ c.name }}</div>
        <div class="cat-count">{{ site.posts | where: "category", c.key | size }} posts</div>
      </a>
    {% endfor %}
  </div>

  <div class="section-header">
    <span class="section-label">링크</span>
    <div class="section-line"></div>
  </div>

  <div class="link-list">
    {% for l in p.links %}
      <a href="{{ l.url | relative_url }}" class="btn-neon"{% if l.url contains '://' %} target="_blank" rel="noopener"{% endif %}>{{ l.name }} ↗</a>
    {% endfor %}
  </div>

</div>
