---
layout: post
title: "Agent 开发（04）｜工作流与多智能体协作"
stage: "工作流与多智能体协作"
subtitle: "Workflows and Multi-Agent Systems"
description: "用节点、边和持久化状态描述复杂任务，比较顺序、并行、主管调度和角色交接等协作方式。进一步设计 MCP 服务接入、异步调度、人工审批与失败恢复，并检验多智能体带来的实际收益。"
permalink: /agent-engineering/orchestration/
updated: "2026-12-28"
date: 2026-12-13 09:03:00 +0800
legacy_sections: [planning]
category: Tech
tags: [Agent, Workflow, Multi-Agent, MCP, Human-in-the-loop]
content_kind: 技术教程
comment_issue: 6
---

一段长任务常常同时包含三类步骤。某些步骤有固定规则，某些步骤要读完材料才能判断，还有一些必须等人作决定。如果把三类步骤全交给模型，运行到一半就很难说明任务停在哪里、还能做什么。

工作流提供一个明确的执行结构。Agent 可以在其中选择动作、提出计划、处理开放问题。多智能体协作进一步解决职责、权限和上下文怎样划分。理解这三个层次，可以先从一张只有四个节点的图开始。

> 能画清一个 Agent 的输入、输出和停止条件以后，再讨论多引入一个角色能解决什么问题。

<h2 id="workflow">一、Workflow 工作流设计</h2>

### 节点、边和状态分别记录什么

节点是一个可独立执行与测试的步骤。边规定完成当前步骤后可以走到哪里。状态是跨步骤共享、可保存和恢复的数据。假设需要生成一份有证据支持的分析，最短流程可以由检索、整理、复核和交付组成。

<figure class="request-flow">
  <div>检索资料<span>输入问题，返回可引用片段</span></div>
  <b aria-hidden="true">↓</b>
  <div>整理分析<span>生成结论与证据映射</span></div>
  <b aria-hidden="true">↓</b>
  <div class="flow-review">复核结论 · 判断证据是否足够</div>
  <b aria-hidden="true">↙　　　↘</b>
  <div class="flow-reads"><div>通过后交付<span>保存最终版本</span></div><div>列出证据缺口<span>限次补查或等待人工</span></div></div>
  <figcaption>图 1　复核节点输出明确的状态，流程根据状态决定下一步。</figcaption>
</figure>

顺序边表达依赖，条件边根据结构化结果路由。两个步骤只读同一份输入、互相不依赖时可以并行。循环边要有进入条件、退出条件和次数上限。并行分支合并时也要定义，到底需要全部成功，还是允许部分结果先返回。

### 持久化的最小单位

每次迁移记录运行编号、工作流版本、当前节点、状态版本、输入引用、输出引用和剩余预算。大文件放在对象存储，状态里只保留能校验版本的标识。执行进程重启后，从最后一次已提交的状态恢复。

有些节点执行了外部操作，状态却没来得及保存。恢复前需要查外部执行记录。只靠“当前节点尚未结束”判断是否应重跑，容易产生重复动作。流程升级时还要决定旧任务继续使用旧定义，还是通过明确的迁移函数转入新版本。

<h3 id="workflow-practice" class="practice-heading">工作流引擎的设计细节</h3>
<div class="point-list">
<p id="workflow-1"><a class="point-title" href="#workflow-1">工作流整体架构设计</a> <span>分开表示流程定义、运行实例和执行器。设计图上的节点只描述规则，某次运行到哪一步由实例保存。</span></p>
<p id="workflow-2"><a class="point-title" href="#workflow-2">节点（Node）设计与配置</a> <span>给节点指定唯一标识、输入、结果、时限和失败策略。独立运行一个节点时应能用固定输入重现结果。</span></p>
<p id="workflow-3"><a class="point-title" href="#workflow-3">边（Edge）与节点连接</a> <span>为每条边标注触发事件与判断条件。分支可能同时满足时约定优先级，全部不满足时有明确出口。</span></p>
<p id="workflow-4"><a class="point-title" href="#workflow-4">顺序执行与条件分支</a> <span>只有后一步依赖前一步结果时才串行。按结构化字段分流，测试阈值两侧和刚好等于阈值的情况。</span></p>
<p id="workflow-5"><a class="point-title" href="#workflow-5">循环执行与迭代处理</a> <span>每轮保存剩余次数与新增证据。连续两次查询结果相同且目标仍未满足时，可提前转为补问。</span></p>
<p id="workflow-6"><a class="point-title" href="#workflow-6">并行任务与异步执行</a> <span>并行前冻结输入快照，结束后按子任务 ID 合并。给慢分支单独设截止时间和部分返回规则。</span></p>
<p id="workflow-7"><a class="point-title" href="#workflow-7">工作流变量与参数传递</a> <span>运行级变量保存共有事实，节点级变量随执行结束释放。跨节点传大文件的引用、版本和校验值。</span></p>
<p id="workflow-8"><a class="point-title" href="#workflow-8">节点状态管理</a> <span>区分排队、运行、等待、成功和失败。用条件更新保护状态迁移，迟到的响应不能把成功状态改回运行中。</span></p>
<p id="workflow-9"><a class="point-title" href="#workflow-9">工作流中断与恢复</a> <span>暂停时保存检查点与未决操作。恢复先核验外部结果，再读取尚未完成的节点及其输入版本。</span></p>
<p id="workflow-10"><a class="point-title" href="#workflow-10">工作流版本管理</a> <span>把运行实例绑定到流程定义版本。若新版本删除了旧节点，需要明确旧状态迁往哪里，以及哪些输出仍可复用。</span></p>
<p id="workflow-11"><a class="point-title" href="#workflow-11">超时、重试和失败分支设计</a> <span>临时依赖错误进入退避分支，无效输入转补问，权限问题转拒绝。所有子节点共享总截止时间。</span></p>
</div>

