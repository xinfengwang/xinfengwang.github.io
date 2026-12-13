---
layout: section
banner: photo
heading: Projects
deck: GitHub 项目集
title: 项目
permalink: /projects/
description: "王新峰的 GitHub 公开项目，涵盖交互原型、三维场景、科研工具与智能体应用。收录项目介绍、在线示例、演示视频和技术文档。"
---
{% assign featured = site.data.projects | where: "featured", true %}
{% assign others = site.data.projects | where: "featured", false %}
<div class="wide-page projects-page">
  <nav class="project-index" aria-label="跳到项目">
    {% for project in featured %}
    <a href="#{{ project.id }}">{{ project.short }}</a>
    {% endfor %}
    <a href="#more-projects">更多项目</a>
    <a href="{{ site.profile.github }}?tab=repositories" target="_blank" rel="noreferrer">GitHub ↗</a>
  </nav>

  {% for project in featured %}
  {% assign repo = site.profile.github | append: '/' | append: project.repo %}
  {% assign preview = '/assets/img/projects/' | append: project.image | relative_url %}
  <article class="project-showcase" id="{{ project.id }}">
    <div class="project-copy">
      <span class="project-kicker">{{ project.group }}</span>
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
    </div>
    <figure>
      {% if project.video %}
      <video controls playsinline preload="none" width="{{ project.width }}" height="{{ project.height }}" poster="{{ preview }}" aria-label="{{ project.name }} 演示" src="{{ '/assets/video/' | append: project.video | relative_url }}"></video>
      <figcaption>{{ project.caption }}</figcaption>
      {% else %}
      <a href="{{ project.links.first.url }}" target="_blank" rel="noreferrer" aria-label="{{ project.name }} · {{ project.links.first.label }}">
        <img src="{{ preview }}" width="{{ project.width }}" height="{{ project.height }}" alt="{{ project.alt }}" {% unless forloop.first %}loading="lazy"{% endunless %}>
      </a>
      {% endif %}
    </figure>
  </article>
  {% endfor %}

  <section id="more-projects">
    <h2>其他项目与学习笔记</h2>
    {% for project in others %}
    <article class="project-directory-row" id="{{ project.id }}">
      <h3><a href="{{ site.profile.github }}/{{ project.repo }}" target="_blank" rel="noreferrer">{{ project.name }} ↗</a></h3>
      <p>{{ project.summary }}</p>
    </article>
    {% endfor %}
  </section>
</div>
