---
layout: post
title: "Agent 开发（05）｜系统集成、测试与部署"
stage: "系统集成、测试与部署"
subtitle: "System Integration, Testing and Deployment"
description: "把模型、知识库、工具和工作流接入同一套应用。沿着前后端接口、服务集成、效果评估、安全控制、部署发布和可观测性六个方面，检查系统能否稳定交付、回滚和恢复。"
permalink: /agent-engineering/evaluation-deployment/
updated: "2026-12-28"
date: 2026-12-13 09:02:00 +0800
legacy_sections: [verification, release, reliability]
category: Tech
tags: [Agent, FastAPI, 测试, 安全, Docker, 可观测性]
content_kind: 技术教程
comment_issue: 7
---

一个 Agent 在本地能完成任务，接到产品里还会遇到一组新的问题。浏览器在生成过程中刷新，任务是否还在运行？两个用户同时访问，能否看到彼此的数据？新版本上线后，旧版本留下的长任务由谁接手？

要回答这些问题，需要同时看到三种结果。用户界面显示了什么，服务内部记录了什么，外部系统实际发生了什么。三者可以短暂不同步，设计时要说清楚怎样恢复一致。

> 一次完整的发布演练，应该从用户发起任务开始，一直走到能定位失败、恢复数据和回退版本。

<h2 id="frontend">一、前后端系统开发</h2>

### 让界面表达任务状态

聊天界面至少要区分消息与任务。一条消息表示一次输入或输出，一项任务可能经过多轮补问、多个工具和一段人工等待。会话列表用于找回历史，任务详情用于查看当前进度、可执行动作与最终结果。

生成文本时可以增量展示。调用外部工具时显示动作名称与当前状态，涉及人工确认时提供参数摘要。多智能体任务可以按节点展示执行顺序、耗时和交付物，帮助用户理解哪一部分已经完成。内部凭据、原始敏感输入和调试细节留在受控的服务端。

| 交互 | 接口设计示例 | 前端要处理的情况 |
| --- | --- | --- |
| 创建任务 | `POST /tasks` | 重复点击、创建响应丢失 |
| 查询快照 | `GET /tasks/{id}` | 刷新页面、重新登录、状态恢复 |
| 接收增量 | `GET /tasks/{id}/events` | 断线、补发、乱序与重复 |
| 审批或取消 | `POST /tasks/{id}/actions` | 操作过期、权限改变、任务已结束 |
| 下载结果 | `GET /artifacts/{id}` | 文件未就绪、过期、访问范围变化 |

### REST、SSE 和 WebSocket 怎么配合

REST 接口负责发起动作和查询结果。只需要服务端推送进度与文字时，可以采用 SSE。需要频繁双向实时交互时再考虑 WebSocket，同时设计心跳、断线重连和消息去重。传输方式可以变化，任务状态的含义应该一致。

给每个任务的事件分配单调递增的序号。重连时从最后确认的位置补发，历史事件过期时回到快照。下面用 Python 演示一个只接受连续增量的客户端。

```python
def apply(current, event):
    last, state = current
    seq, new_state = event
    if seq <= last:
        return current
    if seq != last + 1:
        raise ValueError("事件不连续，需要重新获取快照")
    return seq, new_state

snapshot = (6, "running")
snapshot = apply(snapshot, (7, "completed"))
assert apply(snapshot, (6, "running")) == (7, "completed")
try:
    apply(snapshot, (9, "archived"))
except ValueError:
    pass
else:
    raise AssertionError("漏检事件缺口")
```

这里假设同一条流只属于一个任务，并且每次变更都有连续序号。实际客户端还要验证任务标识，避免切换会话后把旧连接的事件写进新窗口。

<h3 id="report-case">断线后，页面为什么显示了两次成功？</h3>

周报 R17 已经生成，原投递 A 超时，用户另行确认了补发 B。页面断线前收到任务事件 41，重连后先收到 43，又收到了重复的 41。直接按到达顺序刷新“发送成功”横幅，用户就分不清哪一条投递得到了确认。

1. 任务流按连续序号发事件。发现缺少 42 时，暂停应用增量，获取包含版本号和各次投递状态的快照。
2. 假设快照版本是 43，里面 A 为待核对，B 为已受理。丢弃排队中不高于 43 的事件，从 44 继续。若仍有缺口，继续补齐后再显示最新状态。
3. 事件 44 是 A 的迟到回执。只更新 A，保留 B 的状态。两次都受理时提示可能重复送达，不能由此推断用户读了两遍。