<h2 id="nodes">二、Agent 工作流编排</h2>

### 按输入输出选择节点

| 节点 | 合适的输入与输出 | 失败时往哪里走 |
| --- | --- | --- |
| Prompt 与 LLM | 模板变量、模型参数 → 结构化候选 | 格式校验或有限修正 |
| RAG 检索 | 查询与授权范围 → 证据列表 | 查询改写、补问或无结果 |
| Agent | 子目标、预算、可用工具 → 结果与依据 | 返回进度与未完成原因 |
| Tool 与 HTTP | 校验后的参数 → 业务回执 | 分类处理超时、拒绝和未知结果 |
| Python 计算 | 有类型的数据 → 确定性计算结果 | 校验输入、隔离错误 |
| 路由与审核 | 条件、候选版本 → 允许的分支 | 等待、驳回或人工接手 |
| 汇总与输出 | 各分支结果、来源 → 最终产物 | 列明缺失、冲突和限制 |

在两个节点之间约定 Schema，比在提示词里约定“请把结果传给下一位”更容易测试。检索返回空列表、接口异常和权限拒绝应当是三种不同的结果。下游才能判断该补查、重试还是停止。

### 给循环一个确定的出口

下面的路由函数只接收复核结果和剩余次数。业务代码负责保存新状态，模型无需直接选择任意流程节点。

```python
def route(verdict, remaining):
    if verdict == "supported":
        return "deliver", remaining
    if verdict == "missing" and remaining > 0:
        return "retrieve", remaining - 1
    return "review", remaining

assert route("supported", 0) == ("deliver", 0)
assert route("missing", 1) == ("retrieve", 0)
assert route("missing", 0) == ("review", 0)
assert route("conflict", 2) == ("review", 2)
```

如果上游返回未知状态，默认进入人工复核。将新节点加到流程时，先补齐它可能产生的事件和迁移测试，再让模型使用它。

<h3 id="nodes-practice" class="practice-heading">为每类节点明确执行约定</h3>
<div class="point-list">
<p id="nodes-1"><a class="point-title" href="#nodes-1">Agent 节点封装</a> <span>节点接收子目标、可用资源与预算，退出时返回产物、依据和未解决事项。内部循环不能无限占用上层流程。</span></p>
<p id="nodes-2"><a class="point-title" href="#nodes-2">LLM 节点配置</a> <span>固定模型版本、采样参数与返回格式。记录是否截断，缺少必要字段的输出不能被下游当作成功。</span></p>
<p id="nodes-3"><a class="point-title" href="#nodes-3">Prompt 节点设计</a> <span>模板输入采用显式变量表。先检测引用的上游字段是否存在，再渲染模板并保存版本标识。</span></p>
<p id="nodes-4"><a class="point-title" href="#nodes-4">RAG 知识检索节点</a> <span>返回有来源和权限信息的候选列表。空命中可以触发一次查询改写，检索服务异常则进入不同的失败分支。</span></p>
<p id="nodes-5"><a class="point-title" href="#nodes-5">Tool 工具调用节点</a> <span>将业务参数与登录身份分开。执行前做权限检查，执行后保存回执编号，与本次节点执行关联。</span></p>
<p id="nodes-6"><a class="point-title" href="#nodes-6">Python 代码执行节点</a> <span>确定性转换优先用受测函数。若需处理动态计算，在隔离环境运行并限制资源，结果按契约校验后传出。</span></p>
<p id="nodes-7"><a class="point-title" href="#nodes-7">HTTP API 请求节点</a> <span>配置允许的服务端点、方法、超时和响应映射。对分页、多次投递与部分响应分别准备测试。</span></p>
<p id="nodes-8"><a class="point-title" href="#nodes-8">条件判断与路由节点</a> <span>路由函数只接受已定义的状态值。遇到未知类型时停止或交人工，避免默认进入写入路径。</span></p>
<p id="nodes-9"><a class="point-title" href="#nodes-9">人工审核节点</a> <span>保存待审版本、影响范围、审批人和截止时间。处理通过、退回修改、拒绝及过期四种事件。</span></p>
<p id="nodes-10"><a class="point-title" href="#nodes-10">结果汇总与输出节点</a> <span>逐一检查必需分支是否完成，将可选分支的缺失显式标出。引用来源与最终结论同时交付。</span></p>
<p id="nodes-11"><a class="point-title" href="#nodes-11">多步骤任务自动化执行</a> <span>任务启动后根据依赖选择就绪节点，节点完成时释放后继任务。支持暂停和取消，并保留已执行动作记录。</span></p>
<p id="nodes-12"><a class="point-title" href="#nodes-12">节点输入输出 Schema 定义</a> <span>给输入输出分别定义字段、类型、单位和空值含义。更改字段前运行上下游契约测试，确认旧数据仍能读取。</span></p>
</div>

