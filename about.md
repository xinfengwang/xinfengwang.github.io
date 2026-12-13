---
layout: section
banner: photo
heading: About
deck: 王新峰 · Wang Xinfeng
with_sidebar: true
title: 关于我
description: 王新峰，深圳大学电子信息工程硕士在读，求职方向为 AI Agent 与大模型应用研发。介绍实习经验、代表项目、技术能力与教育背景。
permalink: /about/
---
<div class="narrow-page">
  <p class="lead">你好，我是王新峰，在深圳大学读电子信息工程硕士。我在 vivo、道通科技和华为参与过 Agent 系统研发，目前希望从事 AI Agent 与大模型应用开发。</p>

  <div class="quote-block">手机里有好几个“设置”按钮，助手怎么知道用户想点哪一个？沿着操作路径往回看，就会发现前一个页面和按钮本身一样重要。我喜欢从这些细节入手，把一项任务从理解到执行的过程讲清楚。</div>

  <h2 id="capabilities">技术能力与代表实践</h2>
  <p>下面四个方向分别涉及助手怎么找信息、怎么行动、怎么核对结果，以及怎样把工作交给下一个人。</p>
  <div class="capability-list">
    <article><h3>检索与上下文</h3><p>把手机里的操作路径整理成可检索的记录，再结合关键词和语义查找候选。遇到误选时，沿着检索结果查清正确路径是没找到，还是排名太靠后。</p><p><a href="{{ '/agent-engineering/agent-context/#ingestion' | relative_url }}">数据采集与预处理 →</a> · <a href="{{ '/agent-engineering/operations/#knowledge' | relative_url }}">检索优化方法 →</a></p></article>
    <article><h3>编排与执行边界</h3><p>我参与过规划器和执行器的设计。在智能家居原型里，助手先读取环境，再提出方案。校验没通过时，流程会根据原因决定是否重新规划。</p><p><a href="{{ '/agent-engineering/orchestration/#workflow' | relative_url }}">工作流设计 →</a> · <a href="{{ '/agent-engineering/orchestration/#automation' | relative_url }}">审批与异常恢复 →</a></p></article>
    <article><h3>结果验证与可追溯性</h3><p>在 ReproLab 里，从报告中的数字可以找回生成它的代码、数据和运行记录。重新执行后，再比较两次结果，检查哪些地方发生了变化。</p><p><a href="{{ '/agent-engineering/agent-context/#advanced' | relative_url }}">知识溯源与引用 →</a> · <a href="{{ '/agent-engineering/evaluation-deployment/#tracing' | relative_url }}">日志与可观测性 →</a></p></article>
    <article><h3>研发 Agent 工程</h3><p>研发任务常常跨越多轮对话。把需求、设计、代码变更和验证结果分别留下来，接手的人才能知道哪些结论已经核实，哪些还需要检查。</p><p><a href="{{ '/agent-engineering/evaluation-deployment/#testing' | relative_url }}">测试与评估 →</a> · <a href="{{ '/experience/' | relative_url }}">实习职责与经历 →</a></p></article>
  </div>
  <p class="muted">项目页标明公开资料与当前边界；方法文章用于说明设计思路，具体实现范围以仓库资料为准。</p>

  <h2>这个博客记录什么</h2>
  <p>想看具体实现，可以从 ReproLab 和智能家居项目开始。想按顺序学 Agent 开发，可以先读<a class="text-link" href="/reading-guide/">阅读指南</a>，了解从需求分析、系统设计到评估和发布的完整流程。</p>
  <p><a class="text-link" href="{{ '/projects/' | relative_url }}">浏览项目与作品 →</a> · <a class="text-link" href="{{ '/agent-engineering/' | relative_url }}">阅读系列文章 →</a> · <a class="text-link" href="{{ '/experience/' | relative_url }}">完整实习经历 →</a></p>
  <h2>实习与工程经历</h2>
  <div class="timeline">
    <div class="timeline-item"><div class="timeline-date">2026.07 — 2026.10</div><div><h3>华为 · AI 应用开发实习生</h3><p>参与 Agent Harness 的工作流编排、状态管理、上下文工程与评测体系建设。关注状态机、Manager Agent、工具约束、验证闭环与 Benchmark 驱动迭代。</p></div></div>
    <div class="timeline-item"><div class="timeline-date">2026.05 — 2026.07</div><div><h3>道通科技 · AI Agent 平台实习生</h3><p>围绕 Planner + Executor、结构化执行计划、Agent Trace、确定性评测，以及面向规划的混合检索 RAG 开展工程实践。</p></div></div>
    <div class="timeline-item"><div class="timeline-date">2026.02 — 2026.05</div><div><h3>vivo · GUI Agent 开发实习生</h3><p>围绕手机 GUI Agent 的功能树构建、混合检索、路径召回、Agent Planning、Function Calling 与 Badcase 分层优化开展工作。</p></div></div>
  </div>

  <p><a class="button" href="{{ '/experience/' | relative_url }}">个人经历 · 查看完整实习经历与记录 →</a></p>

  <h2>教育背景</h2>
  <div class="timeline">
    <div class="timeline-item"><div class="timeline-date">2024 — 2027</div><div><h3>深圳大学</h3><p>电子信息工程 · 硕士 · 2024.09—2027.06 · 专业排名 5/56（前 10%）</p></div></div>
    <div class="timeline-item"><div class="timeline-date">2020 — 2024</div><div><h3>河南科技大学</h3><p>机械电子工程（新工科）· 本科 · 2020.09—2024.06 · 专业排名 8/129（前 7%）</p></div></div>
  </div>

  <h2>竞赛与荣誉</h2>
  <p>数学建模经历训练了我把实际问题转化为模型、实验和验证依据的能力，也影响了我对 Agent 评测与结果可信性的关注。</p>
  <ul class="resume-awards">
    <li>华为杯数学建模大赛国家三等奖、数维杯国际大学生数学建模国际一等奖、MathorCup 大数据国家二等奖。</li>
    <li>“互联网＋”创新创业大赛省一等奖、二等奖。</li>
    <li>全国大学生数学竞赛省三等奖、全国大学生英语竞赛省三等奖、外研社全国大学生英语写作大赛省二等奖。</li>
    <li>省优秀团员、一等奖学金；通过 CET-6。</li>
  </ul>

  <h2>常用技术</h2>
  <div class="skill-grid">
    <div><strong>Agent / LLM</strong><span>Planning · Multi-Agent · Harness · RAG · Function Calling · MCP · LangGraph · Context Engineering · Tracing / Eval</span></div>
    <div><strong>Engineering</strong><span>Python · FastAPI · REST API · React / Node.js · WebSocket · SQLite / PostgreSQL · Docker · Git / Linux</span></div>
  </div>

  <h2>公开项目与写作</h2>
  <p>公开项目集中在 <a href="https://github.com/xinfengwang" target="_blank" rel="noreferrer">GitHub ↗</a>。实习相关内容只讨论公开、通用的工程方法，不包含内部代码、数据或敏感实现。</p>
  <section class="contact-panel" id="contact">
    <h2>岗位交流与技术讨论</h2>
    <p>欢迎交流 AI Agent / 大模型应用研发岗位，以及检索增强、工作流编排、工具执行与评测相关的工程问题。岗位沟通可以附上职责范围与技术方向，技术讨论可以附上场景和具体问题。</p>
    <p><a class="button primary" href="mailto:1822527080@qq.com">邮件联系</a> <a class="button" href="{{ site.profile.github }}" target="_blank" rel="noreferrer">查看 GitHub ↗</a> <a class="button" href="{{ '/experience/' | relative_url }}">查看工程经历 →</a></p>
    <p class="muted">联系邮箱：<a href="mailto:1822527080@qq.com">1822527080@qq.com</a>。项目问题也欢迎在对应仓库交流。</p>
  </section>
</div>
