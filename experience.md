---
layout: section
banner: photo
heading: Experience
deck: 实习与工程经历
title: 实习与工程经历
description: "王新峰的实习与工程实践经历，包含华为、vivo 等实习经历、深圳零一学院实践及相关证明材料预览。"
permalink: /experience/
---
<div class="narrow-page experience-page">
  <p class="lead">在 vivo，我参与了手机助手的操作路径检索。到了道通科技，我开始关注模型给出的计划怎样交给程序执行。在华为，我参与了研发助手的工作流和评测，继续追问一个问题——怎样知道一次改动真的让任务完成得更好？</p>

  <section class="other-experience">
    <h2>实习与课程实践</h2>
    <div class="timeline">
      <div class="timeline-item"><div class="timeline-date">2026.07 — 2026.10</div><div><h3>Huawei · AI 应用开发实习生</h3>
        <p><strong>项目：SuperHarness · Agent Harness</strong></p>
        <p>参与研发助手的执行框架设计。一个研发任务会跨越多个阶段，核心问题是怎样判断上一阶段的结果足以支持下一步。</p>
        <ul>
          <li><strong>工作流与状态管理</strong>　把软件研发中的需求分析、设计、开发、开发者测试（DT）和代码检视建成状态机。ManagerAgent 负责调度，每一步都要交出约定的产物并通过脚本校验才能继续。遇到失败，可以从已保存的阶段重试，也可以暂停等待人工审批。</li>
          <li><strong>分层上下文</strong>　工作区（Workspace）保存业务规则与架构约束，代码库（Codebase）保存单个服务的设计文档、源码和开发状态。按需求粒度加载相关材料，避免同时把所有服务的文档交给模型。</li>
          <li><strong>评测与回归</strong>　搭建 DSABench 三层组合评测与七维评分体系，用脚本、代码审查和开发者测试独立核验阶段产物。把失败样本用于后续回归，累计支撑 4,000 多次内部调用。</li>
        </ul>
        <p><a class="text-link" href="{{ '/agent-engineering/orchestration/' | relative_url }}">相关技术 · 工作流与多智能体协作 →</a></p>
        <figure class="offer-preview">
          <a href="{{ '/assets/img/huawei-internship-certificate.png' | relative_url }}" target="_blank" rel="noreferrer"><img src="{{ '/assets/img/huawei-internship-certificate.png' | relative_url }}" alt="华为实习证明节选，盖章单位为华为技术有限公司，落款日期为 2026 年 10 月 16 日" loading="lazy"></a>
          <figcaption>华为实习证明 · 节选预览 · 2026.10.16</figcaption>
        </figure></div></div>
      <div class="timeline-item"><div class="timeline-date">2026.05 — 2026.07</div><div><h3>道通科技 · AI Agent 平台实习生</h3>
        <p>参与具身智能 Agent 执行引擎开发。我关心的是，模型生成计划后，怎样让程序可靠执行，又怎样定位失败发生在哪一步。</p>
        <ul>
          <li><strong>计划与执行</strong>　设计结构化的计划表示（IR/DSL）。规划器把用户目标转成步骤，执行器按步骤调度工具。对不同层级设置预算，让系统能在反复修订计划或工具持续失败时终止。</li>
          <li><strong>定位失败原因</strong>　把标准答案和执行轨迹解析成抽象语法树（AST），逐项对照前置条件、动作顺序和最终状态。回归集包含无人机、编码、油田等场景的 200 多个用例，可以区分计划本身有误和计划正确但执行失败。</li>
          <li><strong>检索规划示例</strong>　分别用关键词和 BGE 向量检索相似任务，按倒数排名融合（RRF）合并结果，把少量参考示例提供给规划器。高置信度时复用模板，低置信度时再检索，人工复核后的案例用于更新语料。</li>
        </ul>
        <p><a class="text-link" href="{{ '/agent-engineering/agent-loop/#planning' | relative_url }}">查看计划与执行循环 →</a></p>
      </div></div>
      <div class="timeline-item"><div class="timeline-date">2026.02 — 2026.05</div><div><h3>vivo · GUI Agent 开发实习生</h3>
        <p>参与手机 GUI Agent 开发，把用户用自然语言表达的意图，映射到应用中的页面和控件。</p>
        <ul>
          <li><strong>建立操作路径</strong>　通过 ADB 和深度优先搜索遍历应用页面，把页面、控件含义、操作类型和预期变化组织为 JSON 功能树。覆盖 47 款应用、5,000 多个功能节点。</li>
          <li><strong>从指令到操作</strong>　把关键词和向量检索的结果按排名融合，再根据应用等元数据筛选操作路径。模型据此规划步骤，借助工具调用和 ADB 执行。4,000 条测试指令的 Top 5 路径命中率为 92%，这个数字只衡量检索阶段。</li>
          <li><strong>按阶段排查失败</strong>　依次检查知识库中有没有对应操作、检索能否找回路径、模型是否选对步骤、工具是否执行到位。针对出错环节补充语料、调整召回或完善工具，再重跑回归用例。</li>
        </ul>
        <p><a class="text-link" href="{{ '/projects/#gui-knowledge' | relative_url }}">查看手机操作知识库演示 →</a></p>
        <figure class="offer-preview">
          <a href="{{ '/assets/img/vivo-internship-certificate.png' | relative_url }}" target="_blank" rel="noreferrer"><img src="{{ '/assets/img/vivo-internship-certificate.png' | relative_url }}" alt="vivo 实习证明节选，单位为维沃移动通信（深圳）有限公司，落款日期为 2026 年 6 月 1 日" loading="lazy"></a>
          <figcaption>vivo 实习证明 · 节选预览 · 2026.06.01</figcaption>
        </figure></div></div>
      <div class="timeline-item"><div class="timeline-date">2026.01 · 冬季学期</div><div><h3>深圳零一学院 · AI 社会创新实践</h3><p>完成冬季学期 ORIC 课程「AI 赋能社会可持续发展」方向的学习与实践，参与为期 10 天的沉浸式课程与跨学科项目协作。</p>
        <figure class="offer-preview">
          <a href="{{ '/assets/img/x-institute-practice-certificate.jpg' | relative_url }}" target="_blank" rel="noreferrer"><img src="{{ '/assets/img/x-institute-practice-certificate.jpg' | relative_url }}" alt="深圳零一学院 ORIC 课程 AI 赋能社会可持续发展方向结营证书，颁发日期为 2026 年 1 月 29 日" loading="lazy"></a>
          <figcaption>深圳零一学院实践结营证书 · 2026.01.29</figcaption>
        </figure></div></div>
    </div>
  </section>
  <section class="resume-project" aria-labelledby="resume-project-title">
    <h2 id="resume-project-title">项目经历</h2>
    <h3>全屋智能舒适与安全控制平台</h3>
    <p class="muted">2025.11—2026.02 · 深圳零一学院 · 项目负责人</p>
    <p>面向老年照护场景，围绕舒适控制、安全告警、无人节能与人工审核拆解需求，组织“感知—预测—决策—验证—执行”的多 Agent 流程。</p>
    <ul>
      <li><strong>流程与接口：</strong>基于 LangGraph 构建 Supervisor 协同架构，设计 Agent Tool 与设备抽象层，统一传感器查询、状态分析和控制接口。</li>
      <li><strong>端到端交付：</strong>完成 FastAPI Agent 引擎、Node.js WebSocket 网关、桌面监控端和移动控制端四个核心模块及 Docker 部署，支持状态同步、决策链路展示与关键操作人工审核。</li>
      <li><strong>项目阶段测试：</strong>据个人简历中的阶段测试记录，40 条端到端任务中完成了 34 条（85%）。该数字仅对应项目阶段测试，当前公开版本需独立复测。</li>
    </ul>
    <p><a class="text-link" href="{{ '/projects/#smart-home' | relative_url }}">查看项目与公开实现 →</a></p>
  </section>

  <section class="badge-gallery" aria-label="实习工牌记录">
    <div class="badge-gallery-heading"><span>实习记录</span><span>INTERNSHIP BADGES</span></div>
    <div class="badge-gallery-grid">
      <figure class="badge-gallery-item">
        <a href="{{ '/assets/img/huawei-work-badge.png' | relative_url }}" target="_blank" rel="noreferrer" aria-label="查看华为工牌原图"><img src="{{ '/assets/img/huawei-work-badge.png' | relative_url }}" alt="华为实习工牌" width="434" height="551" loading="lazy"></a>
        <figcaption>Huawei<span>华为</span></figcaption>
      </figure>
      <figure class="badge-gallery-item">
        <a href="{{ '/assets/img/autel-work-badge.png' | relative_url }}" target="_blank" rel="noreferrer" aria-label="查看道通科技工牌原图"><img src="{{ '/assets/img/autel-work-badge.png' | relative_url }}" alt="道通科技实习工牌" width="434" height="609" loading="lazy"></a>
        <figcaption>Autel<span>道通科技</span></figcaption>
      </figure>
      <figure class="badge-gallery-item">
        <a href="{{ '/assets/img/vivo-work-badge.png' | relative_url }}" target="_blank" rel="noreferrer" aria-label="查看vivo工牌原图"><img src="{{ '/assets/img/vivo-work-badge.png' | relative_url }}" alt="vivo实习工牌" width="509" height="708" loading="lazy"></a>
        <figcaption>vivo<span>实习工牌</span></figcaption>
      </figure>
    </div>
  </section>
</div>