<h2 id="agents">三、Multi-Agent 多智能体系统</h2>

### 什么时候值得拆分角色

第一种动机是上下文隔离。一个角色处理大量原文，另一个只需要结构化结论和引文。第二种是权限隔离。分析角色可以读取材料，交付角色在审批后才有发布权。第三种是并行收益。多个互不依赖的调研任务能同时进行。

只有角色名称不同、提示词相近、可见资料完全一致的几个 Agent，往往会重复检索同一批材料。这时先把重复计算提取为共享节点，通常更容易衡量变化。

### 交接消息和共享状态

每项子任务都有明确的负责人、输入版本、截止时间和交付格式。下面给出一条交接消息。接收者可以检查任务是否过期，也可以从证据引用重新取回必要资料。

```json
{
  "run_id": "r-42",
  "step_id": "verify-2",
  "input_version": 3,
  "goal": "复核结论是否得到引用支持",
  "evidence_ids": ["p-12", "p-19"],
  "allowed_actions": ["read_source"],
  "max_calls": 2
}
```

消息里的动作清单只能进一步缩小执行范围。实际权限仍由服务端基于身份和当前任务核验。不同角色分别写自己的产物，由汇总节点合并。分支重跑后如果输入版本已经变化，先前结果不能直接覆盖新状态。

当两个角色得出相反判断时，优先检查数据版本、术语定义和证据范围。事实冲突交给权威数据源，偏好与责任冲突交给指定的人裁决。多数表决无法修正所有角色共同依赖的一份错误资料。

<h3 id="agents-practice" class="practice-heading">角色如何分工与交接</h3>
<div class="point-list">
<p id="agents-1"><a class="point-title" href="#agents-1">多 Agent 系统架构设计</a> <span>先决定谁能分派、谁能判断完成、谁拥有最终写入权。将通信拓扑与业务权限分别画图，检查是否存在越权路径。</span></p>
<p id="agents-2"><a class="point-title" href="#agents-2">Agent 角色定义与能力划分</a> <span>每个角色列出职责、允许工具、可见信息和必须拒绝的动作。角色名称只帮助理解，真正的边界由服务强制执行。</span></p>
<p id="agents-3"><a class="point-title" href="#agents-3">Agent 专业化分工</a> <span>按专用数据、评判标准或权限拆分角色。用同样任务测试通用角色与专业角色，比较新增质量和维护成本。</span></p>
<p id="agents-4"><a class="point-title" href="#agents-4">Agent 间任务分配</a> <span>拆出互不重叠的交付项，分配前检查可用能力与当前负载。任务被重新分派时撤销原执行者的提交资格。</span></p>
<p id="agents-5"><a class="point-title" href="#agents-5">Agent 间消息通信</a> <span>消息附运行编号、父任务、输入版本、消息 ID 和截止时间。接收者丢弃重复消息并拒收过期版本。</span></p>
<p id="agents-6"><a class="point-title" href="#agents-6">Agent 协作与结果共享</a> <span>共享结构化产物和证据引用，减少复制完整对话。结果存储设定读写范围，敏感资料只给确需的角色。</span></p>
<p id="agents-7"><a class="point-title" href="#agents-7">Agent 状态同步</a> <span>同一状态字段指定写入者，其他角色提交变更建议。并发更新发生冲突时，读取最新版本后重新计算。</span></p>
<p id="agents-8"><a class="point-title" href="#agents-8">Agent 任务调度</a> <span>等待依赖的角色先释放执行资源。调度器限制全局并发、单租户额度和任务优先级，避免大任务挤占所有资源。</span></p>
<p id="agents-9"><a class="point-title" href="#agents-9">Agent 协作冲突处理</a> <span>先比对双方使用的证据与时间范围。口径不一致就重算，事实证据矛盾则提交裁决，不能简单按票数决定。</span></p>
<p id="agents-10"><a class="point-title" href="#agents-10">多 Agent 执行结果整合</a> <span>让汇总角色使用统一字段检查覆盖范围、重复结论与相互矛盾的断言。无法合并的部分保留各自出处。</span></p>
<p id="agents-11"><a class="point-title" href="#agents-11">Agent 生命周期和失败恢复</a> <span>创建角色时绑定任务和权限，到期释放资源。工作进程失联后从最近检查点恢复，回收遗留的执行租约。</span></p>
<p id="agents-12"><a class="point-title" href="#agents-12">协作过程权限与成本控制</a> <span>每个子任务领取有限调用额度，统计协调和汇总开销。角色之间的转交不能扩大原用户的权限范围。</span></p>
</div>