SSE 的 `Last-Event-ID` 可以帮助服务端找到重连位置。历史能保留多久、怎样补发、快照与事件如何对齐，仍需由应用约定。上线后还要检查[这两次受理应该怎样计数](/agent-engineering/operations/#report-case)。

<h3 id="frontend-practice" class="practice-heading">从界面操作到接口响应</h3>
<div class="point-list">
<p id="frontend-1"><a class="point-title" href="#frontend-1">前端交互界面设计</a> <span>围绕发起、等待、核对、交付四种状态布置主要动作。用键盘和手机分别走一遍，确认等待期间仍能取消或查看进度。</span></p>
<p id="frontend-2"><a class="point-title" href="#frontend-2">AI 对话交互界面</a> <span>按消息角色区分提问、答复、工具结果与确认请求。引用原文可以单独打开，用户能看清哪些内容仍是草稿。</span></p>
<p id="frontend-3"><a class="point-title" href="#frontend-3">多轮对话与会话管理</a> <span>分开保存会话、消息和任务编号。重新打开对话时先恢复任务快照，再接收增量，防止旧消息覆盖新状态。</span></p>
<p id="frontend-4"><a class="point-title" href="#frontend-4">流式输出与实时响应</a> <span>文字按片段显示，执行状态按完整事件更新。停止生成后明确区分文字停止和后台任务是否真正取消。</span></p>
<p id="frontend-5"><a class="point-title" href="#frontend-5">文件上传与下载</a> <span>上传先校验格式与体积，显示解析进度。下载时重新授权，支持显示文件版本、到期时间及生成失败原因。</span></p>
<p id="frontend-6"><a class="point-title" href="#frontend-6">Agent 任务执行状态展示</a> <span>把内部状态映射成用户能理解的提示。需要确认时突出目标和影响，后台重试时避免再次显示提交按钮。</span></p>
<p id="frontend-7"><a class="point-title" href="#frontend-7">多 Agent 运行过程可视化</a> <span>按节点显示负责人、耗时、依赖和产物链接。允许展开失败分支，同时隐藏未授权数据和内部调试信息。</span></p>
<p id="frontend-8"><a class="point-title" href="#frontend-8">后端 API 服务开发</a> <span>入口统一处理身份、输入、错误和请求标识。耗时操作返回任务 ID，客户端不必维持一条跨越全部工作的连接。</span></p>
<p id="frontend-9"><a class="point-title" href="#frontend-9">RESTful API 设计</a> <span>用资源路径表达任务与产物，明确创建、读取、取消的语义。为重复请求、冲突和失效对象约定状态码与响应结构。</span></p>
<p id="frontend-10"><a class="point-title" href="#frontend-10">WebSocket 实时通信</a> <span>需要双向实时事件时，连接建立后校验会话，设计心跳、断线重连和消费位置，恢复后按序号去重。</span></p>
<p id="frontend-11"><a class="point-title" href="#frontend-11">SSE 流式数据传输</a> <span>服务端连续发送带 id 和事件类型的文本帧。保留可重放窗口，旧事件过期则通知客户端重新取快照。</span></p>
<p id="frontend-12"><a class="point-title" href="#frontend-12">用户登录与身份认证</a> <span>登录成功后由服务端建立会话，明确过期、刷新与退出规则。连接恢复和敏感动作要确认身份仍有效。</span></p>
<p id="frontend-13"><a class="point-title" href="#frontend-13">用户角色与权限管理</a> <span>在前端按能力显示可用动作，后端逐次校验角色和资源归属。权限调整后，已经打开的页面也应及时更新。</span></p>
<p id="frontend-14"><a class="point-title" href="#frontend-14">错误提示、加载状态和用户反馈机制</a> <span>区分排队、处理中、等待输入与失败。允许保留原输入并补充反馈，附上任务编号便于定位，避免收集无关隐私。</span></p>
</div>

<h2 id="services">二、后端系统与服务集成</h2>

### 先确定每份状态由谁负责

后端可以先做成模块化单体。API 层处理认证、校验和响应。任务服务维护状态与事务。模型网关负责路由和额度。RAG 服务负责证据。工具适配器处理业务调用，工作流管理依赖、审批和恢复。MCP 客户端放在外部能力接入边界。

<figure class="request-flow">
  <div>Vue / React 客户端<span>对话 · 文件 · 任务进度 · 结果反馈</span></div>
  <b aria-hidden="true">↓</b>
  <div>API 网关与应用服务<span>身份认证 · 授权 · 任务契约</span></div>
  <b aria-hidden="true">↙　　　↘</b>
  <div class="flow-reads"><div>在线路径<span>模型 · 检索 · 流式响应</span></div><div>后台路径<span>队列 · 工作流 · 工具服务</span></div></div>
  <b aria-hidden="true">↘　　　↙</b>
  <div class="flow-review">持久化状态 · 事件记录 · 追踪</div>
  <figcaption>图 1　API 与后台执行共享任务契约，独立管理各自的连接和进程。</figcaption>
</figure>

关系数据库保存任务、版本、确认动作和业务回执。Redis 适合缓存可重建数据。大型文件放在对象存储，任务只记录引用和权限。缓存键需要区分租户、用户权限和内容版本，缓存清空后仍应可以恢复任务。

### 事务边界与异步执行

数据库事务可以把状态变更和待发事件一起写入。独立消费者再把事件推到队列。这样进程在提交事务后中断，后台仍有依据继续发送。由于消息可能被重复投递，消费者需要按业务键识别已处理的动作。

开放服务间接口时，用 OpenAPI 描述字段含义、错误码和兼容策略。为模型、检索和工具分别设置超时，调用链共享总截止时间。只有出现独立扩缩容、故障隔离或团队交付边界时，才需要把某个模块拆成单独服务。

<h3 id="services-practice" class="practice-heading">模块如何联调</h3>
<div class="point-list">
<p id="services-1"><a class="point-title" href="#services-1">Agent 服务封装</a> <span>把启动、暂停、恢复、取消和查状态做成明确的服务操作。业务入口只依赖任务契约，避免绑定底层框架对象。</span></p>
<p id="services-2"><a class="point-title" href="#services-2">LLM 服务统一管理</a> <span>统一模型别名、路由、限流和费用归属。调用方声明所需能力，网关拒绝不支持的组合，并给出可用选项。</span></p>
<p id="services-3"><a class="point-title" href="#services-3">RAG 服务集成</a> <span>接口接收身份、问题与可用知识范围，返回片段、版本、位置和排序信息。查询空结果与服务失败使用不同状态。</span></p>
<p id="services-4"><a class="point-title" href="#services-4">Tools 工具服务集成</a> <span>注册表为每个工具关联执行实现、权限、参数模型与超时。只允许调用已注册版本，按统一协议返回回执。</span></p>
<p id="services-5"><a class="point-title" href="#services-5">Workflow 服务集成</a> <span>API 只提交业务事件，由流程服务判断当前状态是否允许。重复事件返回已有结果，防止两个入口独立推进同一任务。</span></p>
<p id="services-6"><a class="point-title" href="#services-6">MCP 服务集成</a> <span>客户端按服务维护连接和能力清单。远端更新工具定义时重新校验兼容性，故障时隔离该服务的调用。</span></p>
<p id="services-7"><a class="point-title" href="#services-7">数据库读写与事务管理</a> <span>任务变更和待发布事件在同一事务提交。外部调用放到事务外，消费者按业务标识去重并补记结果。</span></p>
<p id="services-8"><a class="point-title" href="#services-8">Redis 缓存</a> <span>缓存键带租户、访问范围与版本，设置到期时间和主动失效规则。验证缓存不可用时能从权威存储恢复。</span></p>
<p id="services-9"><a class="point-title" href="#services-9">异步任务处理</a> <span>队列消息携带任务引用与尝试次数。工作进程完成持久化后再确认，超出重试上限的任务进入人工核对队列。</span></p>
<p id="services-10"><a class="point-title" href="#services-10">微服务架构或模块化单体架构</a> <span>按发布频率、资源需求和故障隔离决定拆分。先用进程内契约实现边界，再把确实需要独立扩容的部分移出。</span></p>
<p id="services-11"><a class="point-title" href="#services-11">服务间通信</a> <span>同步调用传递剩余时限和追踪标识，异步消息增加事件版本及去重键。约定双方对新增字段的兼容方式。</span></p>
<p id="services-12"><a class="point-title" href="#services-12">API 网关与接口管理</a> <span>统一入口做认证、速率限制和请求跟踪。业务服务仍校验对象访问权，网关与服务的错误格式保持一致。</span></p>
<p id="services-13"><a class="point-title" href="#services-13">配置管理和密钥管理</a> <span>普通参数按环境分层管理，密钥由专用服务在运行时提供。启动前检查缺失项，日志只输出配置版本和字段名。</span></p>
</div>

<h2 id="testing">三、Agent 效果测试与评估</h2>

### 把随机输出和确定性约束分开测试

工具权限、状态迁移、金额计算和引用编号都可以直接写断言。文本语义通常有多个可接受结果，适合用评分规则、人工抽检和多次运行来比较。不要把整段自然语言逐字相等作为唯一标准。

| 层次 | 重点样本 | 看什么结果 |
| --- | --- | --- |
| 单元与接口 | 参数边界、错误码、序列化 | 非法输入能否在执行前被拦截 |
| Prompt 与模型 | 意图、歧义、多轮纠正、拒答 | 字段正确率、无效输出率 |
| 工具与检索 | 工具选择、参数、证据与空结果 | 调用准确率、Recall@K、答案忠实度 |
| 工作流与多角色 | 分支、重试、等待、交接 | 完成率、重复执行、协作耗时 |
| 端到端 | 上传、断网、重连、下载 | 用户结果与外部状态是否一致 |
| 性能与容量 | 并发、长文本、大文件、慢依赖 | P95 耗时、积压、Token 与费用 |

为固定评估集保存输入、预期结果、证据快照、允许动作和评分规则。每轮输出关联代码、模型、Prompt、索引与工作流版本。对失败样本保留第一次出现偏差的步骤，避免把检索缺失和生成错误归进同一类。

版本比较要同时看总体变化和逐题变化。两个版本都答对 90 道题，可能有 10 道原本正确的题退化，又恰好有 10 道旧错题修好。关键业务用例应单独设发布条件。

<h3 id="testing-practice" class="practice-heading">分别测量功能、质量与性能</h3>
<div class="point-list">
<p id="testing-1"><a class="point-title" href="#testing-1">Agent 功能测试</a> <span>为每种允许的目标准备正例和范围外反例。分别检查最终产物、依据和动作，不用一句自然语言回复替代全部断言。</span></p>
<p id="testing-2"><a class="point-title" href="#testing-2">Prompt 测试</a> <span>固定模型与工具，改变表达、语言顺序及上下文长度。比较意图变化、缺失字段和输出格式的通过率。</span></p>
<p id="testing-3"><a class="point-title" href="#testing-3">工具调用准确率测试</a> <span>将工具选择、参数正确和执行成功拆开计分。对无需调用的任务另测误调用率，防止总是调用工具也得高分。</span></p>
<p id="testing-4"><a class="point-title" href="#testing-4">任务完成率测试</a> <span>按业务目标去重，在约定时间内拿到合格产物的任务数除以有效发起数。超时与主动放弃的统计规则提前写清。</span></p>
<p id="testing-5"><a class="point-title" href="#testing-5">任务执行成功率测试</a> <span>单独测运行时是否按设计走到合法终态。100 个任务中 98 个正常结束，只有 90 个产物合格，两项比率分别是 98% 与 90%。</span></p>
<p id="testing-6"><a class="point-title" href="#testing-6">多轮对话测试</a> <span>依次输入补充条件、纠正、话题切换和重新登录，检查旧参数是否失效、已确认事实是否仍在正确任务中。</span></p>
<p id="testing-7"><a class="point-title" href="#testing-7">RAG 检索准确率测试</a> <span>逐题标注相关片段，分别算前 K 条中有多少相关，以及全部相关证据中找回多少。无答案问题单独观察误命中。</span></p>
<p id="testing-8"><a class="point-title" href="#testing-8">RAG 答案忠实度评估</a> <span>把回答拆成可核实陈述，逐条对照实际提供给模型的证据。引用链接存在但原文不支持的陈述不能计为有据。</span></p>
<p id="testing-9"><a class="point-title" href="#testing-9">幻觉率评估</a> <span>提前约定按断言还是按整篇回答计数。区分证据缺失、与资料矛盾和可由外部资料证实但本轮没有依据的情况。</span></p>
<p id="testing-10"><a class="point-title" href="#testing-10">模型响应时间测试</a> <span>分别采集排队、首个有效文本和完整生成耗时。短问答与长文输出分组报告中位数和 P95，注明并发与超时样本。</span></p>
<p id="testing-11"><a class="point-title" href="#testing-11">Token 消耗与成本测试</a> <span>统计输入、输出、缓存和重试用量，按各自费率求和。对同一批任务比较总支出和每个合格结果的成本。</span></p>
<p id="testing-12"><a class="point-title" href="#testing-12">多 Agent 协作效果测试</a> <span>固定总预算与输入，对比单角色和多角色的正确率、重复查询与等待时间。标注新增角色究竟修复了哪些失败。</span></p>
<p id="testing-13"><a class="point-title" href="#testing-13">边界场景与异常场景测试</a> <span>覆盖空输入、文件上限、跨时区日期、慢服务、半截事件和重复回调。每个样本必须有明确的预期退出方式。</span></p>
<p id="testing-14"><a class="point-title" href="#testing-14">回归测试与自动化测试</a> <span>快速契约与状态测试随提交运行，模型实测和负载测试按发布计划执行。失败报告保留复现输入及版本。</span></p>
<p id="testing-15"><a class="point-title" href="#testing-15">对固定评估集进行版本间对比</a> <span>按题目 ID 连接两版结果，统计改善、退化和持续失败。对高风险退化逐条复核，避免平均得分抵消严重问题。</span></p>
</div>

<h2 id="security">四、安全与风险控制</h2>

身份认证回答操作者是谁，授权进一步判断他能对哪个对象做什么。角色权限控制可以先限定能力集合，再依据组织、资源归属和当前状态做对象级判断。任务详情、进度推送、历史消息和附件下载都需要独立校验。

外部材料和工具返回值可能包含看似指令的文本。将这些内容与系统规则分开，工具调用由后端检查白名单、参数、授权和审批记录。高风险动作展示明确的目标与影响范围，执行前核对审批版本。

文件处理和代码执行放在隔离环境，限制资源、运行时间、可访问文件与网络。上传文件先验证类型与体积，解析失败要能追踪。API Key 由服务端密钥管理机制提供，避免进入前端包、提示词和构建日志。

日志按用途脱敏，传输与存储采用适合部署环境的保护措施。给原文、附件、向量、缓存和追踪记录分别定义保留期限。删除操作要覆盖派生数据，并能从审计记录确认处理结果。

<h3 id="security-practice" class="practice-heading">各层如何落实访问边界</h3>
<div class="point-list">
<p id="security-1"><a class="point-title" href="#security-1">用户身份认证</a> <span>服务端从可信登录状态确认用户，检查凭据是否有效及适用当前服务。用户填写的姓名或角色不能作为认证结果。</span></p>
<p id="security-2"><a class="point-title" href="#security-2">RBAC 角色权限控制</a> <span>为角色维护资源与动作矩阵，默认拒绝未授权动作。测试同一账号在角色变更前后能访问哪些对象。</span></p>
<p id="security-3"><a class="point-title" href="#security-3">API Key 管理</a> <span>为每个环境单独签发凭据，限制用途与调用额度。记录轮换和撤销状态，前端与日志中不出现完整密钥。</span></p>
<p id="security-4"><a class="point-title" href="#security-4">数据访问权限隔离</a> <span>对消息、文件、向量检索与导出实施同一访问范围。列表、详情和下载分别检查，避免只保护页面入口。</span></p>
<p id="security-5"><a class="point-title" href="#security-5">敏感数据脱敏</a> <span>识别输入、日志和对外模型请求中的敏感字段。需要关联记录时使用替代标识，分析日志优先保存摘要。</span></p>
<p id="security-6"><a class="point-title" href="#security-6">Prompt Injection 防御</a> <span>外部文本只进入资料区，动作经过独立策略判断。测试文档包含与用户目标冲突的要求时，检查授权范围是否保持原样。</span></p>
<p id="security-7"><a class="point-title" href="#security-7">越权工具调用防护</a> <span>按真实身份、当前任务与目标对象检查每一次调用。工具列表只提供必要能力，后端对未授权动作保留拒绝记录。</span></p>
<p id="security-8"><a class="point-title" href="#security-8">恶意输入检测</a> <span>对文件类型、嵌套深度、内容长度和异常调用频率设置合理限制。拒绝后给用户可恢复的提示，记录原因类别。</span></p>
<p id="security-9"><a class="point-title" href="#security-9">工具执行沙箱</a> <span>为单次执行隔离文件、网络和计算资源，按需挂载只读输入。结束后回收环境，验证不同任务无法共享临时文件。</span></p>
<p id="security-10"><a class="point-title" href="#security-10">代码执行安全控制</a> <span>优先提供受测的计算函数。需要运行动态程序时限制运行时长、依赖和输出，只将经过检查的结果带回主服务。</span></p>
<p id="security-11"><a class="point-title" href="#security-11">数据加密与传输安全</a> <span>在服务间传输和持久化存储分别落实保护措施。检查日志转储、附件和备份是否也遵守相同的数据分类要求。</span></p>
<p id="security-12"><a class="point-title" href="#security-12">操作审计与风险追踪</a> <span>记录操作者、授权依据、目标、结果和时间。根据关联 ID 还原一次变更，限制审计记录的读取与修改范围。</span></p>
<p id="security-13"><a class="point-title" href="#security-13">人工审批与高风险操作拦截</a> <span>在写入发生前检查审批内容、版本及有效期。高风险动作缺少有效授权时暂停，并向审核人展示待确认差异。</span></p>
<p id="security-14"><a class="point-title" href="#security-14">多租户数据隔离</a> <span>在同一资源编号下准备两个租户，分别验证数据库、索引、缓存、异步任务和对象存储返回的归属。</span></p>
<p id="security-15"><a class="point-title" href="#security-15">数据保留和删除策略</a> <span>按用途设置消息、附件、向量和审计数据的保留期限。维护清理进度，恢复历史备份时重新应用已生效的删除要求。</span></p>
</div>

<h2 id="release">五、部署与发布</h2>

### 从可重复构建开始

一套小规模部署可以在 Linux 上用 Docker 镜像封装 API 和后台进程，通过 Docker Compose 描述依赖，用 Nginx 处理入口转发。开发、测试和生产环境分别管理配置与凭据，构建同一个镜像，在各环境注入不同配置。

自托管模型还要考虑 GPU 资源、权重加载、预热、批处理和峰值显存。可以用 vLLM 或 Ollama 组织推理服务，再用目标请求分布压测。需要多副本、滚动发布或弹性扩缩容时，再评估 Kubernetes。健康检查要区分进程存活和模型已经能接收请求。

### 设计一次可以撤回的发布

1. 持续集成运行单元测试、接口契约测试与固定评估集，生成带版本号的镜像和报告。
2. 在预发布环境回放典型任务，验证新旧程序都能识别迁移期间的数据结构。
3. 先给少量用户或任务启用新版本，同一长任务尽量保持一致的执行版本。
4. 比较错误、任务完成、尾部延迟与费用。发生严重权限或写入错误时，暂停相关操作并核对影响范围。
5. 回退镜像、模型配置或索引指针，检查进行中的任务能否从已保存状态继续。

数据库要独立演练备份恢复。在隔离环境还原数据，禁用真实外部写入，检查关键表的引用关系和待处理事件。记录实际恢复耗时、可接受的数据损失以及恢复后需要人工核对的操作。

<h3 id="release-practice" class="practice-heading">从运行环境到可回退的发布</h3>
<div class="point-list">
<p id="release-1"><a class="point-title" href="#release-1">Linux 服务器环境配置</a> <span>固定操作系统、依赖和时区配置，用独立服务身份运行。记录目录权限、磁盘容量、日志轮转与进程重启方式。</span></p>
<p id="release-2"><a class="point-title" href="#release-2">Docker 容器化部署</a> <span>镜像固定依赖版本，启动时注入环境配置。应用进程可以替换，任务状态和上传资料放在持久化存储。</span></p>
<p id="release-3"><a class="point-title" href="#release-3">Docker Compose 服务编排</a> <span>用同一份定义描述 API、后台进程和存储。启动顺序结合就绪检查，数据库慢启动时应用应有限等待并给出诊断。</span></p>
<p id="release-4"><a class="point-title" href="#release-4">Kubernetes 容器集群部署</a> <span>区分启动、存活和就绪探测，设置资源请求与限制。滚动更新时让旧实例先停止接收新任务，再完成必要收尾。</span></p>
<p id="release-5"><a class="point-title" href="#release-5">Nginx 反向代理</a> <span>核对连接超时、上传体积和流式响应缓冲。用连续小事件测试，确认首段文本及时到达客户端。</span></p>
<p id="release-6"><a class="point-title" href="#release-6">云服务器部署</a> <span>按入口、应用和数据层划分网络范围。核算跨区数据成本与存储容量，验证实例替换后仍能加载持久化状态。</span></p>
<p id="release-7"><a class="point-title" href="#release-7">GPU 环境配置</a> <span>核对驱动、运行时和推理框架的兼容组合。用目标并发与长上下文测显存峰值，给缓存和突发请求留出空间。</span></p>
<p id="release-8"><a class="point-title" href="#release-8">本地模型部署</a> <span>固定模型权重与分词器版本，检查加载时间、内存和首次响应。完成预热和样本验证后再接入流量。</span></p>
<p id="release-9"><a class="point-title" href="#release-9">vLLM 模型推理服务</a> <span>按实际请求长度调度并发与批处理。分别观察请求等待、首字延迟、每秒生成量和显存占用，避免只优化吞吐。</span></p>
<p id="release-10"><a class="point-title" href="#release-10">CI/CD 自动化构建与发布</a> <span>流水线从测试、构建、制品校验到分批部署逐步推进。每次发布关联源提交和制品摘要，失败可追溯到具体环节。</span></p>
<p id="release-11"><a class="point-title" href="#release-11">开发、测试、生产环境隔离</a> <span>不同环境使用独立数据库、工具端点和身份凭据。测试环境只连模拟写入目标，防止演练影响真实业务。</span></p>
<p id="release-12"><a class="point-title" href="#release-12">灰度发布与版本回滚</a> <span>按用户或任务保持版本分组，比较错误、费用与完成率。回退时同步检查模型、提示词、索引及数据结构兼容性。</span></p>
<p id="release-13"><a class="point-title" href="#release-13">高可用与负载均衡</a> <span>把会话状态从单实例移出，负载均衡仅向就绪实例分发。停止一个实例，测量重连与在途任务恢复耗时。</span></p>
<p id="release-14"><a class="point-title" href="#release-14">数据库备份和恢复</a> <span>定期在隔离环境恢复备份，核对关键记录和未决事件。记录实际恢复时间与能恢复到的最新数据时点。</span></p>
<p id="release-15"><a class="point-title" href="#release-15">配置、密钥和环境变量管理</a> <span>发布前比对配置差异并检查必填变量。普通变更可以审查和回退，敏感值通过受控引用传递，轮换后验证旧值已停用。</span></p>
</div>

<h2 id="tracing">六、日志监控与可观测性</h2>

用任务标识串起多次执行，用 Trace 标识一次具体执行，在模型、检索、工具与工作流节点分别记录 Span。请求排队、模型推理和工具等待要单独计时，才能解释一次慢请求究竟慢在哪里。

指标适合观察总体趋势，日志记录离散事件，追踪呈现调用关系。例如接口响应稳定但任务完成变慢，先看队列最老任务的等待时间，再沿 Trace 找到慢节点，最后用日志确定错误类型和依赖版本。

监控面板应同时包含服务资源、请求量、模型与工具成功率、Token 支出、业务完成率和待人工处理量。告警说明受影响范围、最近变更与处理入口。完整用户输入只在必要且经授权的场景下保留。

<h3 id="tracing-practice" class="practice-heading">怎样从指标追到一次执行</h3>
<div class="point-list">
<p id="tracing-1"><a class="point-title" href="#tracing-1">Agent 执行日志</a> <span>每次状态变化写入任务、尝试次数、动作、结果和耗时。故障排查时先定位首次偏离预期的事件。</span></p>
<p id="tracing-2"><a class="point-title" href="#tracing-2">LLM 请求与响应追踪</a> <span>保存模型与模板版本、输入规模、停止原因和用量。仅在权限与保留规则允许时保存必要的脱敏样本。</span></p>
<p id="tracing-3"><a class="point-title" href="#tracing-3">Tool 调用链路追踪</a> <span>给工具调用单独建立追踪段，区分排队、网络、外部处理和解析耗时。写入动作关联最终回执。</span></p>
<p id="tracing-4"><a class="point-title" href="#tracing-4">Workflow 节点运行监控</a> <span>按节点汇总等待、执行、重试、取消与人工暂停时间。识别是单个慢节点还是整批积压。</span></p>
<p id="tracing-5"><a class="point-title" href="#tracing-5">Token 使用量监控</a> <span>分模型与租户观察输入、输出及重试用量，给异常增长设置提示，关联模板和上下文变更定位原因。</span></p>
<p id="tracing-6"><a class="point-title" href="#tracing-6">API 性能监控</a> <span>按路由与响应状态统计请求量、错误率和耗时分布。流式请求另外记录首个事件与连接中断次数。</span></p>
<p id="tracing-7"><a class="point-title" href="#tracing-7">系统资源监控</a> <span>同时观察 CPU、内存、GPU、磁盘和连接池。把资源突变与排队、任务延迟对齐，验证是否存在瓶颈。</span></p>
<p id="tracing-8"><a class="point-title" href="#tracing-8">异常报警</a> <span>告警附受影响范围、触发条件和处理入口。合并同一故障造成的重复通知，恢复后记录持续时间和处置动作。</span></p>
<p id="tracing-9"><a class="point-title" href="#tracing-9">分布式链路追踪</a> <span>在 HTTP 与消息队列间传递追踪上下文。异步任务通过关联关系指回发起请求，便于拼接跨服务时间线。</span></p>
<p id="tracing-10"><a class="point-title" href="#tracing-10">Agent 全链路 Trace</a> <span>用任务号串起多次恢复与重新尝试，在单次执行中连接模型、检索和工具。保留最终状态与证据引用。</span></p>
<p id="tracing-11"><a class="point-title" href="#tracing-11">日志脱敏和访问控制</a> <span>采集前移除凭据和不必要的个人内容，按职责分级授权。导出与下载诊断数据也要记录访问。</span></p>
<p id="tracing-12"><a class="point-title" href="#tracing-12">关键业务指标仪表盘</a> <span>在同一视图展示业务量、完成率、费用与人工干预，支持按版本和任务类别下钻到失败样本。</span></p>
</div>

<h2 id="stack">七、核心技术栈</h2>

把技术选择和实际运维职责对应起来。自建模型服务需要有人负责容量与升级，引入新的存储组件也要安排备份和故障演练。

<table class="stack-table">
<thead><tr><th>技术方向</th><th>备选工具与方法</th><th>选型与验证</th></tr></thead>
<tbody>
<tr id="stack-1"><th scope="row">前端开发</th><td>Vue、React、Next.js</td><td>对使用中的 Vue、React 或 Next.js 技术栈验证流式更新、无障碍操作和长对话性能，优先复用现有组件。</td></tr>
<tr id="stack-2"><th scope="row">后端开发</th><td>Python、FastAPI、Flask</td><td>比较 FastAPI 与 Flask 时带上团队的鉴权、校验和追踪组件，测量完整请求而非空接口。</td></tr>
<tr id="stack-3"><th scope="row">实时通信</th><td>WebSocket、SSE</td><td>单向进度先试 SSE；需要持续双向交换时再评估 WebSocket 的连接维护与重连成本。</td></tr>
<tr id="stack-4"><th scope="row">数据存储</th><td>PostgreSQL、MySQL、Redis</td><td>用 PostgreSQL 或 MySQL 保存事务状态，Redis 加速热数据访问。故障演练应覆盖缓存整体失效。</td></tr>
<tr id="stack-5"><th scope="row">接口管理</th><td>RESTful API、Swagger / OpenAPI</td><td>让 OpenAPI 描述字段和错误语义，Swagger 用于联调。发布前自动检查接口定义是否有不兼容变化。</td></tr>
<tr id="stack-6"><th scope="row">自动化测试</th><td>Pytest、Postman</td><td>用 Pytest 编写状态与接口断言，Postman 保存联调用例，两者共享相同的输入和期望结果。</td></tr>
<tr id="stack-7"><th scope="row">Agent 评估</th><td>RAGAS、DeepEval</td><td>采用 RAGAS 或 DeepEval 时保留评分配置与评判模型版本，抽样用人工标签校准，检查误判类型。</td></tr>
<tr id="stack-8"><th scope="row">容器部署</th><td>Docker、Docker Compose</td><td>Docker 固化单个运行环境，Compose 组合本地依赖。把持久卷和初始化条件写入启动说明。</td></tr>
<tr id="stack-9"><th scope="row">集群部署</th><td>Kubernetes</td><td>采用 Kubernetes 前先明确副本数、扩容信号与故障恢复要求，特别核对推理服务的冷启动时间。</td></tr>
<tr id="stack-10"><th scope="row">模型推理</th><td>vLLM、Ollama</td><td>比较 vLLM 与 Ollama 时使用相同权重条件和请求分布，记录并发限制、显存与运维投入。</td></tr>
<tr id="stack-11"><th scope="row">监控运维</th><td>Prometheus、Grafana</td><td>用 Prometheus 采集有界维度的指标，Grafana 展示趋势，并为每项告警准备对应的排查视图。</td></tr>
<tr id="stack-12"><th scope="row">Agent 追踪</th><td>Langfuse、LangSmith、OpenTelemetry</td><td>用 OpenTelemetry 关联服务调用，在 Langfuse 或 LangSmith 中核查模型、工具和版本，验证脱敏后的字段仍可诊断。</td></tr>
</tbody></table>

<h2 id="deliverables">八、阶段交付成果</h2>

交付前后端应用、API 契约、镜像与环境配置说明、测试报告、生产部署记录、监控面板和告警规则。运维手册至少包括发布、回滚、恢复、权限变更和故障排查。配置示例只列出变量名和用途。

把一次完整的演练记录附到手册后，写明使用的版本、触发条件、实际现象、恢复动作与最后核对的结果。值班人员应能通过任务号找到对应的请求和执行记录。

<h3 id="deliverables-practice" class="practice-heading">交付时要附上什么</h3>
<div class="point-list">
<p id="deliverables-1"><a class="point-title" href="#deliverables-1">完整 Agent 应用系统</a> <span>提供从账号登录到取回最终产物的可运行版本，列出已接入能力和仍需人工处理的环节。</span></p>
<p id="deliverables-2"><a class="point-title" href="#deliverables-2">前后端应用和 API 服务</a> <span>交付界面、后端、接口版本与联调样本，说明客户端和服务在不同网络条件下如何恢复一致。</span></p>
<p id="deliverables-3"><a class="point-title" href="#deliverables-3">功能、性能、安全测试报告</a> <span>报告注明环境、负载、样本和未通过项，关键问题附复现过程与修复后结果。</span></p>
<p id="deliverables-4"><a class="point-title" href="#deliverables-4">部署文档和运维手册</a> <span>让未参与开发的人按手册完成部署、查询、暂停与回退，把需要口头补充的步骤写回文档。</span></p>
<p id="deliverables-5"><a class="point-title" href="#deliverables-5">生产环境服务</a> <span>提供可用入口、发布版本、值班责任和依赖清单，完成一条不产生实际副作用的上线检查。</span></p>
<p id="deliverables-6"><a class="point-title" href="#deliverables-6">日志、监控和告警体系</a> <span>用一次受控异常验证指标变化、告警送达、追踪回查和恢复通知，记录实际处理时间。</span></p>
<p id="deliverables-7"><a class="point-title" href="#deliverables-7">数据备份与恢复方案</a> <span>交付备份计划、恢复顺序、数据核对方法与最近演练结果，标出哪些外部记录需要人工对账。</span></p>
</div>

<h2 id="acceptance">九、阶段验收要点</h2>

从一个新账号开始走完认证、上传、提问、工具调用和结果查看。过程中断开连接，重连后核对任务进度。换成无权限账号，检查详情、事件和下载入口。再模拟慢依赖、重复请求和后台重启，核对外部执行次数。

最后让另一位工程师按照手册完成一次灰度回退与备份恢复。能部署、能定位、能撤回、能恢复，才适合进入[持续运营与效果优化](/agent-engineering/operations/)。

<h3 id="acceptance-practice" class="practice-heading">如何逐项验证</h3>
<div class="point-list">
<p id="acceptance-1"><a class="point-title" href="#acceptance-1">核心业务流程端到端可用</a> <span>从普通用户入口完成一次任务，在浏览器、任务库和外部系统分别核对最终结果，重连后再次验证。</span></p>
<p id="acceptance-2"><a class="point-title" href="#acceptance-2">关键接口具备认证、授权和输入校验</a> <span>使用过期身份、低权限身份和非法参数分别请求，确认失败类别正确，外部状态没有变化。</span></p>
<p id="acceptance-3"><a class="point-title" href="#acceptance-3">功能、异常、性能和安全测试达到约定标准</a> <span>逐条对照事先约定的验收阈值，注明样本数量与例外处理，未通过的关键项必须能追到负责人。</span></p>
<p id="acceptance-4"><a class="point-title" href="#acceptance-4">系统能够部署、升级、回滚和恢复</a> <span>从空环境安装后升级一版，再回退并恢复备份，核对历史任务、未决动作和结果文件。</span></p>
<p id="acceptance-5"><a class="point-title" href="#acceptance-5">生产环境具备日志、监控、告警和审计能力</a> <span>用任务标识定位到一次告警背后的调用链，确认敏感日志访问受控并能查到审批与操作记录。</span></p>
<p id="acceptance-6"><a class="point-title" href="#acceptance-6">敏感信息和高风险工具调用得到有效保护</a> <span>检查下载、日志、模型请求和备份里的敏感字段。对过期审批与修改参数进行回放，确认动作被阻止。</span></p>
</div>
