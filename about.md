---
layout: section
banner: photo
heading: About
deck: 王新峰 · Wang Xinfeng
with_sidebar: true
title: 关于我
description: 王新峰，深圳大学电子信息工程硕士研究生，求职方向为 AI Agent 与大模型应用研发。曾在 vivo、道通科技和华为实习，参与手机助手、智能体执行引擎和研发助手的开发与评测。
permalink: /about/
---
<div class="narrow-page">
  <p class="lead">你好，我是王新峰，正在深圳大学攻读电子信息工程硕士学位，预计 2027 年 6 月毕业。我曾在 vivo、道通科技和华为实习，目前正在寻找 AI Agent 与大模型应用研发方向的工作。</p>

  <p class="about-jumps"><a class="text-link" href="#capabilities">代表项目</a>　<a class="text-link" href="{{ '/experience/' | relative_url }}">工程经历</a>　<a class="text-link" href="#contact">联系我</a></p>
  <h2>实习经历</h2>
  <div class="timeline">
    <div class="timeline-item"><div class="timeline-date">2026.07 — 2026.10</div><div><h3>华为 · AI 应用开发实习生</h3><p>参与研发助手的工作流设计与自动化评测。用状态机管理从需求分析到代码检视的各个阶段，自动检查每个阶段的交付成果，并支持失败重试和断点续传。</p></div></div>
    <div class="timeline-item"><div class="timeline-date">2026.05 — 2026.07</div><div><h3>道通科技 · AI Agent 平台实习生</h3><p>参与设计智能体执行引擎，由大模型生成结构化计划，执行器按计划调用工具。搭建了包含 200 多个用例的回归测试集，通过比对动作顺序和最终状态，区分规划错误与执行错误。</p></div></div>
    <div class="timeline-item"><div class="timeline-date">2026.02 — 2026.05</div><div><h3>vivo · GUI Agent 开发实习生</h3><p>参与构建覆盖 47 款应用的手机操作知识库，结合关键词和向量检索匹配操作路径。在 4,000 条测试指令中，正确操作路径进入前五个候选的比例为 92%。这个指标衡量路径检索，执行是否成功还要单独验证。</p></div></div>
  </div>

  <p><a class="button" href="{{ '/experience/' | relative_url }}">查看完整实习经历 →</a></p>

  <h2 id="capabilities">代表项目与工程实践</h2>
  <div class="capability-list">
    <article>
      <h3>GUI Agent · 手机操作知识库</h3>
      <p>用户的说法常常和界面上的按钮名称不同。我把应用的页面交互树拆成可检索的操作路径，用大模型生成自然语言指令，再按用户意图归类。公开的数据快照包含 5,285 个操作节点和 37,166 条基础指令。</p>
      <p><a href="{{ '/projects/#gui-knowledge' | relative_url }}">查看检索演示 →</a> · <a href="https://github.com/xinfengwang/vivo-gui-instruction-agent/blob/main/docs/knowledge-pipeline.md" target="_blank" rel="noreferrer">知识库构建流程 ↗</a></p>
    </article>
    <article>
      <h3>Smart Home · 多智能体空调控制</h3>
      <p>我用 LangGraph 编排智能家居的空调控制流程。在仿真中，房间有人时，系统先预测室温变化，再制定调节方案。无人时，系统跳过预测，直接制定节能方案。两种方案都要通过校验才能执行。</p>
      <p><a href="{{ '/projects/#smart-home' | relative_url }}">查看仿真演示 →</a> · <a href="https://github.com/xinfengwang/smart-home-multi-agent/blob/main/agent_engine/agents/supervisor.py" target="_blank" rel="noreferrer">调度源码 ↗</a></p>
    </article>
    <article>
      <h3>ReproLab · 科研结果复现</h3>
      <p>我把报告中的图表与生成它们的数据、代码和运行环境关联起来。重新运行分析时，ReproLab 先核对环境，再按类型和标题匹配两次生成的图表和表格，检查数值差异是否在允许的误差范围内。</p>
      <p><a href="{{ '/projects/#reprolab' | relative_url }}">查看科研工作台 →</a> · <a href="https://github.com/xinfengwang/reprolab/blob/main/backend/app/services/lineage/reproduce.py" target="_blank" rel="noreferrer">复现与比对源码 ↗</a></p>
    </article>
    <article>
      <h3>华为 · 研发助手的上下文管理</h3>
      <p>在华为实习期间，我参与设计了研发助手的两层上下文。工作区保存整个项目的业务规则和架构约束，代码库保存各个服务的设计文档和源码。助手修改某个服务时，会在项目通用规则的基础上加载该服务的资料。</p>
      <p><a href="{{ '/experience/' | relative_url }}">查看实习经历 →</a> · <a href="{{ '/agent-engineering/agent-loop/#memory' | relative_url }}">上下文管理文章 →</a></p>
    </article>
  </div>

  <h2>项目与写作</h2>
  <p>我把开发 Agent 时遇到的问题和设计取舍整理成了<a class="text-link" href="{{ '/agent-engineering/' | relative_url }}">《AI Agent 全栈开发》</a>系列。六篇文章从需求分析和架构设计写起，逐步讲到工具调用、知识检索、工作流编排、部署和上线后的评估。可以从<a class="text-link" href="{{ '/reading-guide/' | relative_url }}">阅读指南</a>里挑一个感兴趣的主题。</p>
  <p><a class="text-link" href="{{ '/projects/' | relative_url }}">浏览全部项目与演示 →</a> · <a class="text-link" href="{{ site.profile.github }}" target="_blank" rel="noreferrer">在 GitHub 查看源码 ↗</a></p>
  <p class="muted">文章中涉及实习的部分只讨论通用工程方法，不包含内部代码或数据。各项目的公开实现以对应仓库为准。</p>

  <h2>教育背景</h2>
  <div class="timeline">
    <div class="timeline-item"><div class="timeline-date">2024 — 2027</div><div><h3>深圳大学</h3><p>电子信息工程 · 硕士 · 2024.09—2027.06 · 专业排名 5/56（前 10%）</p></div></div>
    <div class="timeline-item"><div class="timeline-date">2020 — 2024</div><div><h3>河南科技大学</h3><p>机械电子工程（新工科）· 本科 · 2020.09—2024.06 · 专业排名 8/129（前 7%）</p></div></div>
  </div>

  <h2>竞赛与荣誉</h2>
  <p>参加数学建模比赛时，我学会了把实际问题转化为可以用实验检验的假设。后来做 Agent 评测，我也沿用了这个思路，把「任务完成了」拆成一组可以逐项核对的条件。</p>
  <ul class="resume-awards">
    <li>华为杯数学建模大赛国家三等奖、数维杯国际大学生数学建模国际一等奖、MathorCup 大数据国家二等奖。</li>
    <li>“互联网＋”创新创业大赛省一等奖、二等奖。</li>
    <li>全国大学生数学竞赛省三等奖、全国大学生英语竞赛省三等奖、外研社全国大学生英语写作大赛省二等奖。</li>
    <li>省优秀团员、一等奖学金。</li>
    <li>通过大学英语六级考试（CET-6）。</li>
  </ul>

  <h2>常用技术</h2>
  <div class="skill-grid">
    <div><strong>Agent / LLM</strong><span>Planning · Multi-Agent · Harness · RAG · Function Calling · MCP · LangGraph · Context Engineering · Tracing / Eval</span></div>
    <div><strong>Engineering</strong><span>Python · FastAPI · REST API · React / Node.js · WebSocket · SQLite / PostgreSQL · Docker · Git / Linux</span></div>
  </div>

  <section class="contact-panel" id="contact">
    <h2>联系我</h2>
    <p>如果你的团队正在招聘 AI Agent 或大模型应用研发工程师，欢迎来信聊聊团队在做的产品和岗位职责。也欢迎分享你在检索、工具调用或评测中遇到的问题。</p>
    <p><a class="button primary" href="mailto:1822527080@qq.com">邮件联系</a> <a class="button" href="{{ site.profile.github }}" target="_blank" rel="noreferrer">查看 GitHub ↗</a> <a class="button" href="{{ '/experience/' | relative_url }}">查看工程经历 →</a></p>
    <p class="muted">邮箱 <a href="mailto:1822527080@qq.com">1822527080@qq.com</a> · 项目相关问题也可以在对应的 GitHub 仓库中讨论。</p>
  </section>
</div>