<h2 id="collaboration">四、多智能体协作模式</h2>

把协作模式分成调度方式和复核方式更容易选择。Supervisor 可以同时使用并行执行和顺序交接，Debate 与 Reflection 也可以只放在一个关键节点。

| 模式 | 如何分工 | 需要控制的成本或风险 |
| --- | --- | --- |
| Supervisor 主管调度 | 一个角色拆分、分发和收敛结果 | 主管上下文膨胀、单点等待 |
| Hierarchical 分层 | 各组有自己的调度者 | 多层转述造成信息丢失 |
| Sequential 顺序 | 上一步的产物成为下一步输入 | 早期错误沿链路放大 |
| Parallel 并行 | 独立分支同时执行后归并 | 慢分支拖延整体完成 |
| Group Chat 群组讨论 | 共享消息，多方轮流补充 | 发言轮次、重复内容、可见范围 |
| Handoff 任务交接 | 责任从一个角色移交给另一个 | 目标、状态或权限遗漏 |
| Debate 辩论 | 独立提出论据，按规则裁决 | 论证流畅度替代事实核查 |
| Reflection 反思修正 | 对照标准审查已有结果 | 重复修订却没有新证据 |

举一个估算并行收益的办法。三个独立步骤分别需要 2 秒、3 秒和 5 秒，顺序需要 10 秒。理想并行耗时由最慢的 5 秒决定。若调度和汇总又需要 3 秒，实际只省 2 秒。再叠加重试和额度限制，是否值得并行就要用测量结果决定。

<h3 id="collaboration-practice" class="practice-heading">八种协作方式的实施要点</h3>
<div class="point-list">
<p id="collaboration-1"><a class="point-title" href="#collaboration-1">Supervisor 模式</a> <span>主管维护待办和完成条件，子角色只处理分到的目标。检查主管是否重复派发同一件事，限制最大分派轮数。</span></p>
<p id="collaboration-2"><a class="point-title" href="#collaboration-2">Hierarchical 模式</a> <span>大任务分组后，各组向上提供摘要与证据入口。上层能够抽查原始产物，避免层层压缩丢掉例外条件。</span></p>
<p id="collaboration-3"><a class="point-title" href="#collaboration-3">Sequential 模式</a> <span>前一步输出稳定后再启动下一步。适合先抽取再验证的依赖链，上游重做时要标记哪些下游结果已失效。</span></p>
<p id="collaboration-4"><a class="point-title" href="#collaboration-4">Parallel 模式</a> <span>子任务互不依赖时同时启动。把最慢分支、汇总时间和并发费用一起计入比较，不能只看平均耗时。</span></p>
<p id="collaboration-5"><a class="point-title" href="#collaboration-5">Group Chat 模式</a> <span>指定发言顺序、允许参与者和终止规则。对长讨论分阶段形成决议，未确认意见不能直接进入业务结果。</span></p>
<p id="collaboration-6"><a class="point-title" href="#collaboration-6">Handoff 模式</a> <span>交接包携带未完成目标、已确认事实和工具回执。新角色接收成功后才变更负责人，防止两边同时执行。</span></p>
<p id="collaboration-7"><a class="point-title" href="#collaboration-7">Debate 模式</a> <span>先独立生成论据，再交叉质询来源。由事先定义的证据标准裁决，证据不够时允许保留分歧。</span></p>
<p id="collaboration-8"><a class="point-title" href="#collaboration-8">Reflection 模式</a> <span>复核者指出具体约束和未通过原因，执行者只修改对应部分。限制往返次数，防止互相反复改写。</span></p>
</div>

