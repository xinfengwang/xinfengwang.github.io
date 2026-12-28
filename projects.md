---
layout: section
banner: photo
heading: Projects
deck: GitHub 项目集
title: 项目
permalink: /projects/
description: "王新峰的 GitHub 公开项目，涵盖交互原型、三维场景、科研工具与智能体应用。收录项目介绍、在线示例、演示视频和技术文档。"
---
<div class="wide-page projects-page">
  <nav class="project-index" aria-label="跳到项目">
    {% for project in site.data.projects %}
    <a href="#{{ project.id }}">{{ project.short }}</a>
    {% endfor %}
    <a href="{{ site.profile.github }}?tab=repositories" target="_blank" rel="noreferrer">GitHub ↗</a>
  </nav>

  {% for project in site.data.projects %}
  {% assign repo = site.profile.github | append: '/' | append: project.repo %}
  {% if project.id == 'comfort-system' %}<div id="more-projects"></div>{% endif %}
  <article class="project-showcase" id="{{ project.id }}">
    <div class="project-copy">
      <span class="project-kicker">{{ project.group }} · {{ project.status }}</span>
      <h2><a href="{{ repo }}" target="_blank" rel="noreferrer">{{ project.name }}</a></h2>
      <p>{{ project.summary }}</p>
      <p>{{ project.story }}</p>
      <div class="project-actions">
        {% for link in project.links %}
        <a href="{{ link.url }}" target="_blank" rel="noreferrer">{{ link.label }} ↗</a>
        {% endfor %}
        <a href="{{ repo }}" target="_blank" rel="noreferrer" aria-label="{{ project.name }} 的 GitHub 仓库">GitHub ↗</a>
      </div>
      {% if project.detail %}
      <details>
        <summary>{{ project.detail }}</summary>
        <p>{{ project.note }}</p>
        {% for source in project.sources %}
        <a href="{{ repo }}/blob/main/{{ source.path }}" target="_blank" rel="noreferrer">{{ source.label }} ↗</a>
        {% endfor %}
      </details>
      {% endif %}
      {% if project.related %}<p class="project-lesson"><a class="text-link" href="{{ project.related | relative_url }}">{{ project.lesson }} →</a></p>{% endif %}
    </div>
    <figure>
      {% assign preview = '/assets/img/projects/' | append: project.image | relative_url %}
      {% if project.comparison %}
      <table class="project-comparison" aria-label="{{ project.name }}功能对照">
        <thead><tr>{% for heading in project.comparison.headings %}<th scope="col">{{ heading }}</th>{% endfor %}</tr></thead>
        <tbody>
          {% for row in project.comparison.rows %}
          <tr><th scope="row">{{ row[0] }}</th><td>{{ row[1] }}</td><td>{{ row[2] }}</td></tr>
          {% endfor %}
        </tbody>
      </table>
      {% elsif project.video %}
      <video controls playsinline preload="none" width="{{ project.width }}" height="{{ project.height }}" poster="{{ preview }}" aria-label="{{ project.name }} 演示" src="{{ '/assets/video/' | append: project.video | relative_url }}"></video>
      <figcaption>{{ project.caption }}</figcaption>
      {% else %}
      <a href="{{ project.links.first.url }}" target="_blank" rel="noreferrer" aria-label="{{ project.name }} · {{ project.links.first.label }}">
        <img decoding="async" src="{{ preview }}" width="{{ project.width }}" height="{{ project.height }}" alt="{{ project.alt }}" {% unless forloop.first %}loading="lazy"{% endunless %}>
      </a>
      {% endif %}
    </figure>
  </article>
  {% endfor %}

</div>
