---
layout: post
title: "Agent 开发（01）｜需求分析与整体架构设计"
stage: "需求分析与整体架构设计"
subtitle: "Requirements Analysis and Agent Architecture"
description: "从业务流程中识别适合自动化的环节，比较单 Agent、RAG、工具调用、工作流和多智能体的适用条件。用同一组任务评估候选模型，再把权限、数据流、服务边界和验收标准落实到系统设计。"
permalink: /agent-engineering/system-design/
updated: "2026-12-28"
date: 2026-12-13 09:06:00 +0800
legacy_sections: [scope-design]
category: Tech
tags: [Agent, 需求分析, 系统架构, 技术选型, 模型评估]
content_kind: 技术教程
comment_issue: 3
---

设计一个 Agent 时，我会先画两张图。第一张只画人和他们现在使用的系统，第二张才把模型放进去。两张图叠在一起看，就能发现哪些判断交给了模型，哪些操作仍要由程序执行，以及出了错谁能接手。

这里面有个容易忽略的区别。用户愿意让助手**查阅资料**，未必愿意让它**代表自己采取行动**。两种能力在演示里可能只差一次函数调用，落到架构上却关系到身份、授权、审批、事务和审计。

> 需求评审可以先问三个问题。什么结果算完成？谁有权让这个结果发生？我们从哪里知道它确实发生了？

<h2 id="needs">一、业务需求分析</h2>

### 从现有流程找到自动化机会

选一项有明确起点和终点的工作，跟着实际操作者做一遍。记录他在哪个系统取数、依据什么规则判断、哪些情况要找同事，以及最终把结果交给谁。再挑一条被退回的记录，倒着追到第一个信息缺口。成功路径告诉我们需要哪些能力，退回路径往往决定界面要问什么。

把每个环节分成信息获取、判断、执行、复核四类。取数有稳定接口就直接调用，确定的计算交给程序。自然语言理解、跨材料归纳和根据反馈调整计划，才需要专门评估模型表现。若主要耗时发生在等审批，缩短模型响应时间对总耗时帮助就很有限。

| 需要问清的事 | 需求文档里的写法 | 对开发的影响 |
| --- | --- | --- |
| 谁发起，谁审核 | 用户角色、组织范围、代理权限 | 登录态、角色矩阵、审批人 |
| 可以用哪些信息 | 输入格式、数据来源、时效和缺失值 | 接口定义、数据校验、补问 |
| 交付到哪一步 | 答案、草稿、已执行结果分别定义 | 输出结构、完成凭据 |
| 出现分歧怎么办 | 证据冲突、权限不足、外部超时 | 暂停、核对、转人工 |
| 哪些事明确不做 | 不支持的格式、范围和操作 | 拒绝路径、人工入口 |

### 把描述改成可以验证的需求

“能总结文档”还不足以安排开发。换成“对用户有权读取的 PDF 提取结论，每条结论给出页码，找不到依据时标为未确认”，就能拆出解析、检索、生成、引文回查四项任务。再加一句“原文撤回后旧链接也不能继续展示”，就补上了权限与缓存失效的要求。

功能需求之外，还要约定并发量、等待时间、单次费用、可用时段以及数据保留期限。先测现有流程的人工处理时长和返工率，分别记录正常任务与异常任务。上线后用相同范围、相同观察窗口比较，才知道自动化省下的时间有没有被复核和纠错抵消。

<h3 id="report-case">报告生成了，任务就完成了吗？</h3>

周五下午，用户说“把本周的项目进展整理成报告，先给我看看”。把“先给我看看”删掉，系统可能直接把附件发进项目群。这几个字恰好决定了第一版该开放哪些工具。

我会先写三条验收用例。三条都用同一份周报 R17，只改变用户给出的指令和证据。

| 用户原话或事件 | 允许的动作 | 验收时查什么 |
| --- | --- | --- |
| “先给我看看” | 生成私有草稿 | 能打开 R17，发送队列为空 |
| “把这一版发给项目组” | 核对收件范围与版本，展示确认页 | 确认前仍无投递记录，确认后只创建一条 |
| 发送请求超时 | 保留报告，标记投递待核对 | 用户仍能查看 R17，系统没有自动生成第二份 |