<h2 id="mcp">五、MCP 与外部系统集成</h2>

### Client 和 Server 各自做什么

宿主应用管理用户会话与运行策略，通过 MCP Client 连接提供能力的 Server。初始化后了解双方能力，再发现允许使用的工具、资源与模板。连接恢复或能力发生变化时，重新核对可用定义，避免继续按旧参数调用。

- **Tools** 提供可执行能力。名称、说明、参数 Schema 和结果结构共同决定工具能否被正确选择。
- **Resources** 让应用按标识读取上下文资料。读取时需要检查权限、时效和内容大小。
- **Prompts** 提供可以复用的提示词模板。应用决定何时采用、如何填充参数。

已有内部 API 可以先由适配器封装。多个应用需要共享发现与调用方式时，再用 MCP 暴露这些能力。接入 SaaS、企业微信或钉钉时，单独处理平台账号与内部身份的映射，不能把平台中展示的姓名直接当成内部账号。

### 把协议错误和业务错误分开

连接失败意味着暂时拿不到服务。参数不合约需要修正请求。业务拒绝需要解释原因。写入后响应丢失则要进入外部核对流程。记录服务、工具版本、请求标识、耗时和结果类别，就能分辨问题出在连接、调用还是外部业务。

<h3 id="mcp-practice" class="practice-heading">把外部能力接到工作流</h3>
<div class="point-list">
<p id="mcp-1"><a class="point-title" href="#mcp-1">MCP Client / Server 架构</a> <span>宿主管理会话与授权，客户端维护与服务端的连接。服务端公开能力，客户端根据已协商的能力决定哪些可用。</span></p>
<p id="mcp-2"><a class="point-title" href="#mcp-2">MCP Tools 工具注册与调用</a> <span>注册时给出名称、说明、参数结构和结果约定。调用前确认定义未变化，调用后区分协议失败和业务失败。</span></p>
<p id="mcp-3"><a class="point-title" href="#mcp-3">MCP Resources 资源访问</a> <span>使用资源标识读取指定版本的资料。读取时重新确认访问资格，并限制带入模型的内容体积。</span></p>
<p id="mcp-4"><a class="point-title" href="#mcp-4">MCP Prompts 提示词模板</a> <span>服务端可提供复用模板与所需参数。宿主应用选择模板版本，检查参数和输出用途后再组装消息。</span></p>
<p id="mcp-5"><a class="point-title" href="#mcp-5">MCP 服务发现与连接管理</a> <span>从受信配置取得服务地址，初始化后记录可用能力。断线重连时刷新清单，移除已撤销的工具。</span></p>
<p id="mcp-6"><a class="point-title" href="#mcp-6">企业内部 API 集成</a> <span>用适配器处理内部鉴权、业务状态码和字段映射。将调用者身份与原系统的审计记录关联起来。</span></p>
<p id="mcp-7"><a class="point-title" href="#mcp-7">SaaS 系统集成</a> <span>按组织保存授权范围与账户映射。令牌过期、配额不足和资源不可见要分别处理，避免重复请求放大限流。</span></p>
<p id="mcp-8"><a class="point-title" href="#mcp-8">企业微信、钉钉等平台集成</a> <span>校验回调来源，把平台用户映射为内部身份。消息 ID 用于去重，审批卡片还要校验当前待审版本。</span></p>
<p id="mcp-9"><a class="point-title" href="#mcp-9">第三方业务系统联动</a> <span>跨系统交换双方都能查询的业务编号。定期核对双方状态，标出只在一边成功的动作并安排补偿。</span></p>
<p id="mcp-10"><a class="point-title" href="#mcp-10">外部系统权限与安全控制</a> <span>只开放任务需要的服务和操作。凭据由宿主管理，模型输入、错误回显和追踪日志均不携带密钥。</span></p>
<p id="mcp-11"><a class="point-title" href="#mcp-11">MCP 服务可用性、超时和错误处理</a> <span>为连接、发现和实际调用分别计时。连续故障暂时停用该服务，保留待核对请求并提供人工入口。</span></p>
</div>

<h2 id="automation">六、自动化执行与人机协同</h2>

定时任务适合周期性同步，事件触发适合响应数据变化，用户动作适合启动一次交互任务。三种来源可以共用同一套执行入口。保存触发来源和事件编号，重复投递时返回已有任务，防止调度器和回调同时创建两次执行。

审批节点应展示操作对象、变化前后差异、预计影响和有效期。用户同意后，保存操作者、内容摘要和版本。执行前再次校验，审批过期或内容改变就返回确认界面。等待期间释放工作进程，由事件唤醒任务。

外部写入使用稳定的幂等键。请求发出后结果未知时，若渠道支持查单，先用渠道认可的凭据查询。如果查不到结果，只有外部系统明确支持安全的重复提交，才可以自动重发。把核对结果同时写入运行记录并展示给用户。

### 报告已生成，微信通知却超时了

假设报告已经生成，消息也可能已经送到，但发送程序没收到回执。此时可以向用户显示「报告已生成，微信是否送达暂时无法确认」，并提供查看报告的入口。任务记录保持「已完成」，通知记录标为「待核对」。

先看渠道支持用哪个编号查单。以<a href="https://github.com/joinwell52-AI/weixin-bridge/blob/v0.3.3/core/ilink.mjs#L78-L95">微信桥 v0.3.3 的 iLink 发送函数</a>为例，请求带有 `client_id`。即使同步响应里有 `message_id`，这个函数也只把判定出的状态返回给上层。仅凭发出过 `client_id`，无法断定超时后能用它查到结果。

渠道支持查询且手里有对应编号时，核对原投递。查到渠道已受理，就补记回执，不能据此判定用户已读。确认投递失败且原因已消除，才单独补发通知，报告无需重新生成。渠道不支持查询或缺少查单凭据时，保留「待核对」状态。

如果用户了解重复收到消息的可能性后仍要求再发一次，就给这次补发分配新编号，并关联原投递。原回执晚到时，只有能凭投递编号或渠道返回的关联标识匹配到原记录，才能更新那次发送的状态。无法匹配就保留待核对，别按回执到达的先后顺序猜测。

### 用户只确认了一次补发，为什么系统可能再发两份？

假设原投递 A 超时。用户点了一次「确认补发」，服务端已经创建了补发 B，但确认页面没收到响应，又提交了一次。若每次提交都生成新的投递编号，队列里就会多出一条 C。

给这次确认分配一个稳定的确认编号，页面重试时沿用它。可以在数据库里给「租户、操作者、确认编号」加唯一约束，把原始投递编号、附件版本和收件范围绑定到这次确认，在同一事务里保存确认记录并创建补发。重复提交时，服务端核对请求仍指向 A，再返回已有的 B。如果有人拿同一次确认去补发 B，就拒绝这次请求。

验收时可以故意丢掉第一次确认响应，再提交一次，检查两次请求是否指向同一条 B，队列里是否只新增了一条记录。这项检查只能验证本地入队次数，不能证明用户实际收到了几份。

如果补发的是报告附件，还要核对文件内容。比如当天重新生成的报告也叫 `report.pdf`，直接按文件名读取就可能发错版本。<a href="https://github.com/joinwell52-AI/weixin-bridge/blob/v0.3.3/core/delivery-history.mjs#L125-L216">微信桥 v0.3.3 的补发实现</a>会把待发文件的内容摘要与原件记录比对，缺少原摘要或内容不一致时停止补发。

<h3 id="report-case">把一次补发做成可以重放的测试</h3>

用周报 R17 做一次故障演练。原投递 A 结果未知，用户看过重复收件提醒后确认补发，确认编号为 C8。第一次请求提交成功，但测试程序故意丢弃响应。

| 再次到达的请求 | 预期结果 | 新增投递数 |
| --- | --- | ---: |
| 同一用户、C8、原投递 A、同一附件与收件范围 | 返回已有的补发 B | 0 |
| 沿用 C8，把原投递换成 B | 拒绝，确认对象不符 | 0 |
| 沿用 C8，把附件换成新版本 | 拒绝，要求重新确认 | 0 |

还要测试两个请求同时到达。先查后写的两个请求可能同时查到空记录。让数据库保证唯一性，在同一事务里创建确认记录和待发记录。发生冲突时读取已提交的结果，核对确认内容后才返回 B。