画图时把报告和通知分成两条状态线。即使通知失败，生成报告的工作也可以保留。接下来要解决的是[怎样让工具遵守这条边界](/agent-engineering/agent-loop/#report-case)。

<h3 id="needs-practice" class="practice-heading">从访谈走到验收用例</h3>
<div class="point-list">
<p id="needs-1"><a class="point-title" href="#needs-1">业务场景识别与分析</a> <span>按月发生次数、人工分钟数和错误代价排出候选顺序。优先试验有历史样本、结果能独立核对的高频步骤。</span></p>
<p id="needs-2"><a class="point-title" href="#needs-2">用户角色与使用需求分析</a> <span>分别访谈发起人、执行人和审核人。让三人各自说出最怕遗漏的信息，差异常常决定要不要增加确认界面。</span></p>
<p id="needs-3"><a class="point-title" href="#needs-3">业务流程梳理与自动化机会识别</a> <span>用泳道图区分实际操作与等待时间。若四小时流程中有三小时在等回复，先改善通知和任务交接。</span></p>
<p id="needs-4"><a class="point-title" href="#needs-4">Agent 应用场景定义</a> <span>用一句话写出谁、在什么条件下、借助什么资料、得到哪种结果。缺少结果定义时，暂时无法设计完成测试。</span></p>
<p id="needs-5"><a class="point-title" href="#needs-5">业务需求转化为技术需求</a> <span>把“随时能查到最新资料”拆成数据同步时限、查询权限、版本选择和失效通知，分别指定可观测的信号。</span></p>
<p id="needs-6"><a class="point-title" href="#needs-6">功能需求与非功能需求分析</a> <span>把“支持一次上传十份文档”和“并发上传时仍能及时响应”分开验证，前者测试边界，后者测试负载。</span></p>
<p id="needs-7"><a class="point-title" href="#needs-7">项目实施范围与交付标准制定</a> <span>第一版只承诺经过测试的来源与动作。把暂不支持的格式、例外流程和人工联系方式一并交付。</span></p>
<p id="needs-8"><a class="point-title" href="#needs-8">明确输入、输出、异常场景和人工介入条件</a> <span>画出输入合法、缺字段、数据矛盾和服务故障四条路径。给每个出口指定状态码、用户提示与接手人。</span></p>
<p id="needs-9"><a class="point-title" href="#needs-9">明确成功指标，例如任务完成率、处理时长、人工节省时长和单位任务成本</a> <span>保留原流程的计时样本。净节省工时要扣除复核和返工，成功任务成本也要摊入失败尝试的开销。</span></p>
</div>

<h2 id="patterns">二、Agent 类型与应用模式设计</h2>

选择应用模式时，可以沿两个维度判断。一个是步骤是否可预先列出，另一个是执行过程中会不会改变外部状态。前者决定谁安排下一步，后者决定哪些动作需要授权和确认。

| 模式 | 适合解决的问题 | 实现时最该盯住的边界 |
| --- | --- | --- |
| 单 Agent | 一个目标、少量工具、任务范围清楚 | 允许的动作与停止条件 |
| RAG 知识问答 | 依赖私有资料、时效和引用 | 证据权限、版本、无答案处理 |
| Tool Calling | 查实时数据或调用业务能力 | 参数、身份、执行回执 |
| Workflow | 步骤和分支事先可定义 | 节点契约、恢复点、流程版本 |
| 自主规划与执行 | 需要根据中间结果决定后续路径 | 重规划条件、步数和费用上限 |
| Human-in-the-loop | 关键判断或外部写入需要人负责 | 审核内容、有效期、撤回方式 |
| Multi-Agent | 专业分工或隔离上下文能带来收益 | 协作代价、冲突裁决、最终责任 |

这些模式可以组合。一条固定流程可以在中间安排一次模型抽取，也可以在最后加入人工审核。RAG 描述知识从哪里来，Tool Calling 描述动作怎样交给程序。它们和“要几个 Agent”是不同的设计问题。

### 何时把下一步交给模型

先把所有已知分支画出来。若路由仅依赖金额、日期、状态这样的结构化字段，用规则更容易覆盖所有分支。若下一步依赖一段尚未读到的材料，无法事先穷举，就给模型一组受限动作，由运行时检查它的选择。

从单 Agent 建一条可测的基准路径。当角色间需要不同权限，或多个研究方向能独立并行时，再比较多角色方案。比较时固定输入、工具和总预算，也要把汇总与返工计入耗时。

<h3 id="patterns-practice" class="practice-heading">不同应用模式怎样验证</h3>
<div class="point-list">
<p id="patterns-1"><a class="point-title" href="#patterns-1">单 Agent 智能体</a> <span>先给一个执行器两三个只读工具，观察能否在信息足够时停下。定位问题时只需重放一条执行轨迹。</span></p>
<p id="patterns-2"><a class="point-title" href="#patterns-2">多 Agent 协作系统</a> <span>先独立定义每个角色交出的产物，再规定由谁合并。若两个角色持续读取相同资料并给出相同结论，就合并职责。</span></p>
<p id="patterns-3"><a class="point-title" href="#patterns-3">RAG 知识库问答 Agent</a> <span>把答案拆成事实断言和出处。验收时撤下一份关键资料，观察原来肯定的回答能否改成证据不足。</span></p>
<p id="patterns-4"><a class="point-title" href="#patterns-4">Tool Calling 工具调用 Agent</a> <span>把业务动作包装成窄接口，区分模型提出的参数、服务端补入的身份和外部系统返回的凭据。</span></p>
<p id="patterns-5"><a class="point-title" href="#patterns-5">Workflow 工作流 Agent</a> <span>有明确先后关系的审核、复核、交付由流程控制。模型只负责其中需要理解材料的节点，失败时从节点恢复。</span></p>
<p id="patterns-6"><a class="point-title" href="#patterns-6">自主规划与执行型 Agent</a> <span>给计划中的子目标附上完成条件。新证据只推翻其中一步时，保留仍然有效的前置结果。</span></p>
<p id="patterns-7"><a class="point-title" href="#patterns-7">Human-in-the-loop 人机协同 Agent</a> <span>分别设计审核、补充信息和全面接管。审核人应能看到动作影响、依据以及拒绝之后会发生什么。</span></p>
</div>

<h2 id="selection">三、技术选型与模型评估</h2>

### 给不同模型同一份试卷

从目标业务抽样，保留短请求、长上下文、工具参数缺失、多轮修正和无答案问题。涉及图片、表格或代码的任务单独成组。每条样本同时标注期望结果、允许动作、禁止动作和判断依据。禁止动作一旦发生，即使文字答案正确也要单列失败。

把 GPT、Claude、DeepSeek、Qwen 等候选接到同一接口。第一轮固定提示词和工具定义，观察模型替换成本。第二轮允许分别优化模板，再用未参与调试的样本比较各自能达到的效果。这两个实验回答的问题不同，结果也应分开记录。

| 评价维度 | 记录方式 | 容易漏掉的情况 |
| --- | --- | --- |
| 任务质量 | 分任务统计完成率和关键字段正确率 | 高频简单题掩盖少量严重错误 |
| 工具能力 | 分开看选择、参数和最终结果 | 选对函数却填错对象 |
| 交互性能 | 首字时间、完整耗时、并发下的 P95 | 排队和重试时间被排除 |
| 费用 | 总推理与工具支出除以成功任务数 | 失败调用也消耗资源 |
| 运行条件 | 数据处理范围、可用区、故障切换 | 备用模型不支持同一输出约束 |

云端 API 重点核对可发送的数据、调用配额和服务依赖。本地或私有化部署还要估算峰值并发、显存、冷启动和维护工作量。先用硬约束排除不符合要求的方案，再在剩余方案里衡量质量、时延和成本。

### 框架与存储的选择

如果应用只需要一次模型调用和两个函数，普通代码就能清楚表达控制流。需要统一接入多个工具时可以评估 LangChain，需要持久化图状态时可以评估 LangGraph，文档索引占主要工作量时可以比较 LlamaIndex 与自建流水线。

对向量检索也做同样的实验。用实际语料、过滤条件和更新频率测试 FAISS、Chroma、Qdrant 或 Milvus。把本地索引库和数据库服务的运维职责写清楚，尤其要说明谁负责持久化、权限过滤和删除同步。

<h3 id="selection-practice" class="practice-heading">把选型做成对照实验</h3>
<div class="point-list">
<p id="selection-1"><a class="point-title" href="#selection-1">大语言模型选型</a> <span>用同一语料比较 GPT、Claude、DeepSeek 与 Qwen 的候选版本。先记录不调提示词的表现，再测针对各模型优化后的上限。</span></p>
<p id="selection-2"><a class="point-title" href="#selection-2">模型部署模式</a> <span>云端方案核算调用费和数据外发边界，本地方案核算硬件空闲与峰值排队，私有部署另计更新与维护责任。</span></p>
<p id="selection-3"><a class="point-title" href="#selection-3">模型能力评估</a> <span>推理题检查约束满足，代码题运行测试，长文本把关键信息移到中间，多模态样本检查图中数值与单位。</span></p>
<p id="selection-4"><a class="point-title" href="#selection-4">Agent 开发框架选型</a> <span>让候选框架都实现一次长任务暂停、恢复和追踪导出。记录为接入现有权限系统需要增加多少自定义代码。</span></p>
<p id="selection-5"><a class="point-title" href="#selection-5">向量数据库选型</a> <span>用真实数据规模测带权限过滤的召回与延迟。额外测一次批量删除和重建，观察服务可用性和磁盘峰值。</span></p>
<p id="selection-6"><a class="point-title" href="#selection-6">后端技术选型</a> <span>用 FastAPI 写一组带校验的 Python 接口，区分等待网络的异步请求与占用 CPU 的解析任务，后者交给独立进程。</span></p>
<p id="selection-7"><a class="point-title" href="#selection-7">前端技术选型</a> <span>让 Vue 和 React 原型处理流式文本、重连及历史状态恢复。优先选择团队能稳定维护的组件与测试体系。</span></p>
<p id="selection-8"><a class="point-title" href="#selection-8">评估模型延迟、并发能力、价格、数据合规要求和可用性</a> <span>先排除不满足数据范围和可用性约束的候选，再在相同并发下比较耗时分布和每百项成功任务费用。</span></p>
<p id="selection-9"><a class="point-title" href="#selection-9">设计模型供应商切换和降级策略</a> <span>维护模型能力表。切换前核验输入模态、工具格式和输出长度，缺少必要能力时保留草稿并退回人工。</span></p>
</div>

<h2 id="architecture">四、系统架构设计</h2>

### 两条调用路径

一个便于落地的起点是模块化单体。模块之间先约定接口，可以运行在同一进程。等模型推理、文档解析或后台执行确实需要独立扩容，再拆成服务。

<figure class="request-flow">
  <div>Web / API 接入层<span>身份认证 · 租户范围 · 请求校验</span></div>
  <b aria-hidden="true">↓</b>
  <div>Agent 运行时<span>任务状态 · 上下文 · 执行预算</span></div>
  <b aria-hidden="true">↙　　　↘</b>
  <div class="flow-reads"><div>模型服务与知识检索<span>选择模型，构造证据上下文</span></div><div>工作流与工具网关<span>检查权限，执行授权动作</span></div></div>
  <b aria-hidden="true">↘　　　↙</b>
  <div class="flow-review">结果校验 · 持久化 · 审计</div>
  <figcaption>图 1　模型提出候选结果或动作，运行时负责校验与状态迁移。</figcaption>
</figure>

短问答通常可以在一次请求内完成，边生成边返回。跨系统执行、批量解析和等待审批的任务更适合先返回任务标识，再通过事件流或轮询报告进度。浏览器断开时，后台任务是否继续，取决于任务约定。取消一项已经产生外部影响的任务，还要明确哪些结果可以撤销。

### 三种容易混在一起的数据

会话历史回答“刚才说过什么”，任务状态回答“现在执行到哪里”，长期记忆回答“下次还能沿用什么”。三者的存储周期和访问范围不同。聊天记录被压缩之后，审批结果、外部回执和执行次数仍然必须可查。

以租户、用户、任务和执行尝试四个层次组织标识。租户决定数据分区，用户决定可见范围，任务串联业务进度，执行尝试关联一次具体调用。权限条件要覆盖数据库、向量检索、缓存与附件。追踪信息只记录定位问题所需的字段。

<h3 id="architecture-practice" class="practice-heading">沿模块边界检查设计</h3>
<div class="point-list">
<p id="architecture-1"><a class="point-title" href="#architecture-1">Agent 整体架构设计</a> <span>把模型替换成固定响应后，主流程仍应能测试。做不到时，通常意味着业务状态与供应商消息格式耦合过深。</span></p>
<p id="architecture-2"><a class="point-title" href="#architecture-2">模型服务层架构</a> <span>集中处理密钥引用、超时、路由与计费。保留供应商请求号，便于把一次失败同外部调用对上。</span></p>
<p id="architecture-3"><a class="point-title" href="#architecture-3">Agent 核心引擎架构</a> <span>执行器只读取当前状态并选择允许的迁移。把每次观察写成事件，重放时可以替换模型和工具的实际调用。</span></p>
<p id="architecture-4"><a class="point-title" href="#architecture-4">工具调用与外部接口架构</a> <span>用适配器把外部系统不同的空结果、拒绝和临时故障转成稳定错误类型，避免上层靠匹配错误文案分支。</span></p>
<p id="architecture-5"><a class="point-title" href="#architecture-5">RAG 知识库架构</a> <span>将文档加工与在线检索分开部署和计量。每次回答记下使用的索引批次，方便复现旧版本的结果。</span></p>
<p id="architecture-6"><a class="point-title" href="#architecture-6">Memory 记忆管理架构</a> <span>区分短期对话、任务事实和获准保存的长期偏好。为三者分别设置读写来源、保留时间和清除入口。</span></p>
<p id="architecture-7"><a class="point-title" href="#architecture-7">Workflow 工作流架构</a> <span>把流程定义与运行实例分开。流程升级后，已有实例按原版本继续，或通过可验证的迁移再恢复。</span></p>
<p id="architecture-8"><a class="point-title" href="#architecture-8">数据存储与权限架构</a> <span>为业务表、对象存储和向量索引标明授权位置。下载和缓存命中路径也要经过相同范围的权限判断。</span></p>
<p id="architecture-9"><a class="point-title" href="#architecture-9">用户、组织和租户隔离设计</a> <span>让两个租户使用相同文档名和相同局部编号测试，检查搜索、历史消息和缓存是否始终只返回本租户的数据。</span></p>
<p id="architecture-10"><a class="point-title" href="#architecture-10">系统安全、可观测性与可扩展性设计</a> <span>画出信任边界和监测点。针对推理、解析与数据库分别做容量估计，用指标决定哪一层需要独立扩展。</span></p>
<p id="architecture-11"><a class="point-title" href="#architecture-11">明确同步、异步任务和事件流转方式</a> <span>小查询同步返回；长任务持久化后返回任务号。事件携带顺序号和运行版本，断线后从快照补齐进度。</span></p>
</div>

<h2 id="stack">五、核心技术与工具</h2>

画流程时用业务人员能读懂的表达，定接口时用开发者能验证的格式。下面每行都可以独立选择，团队没有必要一次引入所有工具。

<table class="stack-table">
<thead><tr><th>技术方向</th><th>备选工具与方法</th><th>选型与验证</th></tr></thead>
<tbody>
<tr id="stack-1"><th scope="row">需求与流程设计</th><td>BPMN、UML、流程图</td><td>BPMN 适合把不同部门的等待和交接画清楚，UML 时序图适合追踪一次调用由谁发起、由谁返回。</td></tr>
<tr id="stack-2"><th scope="row">大模型选型</th><td>GPT、Claude、DeepSeek、Qwen</td><td>用模型的具体版本号归档测评结果。产品名称未变时，模型更新也可能改变工具调用行为。</td></tr>
<tr id="stack-3"><th scope="row">Agent 框架</th><td>LangChain、LangGraph</td><td>普通函数可以承载短链路。需要大量条件迁移与持久化时，再比较 LangChain 组合和 LangGraph 状态图的维护开销。</td></tr>
<tr id="stack-4"><th scope="row">架构设计</th><td>微服务、模块化单体、REST API</td><td>先用模块化单体验证业务边界；当模块需要独立发布或扩容时，用稳定的 REST 契约分离微服务。</td></tr>
<tr id="stack-5"><th scope="row">开发语言</th><td>Python、JavaScript / TypeScript</td><td>用 Python 编写服务逻辑，以 TypeScript 约束前端事件类型，跨语言边界共享同一份字段定义。</td></tr>
<tr id="stack-6"><th scope="row">接口文档</th><td>OpenAPI、Swagger</td><td>从 OpenAPI 生成可交互的 Swagger 文档，同时给成功响应、权限拒绝和参数错误各留一份样例。</td></tr>
</tbody></table>

把每次重要选型写成一条短记录，包含当时的约束、比较过的选项、采用理由、仍需承担的代价和重新评估的触发条件。半年后并发量或数据范围变了，团队就能据此决定哪些结论需要重测。

<h2 id="deliverables">六、阶段交付成果</h2>

我会把这一阶段的材料分成三包。第一包给业务负责人，包含用户角色、典型任务、需求范围、非目标和成功指标。第二包给研发，包含模型对照结果、模块边界、系统架构图、数据流图和部署草图。第三包给测试，包含样本、预期结果、异常路径和分阶段实施计划。

三包材料用同一个需求编号关联。例如“回答必须有引用”对应检索与引文校验模块，验收时逐条回查来源。“用户只能读取自己组织的资料”则需要准备两套身份，检查检索、缓存及附件下载三条路径。

<h3 id="deliverables-practice" class="practice-heading">交付时要附上什么</h3>
<div class="point-list">
<p id="deliverables-1"><a class="point-title" href="#deliverables-1">需求分析文档</a> <span>在文档开头写明现状耗时、目标用户、需要改变的步骤和可验证的结果，便于业务人员纠正错误假设。</span></p>
<p id="deliverables-2"><a class="point-title" href="#deliverables-2">用户角色与典型使用场景说明</a> <span>用角色矩阵描述同一资源对不同用户的读、写、审核权限，至少包含一个应当拒绝的场景。</span></p>
<p id="deliverables-3"><a class="point-title" href="#deliverables-3">功能需求和非功能需求清单</a> <span>把每条需求关联到责任模块、测试输入与通过条件，单独列出吞吐量、延迟及成本的测量环境。</span></p>
<p id="deliverables-4"><a class="point-title" href="#deliverables-4">Agent 类型与能力边界说明</a> <span>标清可自主完成、需二次确认和必须接管的动作。把业务方尚未授权的操作列作明确限制。</span></p>
<p id="deliverables-5"><a class="point-title" href="#deliverables-5">技术选型对比及决策记录</a> <span>保留比较原始数据、放弃其他方案的理由和触发复评的条件，使后续人员能重新做一次决定。</span></p>
<p id="deliverables-6"><a class="point-title" href="#deliverables-6">系统架构设计图</a> <span>图中用不同边界表示应用内模块、外部依赖和数据存储，每条箭头标出传输的数据与调用方向。</span></p>
<p id="deliverables-7"><a class="point-title" href="#deliverables-7">数据流、调用链和部署架构图</a> <span>数据流标敏感字段，时序图标超时与重试，部署图标进程、网络范围和故障影响。三张图共用模块名。</span></p>
<p id="deliverables-8"><a class="point-title" href="#deliverables-8">项目实施计划与阶段验收标准</a> <span>按最短可运行路径安排联调，再加入异常和负载验证。每阶段指定演示数据、验收负责人和交付日期。</span></p>
</div>

<h2 id="acceptance">七、阶段验收要点</h2>

在写第一行运行时代码前，做一次反向检查。随便抽一条验收用例，能否找到它对应的用户需求、执行模块、数据来源和失败处理人？再从需求正向追到用例，检查有没有只写进架构图却从未安排验证的能力。

<h3 id="acceptance-practice" class="practice-heading">如何逐项验证</h3>
<div class="point-list">
<p id="acceptance-1"><a class="point-title" href="#acceptance-1">业务目标和使用场景明确</a> <span>请业务人员给三条未见过的样本独立标注预期结果。分歧无法解释时回到需求定义，补齐判断规则。</span></p>
<p id="acceptance-2"><a class="point-title" href="#acceptance-2">需求范围、非目标和边界明确</a> <span>提出一条范围外请求，确认产品有明确的拒绝或转交方式，不会悄悄扩大自动化权限。</span></p>
<p id="acceptance-3"><a class="point-title" href="#acceptance-3">技术选型有理由、有备选方案</a> <span>模拟首选模型无法提供服务，检查备用路径是否保留必要能力，并说明质量或速度上的变化。</span></p>
<p id="acceptance-4"><a class="point-title" href="#acceptance-4">系统模块、数据流和外部依赖清晰</a> <span>从一个用户动作追到所有外部服务，逐项说清请求带了什么、何时超时、由谁接管。</span></p>
<p id="acceptance-5"><a class="point-title" href="#acceptance-5">每项核心需求均可映射到后续开发任务和验收标准</a> <span>随机抽取一个需求编号，从计划、接口、测试一路查到验收记录，再反向检查有没有缺少业务理由的开发项。</span></p>
</div>

最小交付范围确定之后，下一步就能专注于[单个 Agent 如何理解、规划和执行任务](/agent-engineering/agent-loop/)。