可以用[双库恢复实验](/assets/examples/agent-engineering/durable_receipts.py)观察类似的故障。下载后运行 `python durable_receipts.py`。脚本用本地 SQLite 模拟草稿写入，在目标库提交后让子进程退出。恢复前后的版本都应为 8，回执数都为 1，任务状态从 `approved` 变为 `complete`。实验里的目标库支持按操作编号查回执，接入真实渠道时要先确认它提供同样的能力。接着检查[页面重连后的状态](/agent-engineering/evaluation-deployment/#report-case)。

<h3 id="automation-practice" class="practice-heading">从触发事件到可靠交付</h3>
<div class="point-list">
<p id="automation-1"><a class="point-title" href="#automation-1">自动任务触发</a> <span>把触发条件写成可复验事件，包含来源、事件 ID、发生时间和目标对象。重复收到时关联已有运行。</span></p>
<p id="automation-2"><a class="point-title" href="#automation-2">定时任务调度</a> <span>明确时区、计划时间、上次完成时间与错过任务后的补跑规则。上次还在执行时决定跳过或排队。</span></p>
<p id="automation-3"><a class="point-title" href="#automation-3">事件驱动执行</a> <span>先持久化收到的事件再确认接收，按事件 ID 去重。乱序事件根据业务版本判断能否继续处理。</span></p>
<p id="automation-4"><a class="point-title" href="#automation-4">Human-in-the-loop 人工介入</a> <span>需要人提供缺失信息时保存现场，展示已确认的内容。用户补充后只重新执行受影响的部分。</span></p>
<p id="automation-5"><a class="point-title" href="#automation-5">关键任务人工审批</a> <span>审批页面展示动作、依据与影响。保留审核结果和理由，拒绝之后进入明确终态或修改流程。</span></p>
<p id="automation-6"><a class="point-title" href="#automation-6">高风险操作二次确认</a> <span>临近执行时重新展示不可撤回的部分。参数、目标或权限范围变化后，前一次确认不能沿用。</span></p>
<p id="automation-7"><a class="point-title" href="#automation-7">失败重试与异常恢复</a> <span>恢复前检查失败发生在发送前、发送中还是已收到回执后。三种情况分别适合重发、核对和补记本地状态。</span></p>
<p id="automation-8"><a class="point-title" href="#automation-8">执行状态反馈</a> <span>界面区分排队、执行、等待操作和待核对，给出下一步可采取的动作。未知进度时不要编造百分比。</span></p>
<p id="automation-9"><a class="point-title" href="#automation-9">任务结果通知</a> <span>单独保存投递状态。回执丢失时先核对，确认投递失败后再单独补发通知。用户可通过任务号取回已完成的结果。</span></p>
<p id="automation-10"><a class="point-title" href="#automation-10">自动化执行日志记录</a> <span>记录触发来源、节点输入版本、状态迁移、操作者和回执标识。按时间排序后能解释每一步为何发生。</span></p>
<p id="automation-11"><a class="point-title" href="#automation-11">外部副作用操作的幂等性控制</a> <span>用业务对象、动作和目标版本生成稳定键，结合唯一约束与下游查单能力。并发提交时核查外部只有一次预期变化。</span></p>
</div>

<h2 id="stack">七、核心技术栈</h2>

编排框架、消息队列和定时器解决三个不同问题。框架描述任务如何流转，队列保存需要处理的工作，定时器决定何时产生工作。先明确故障时由哪一层恢复，避免每一层都自动重试。

<table class="stack-table">
<thead><tr><th>技术方向</th><th>备选工具与方法</th><th>选型与验证</th></tr></thead>
<tbody>
<tr id="stack-1"><th scope="row">Workflow 编排</th><td>LangGraph、Dify、n8n</td><td>对同一带人工暂停的流程分别试验 LangGraph、Dify 或 n8n，比较版本管理、调试与恢复的实际工作量。</td></tr>
<tr id="stack-2"><th scope="row">多智能体框架</th><td>AutoGen、CrewAI、LangGraph</td><td>用相同的角色、工具与预算测试 AutoGen、CrewAI 或 LangGraph，比较可见消息、并发控制与失败处理。</td></tr>
<tr id="stack-3"><th scope="row">Agent 协作</th><td>Supervisor、Handoff、Group Chat</td><td>需要统一调度先选主管模式，责任明确转移用交接，确实需要多方讨论时才保留群组会话。</td></tr>
<tr id="stack-4"><th scope="row">MCP 协议</th><td>MCP SDK、MCP Server、MCP Client</td><td>用一对最小客户端与服务端验证能力发现、调用和断线重连，记录支持的协议版本与能力差异。</td></tr>
<tr id="stack-5"><th scope="row">任务队列</th><td>Celery、Redis、RabbitMQ</td><td>用 Celery 管理后台执行，按消息保留、确认语义和现有运维能力选择 Redis 或 RabbitMQ。</td></tr>
<tr id="stack-6"><th scope="row">定时调度</th><td>APScheduler、Celery Beat</td><td>单进程作业可评估 APScheduler；使用 Celery Beat 时明确调度实例归属，避免多实例重复派发。</td></tr>
<tr id="stack-7"><th scope="row">事件驱动</th><td>Kafka、RabbitMQ</td><td>需要事件回放时关注 Kafka 的保留和消费位置；任务分发则重点测试 RabbitMQ 的确认与失败处理。</td></tr>
<tr id="stack-8"><th scope="row">外部系统集成</th><td>REST API、Webhooks</td><td>REST 适合主动取数，Webhook 适合接收变化通知。为丢失回调准备定期查询核对。</td></tr>
</tbody></table>

<h2 id="deliverables">八、阶段交付成果</h2>

一份可以交接的工作流包含节点契约、状态图、版本规则、失败分支和运行样本。把工具服务列表、MCP 接入配置说明、人工审批记录及恢复操作放到同一份工程文档中。

如果采用多智能体，再附角色权限表、消息样本、汇总规则和与单 Agent 基线的对照结果。若没有可量化的收益，保留较简单的执行结构，并记录这次比较得出的结论。

<h3 id="deliverables-practice" class="practice-heading">交付时要附上什么</h3>
<div class="point-list">
<p id="deliverables-1"><a class="point-title" href="#deliverables-1">可视化或代码化自动化工作流</a> <span>交付可运行定义和样本数据。流程图标出各节点输入、出口条件、超时与恢复位置。</span></p>
<p id="deliverables-2"><a class="point-title" href="#deliverables-2">多 Agent 协作系统</a> <span>保存角色定义、共享状态、任务分配和合并结果，附上相同任务与单角色方案的质量和成本对比。</span></p>
<p id="deliverables-3"><a class="point-title" href="#deliverables-3">MCP 工具服务平台</a> <span>交付可发现的工具清单、授权说明、错误契约和联调环境，提供不产生真实外部变化的测试调用。</span></p>
<p id="deliverables-4"><a class="point-title" href="#deliverables-4">外部业务系统集成接口</a> <span>逐个列明接口的维护方、请求标识、速率限制、重复调用语义与回执查询方式。</span></p>
<p id="deliverables-5"><a class="point-title" href="#deliverables-5">人工审批和异常恢复机制</a> <span>准备等待、驳回、过期和恢复样本。演练重启服务后，原审批凭据仍能被校验或恰当拒绝。</span></p>
<p id="deliverables-6"><a class="point-title" href="#deliverables-6">复杂业务流程自动化执行案例</a> <span>用一条含并行、循环和人工判断的流程交付完整轨迹，附上每个节点的预期结果与实际差异。</span></p>
</div>

<h2 id="acceptance">九、阶段验收要点</h2>

挑三处中断执行。并行分支只完成一半时，恢复后应只补缺少的结果。审批等待期间升级服务，旧任务应能找到兼容的状态定义。外部操作成功但本地未保存回执时，恢复应先核对外部事实。

<h3 id="acceptance-practice" class="practice-heading">如何逐项验证</h3>
<div class="point-list">
<p id="acceptance-1"><a class="point-title" href="#acceptance-1">工作流节点输入输出清晰且可校验</a> <span>给相邻节点注入缺字段、错单位和旧版本输入，检查错误是否在边界被发现，后继动作是否阻止。</span></p>
<p id="acceptance-2"><a class="point-title" href="#acceptance-2">工作流支持条件分支、并行、重试和恢复</a> <span>让并行分支乱序完成，再主动中断其中一个。恢复时已完成的分支不应重复产生业务影响。</span></p>
<p id="acceptance-3"><a class="point-title" href="#acceptance-3">多 Agent 角色职责明确，协作结果可追踪</a> <span>从汇总结论回查角色、任务消息、输入版本与证据，能明确由谁提交和核对。</span></p>
<p id="acceptance-4"><a class="point-title" href="#acceptance-4">外部工具调用经过权限控制</a> <span>以权限不同的两个身份调用相同工具，检查拒绝发生在外部调用之前，并留下审计结果。</span></p>
<p id="acceptance-5"><a class="point-title" href="#acceptance-5">高风险操作支持人工审批</a> <span>先审批后改动参数，验证执行时要求重新确认。过期、拒绝和未经批准的动作均不得发出。</span></p>
<p id="acceptance-6"><a class="point-title" href="#acceptance-6">失败场景不会造成重复执行或数据不一致</a> <span>模拟写入成功但响应丢失，分别核对业务系统、任务库与通知记录，确认恢复过程没有重复操作。</span></p>
</div>

对每次演练检查最终状态、外部记录条数、实际费用、审批人和关键事件顺序。再用同一批任务比较单 Agent 与多角色方案的质量、完成时长和人工干预率。进入[系统集成、测试与部署](/agent-engineering/evaluation-deployment/)时，这些演练就可以作为端到端回归用例。
