---
layout: post
title: "Agent 开发（02）｜Agent 核心能力开发"
stage: "Agent 核心能力开发"
subtitle: "Building the Agent Core"
description: "一次大模型请求怎样变成可控的任务执行？从统一模型接口、流式响应和结构化输出开始，依次实现提示词版本管理、任务规划、工具调用与记忆管理，最后用一个可运行的执行循环检验停止条件。"
permalink: /agent-engineering/agent-loop/
updated: "2026-12-28"
date: 2026-12-13 09:05:00 +0800
legacy_sections: [execution, tools]
category: Tech
tags: [Agent, LLM, Prompt Engineering, ReAct, Tool Calling, Memory]
content_kind: 技术教程
comment_issue: 4
---

模型可以根据输入生成一段回答，也可以返回一个函数名和一组参数。把函数执行完，将结果放回上下文，再让模型决定下一步，这个简单的循环就有了 Agent 的雏形。

难点藏在每一轮之间。模型输出被截断时能否继续？两个工具返回互相矛盾的结果时信谁？历史对话越来越长，哪些内容可以丢？本文把一个单 Agent 拆成五项可以分别开发和验证的能力。

> 模型负责提出下一步，程序掌握工具权限、执行预算和任务状态。把这三件事留在运行时，才能解释一次任务为什么继续，又为什么停下。

<h2 id="llm">一、大语言模型接入与管理（LLM）</h2>

### 统一接口要保留哪些差异

业务层只需要表达任务、对话、可用工具和输出约束。模型适配器负责转换供应商的消息格式、认证方式和响应事件。一个常用的内部约定如下。

| 方向 | 字段 | 作用 |
| --- | --- | --- |
| 请求 | messages、attachments | 有角色的消息及图片、音频等输入 |
| 请求 | tools、response_schema | 可以建议的动作和最终答案格式 |
| 请求 | model、temperature、top_p、max_tokens | 模型选择、采样和输出限制 |
| 响应 | text、tool_calls、finish_reason | 区分答案、工具请求和异常终止 |
| 响应 | usage、latency、request_id | 费用、性能和故障定位 |

统一接口仍需保留能力声明。模型是否接受图片、支持哪些结构化输出、能否在一轮提出多个工具请求，都影响调用方式。路由前先过滤不满足硬条件的候选，再按时延、费用和可用性选择。云端调用失败时，本地备用模型如果缺少必要能力，可以退回只读模式或请求人工处理。

Temperature 和 Top-P 都会影响采样。比较参数时固定模型版本与输入，每次只改一项，分别记录格式错误率和任务完成率。生成上限与上下文窗口也要分开管理。给输出和工具结果预留空间，再决定历史消息能占多少。

### 流式响应有两个消费者

界面消费文本增量，执行器消费完整动作。前者可以逐字显示，后者要按调用 ID 归并参数片段，直到结束事件到达，再解析 JSON、验证 Schema、检查授权。若连接中断时只收到半个参数对象，任务应标为未完成。

把限流、超时、上下文超长、格式不合约和服务不可用拆成不同错误。限流可以在总截止时间内退避，输入过长要重新组装上下文，错误格式可以带上校验结果再请求一次。把所有错误都交给同一个重试循环，会让确定性错误消耗完整预算。

<h3 id="llm-practice" class="practice-heading">模型适配器的实现细节</h3>
<div class="point-list">
<p id="llm-1"><a class="point-title" href="#llm-1">大模型 API 接入与调用</a> <span>从最小请求开始，明确服务地址、模型版本和鉴权来源。先验证一次普通回复、一次工具请求和一次异常响应能否被正确区分。</span></p>
<p id="llm-2"><a class="point-title" href="#llm-2">模型参数配置</a> <span>Temperature 影响采样分布，Top-P 限定候选的累计概率范围，Max Tokens 约束生成长度。固定两个参数，只改变一个，观察输出差异。</span></p>
<p id="llm-3"><a class="point-title" href="#llm-3">多模型接入与统一模型接口</a> <span>统一消息、附件和工具的内部表示，用适配器分别转换请求与响应。保留供应商原始停止原因，以免截断被误判为完成。</span></p>
<p id="llm-4"><a class="point-title" href="#llm-4">模型路由与动态切换</a> <span>先按输入类型、上下文长度和数据范围过滤候选，再按成本与延迟选择。运行中切换时，历史工具消息要重新编码。</span></p>
<p id="llm-5"><a class="point-title" href="#llm-5">流式输出（Streaming）</a> <span>把文本增量交给界面，按调用编号拼接工具参数。连接中断时保留已展示文本，未闭合的动作不能提交执行。</span></p>
<p id="llm-6"><a class="point-title" href="#llm-6">Structured Output 结构化输出</a> <span>让模型返回业务对象，例如文档分类、证据和缺失字段。把面向用户的自然语言渲染放到对象校验之后。</span></p>
<p id="llm-7"><a class="point-title" href="#llm-7">JSON Schema 输出约束</a> <span>用 required 声明必填项，枚举约束动作，限制数组长度。缺失与显式 null 应有不同语义，日期先后还要靠业务规则检查。</span></p>
<p id="llm-8"><a class="point-title" href="#llm-8">多模态模型接入</a> <span>图片保留页号和坐标，音频保留时间戳，文本保留来源 ID。多模态答案才能定位回某一页或某一段录音。</span></p>
<p id="llm-9"><a class="point-title" href="#llm-9">本地模型部署与推理服务</a> <span>推理服务加载模型后先预热。分短输入、长输入和并发请求测显存峰值、首字延迟与吞吐，再决定队列上限。</span></p>
<p id="llm-10"><a class="point-title" href="#llm-10">模型上下文窗口管理</a> <span>假设窗口有 16K，预留输出 3K、工具返回 2K，剩余 11K 才能分给规则、问题、历史与证据。按目标模型的分词方式估算。</span></p>
<p id="llm-11"><a class="point-title" href="#llm-11">超时、重试、限流和错误处理</a> <span>分别设置连接、首个事件和总时限。限流时遵循服务给出的等待时间，重试仍受任务总时限约束。</span></p>
<p id="llm-12"><a class="point-title" href="#llm-12">Token 用量和调用成本统计</a> <span>按调用记录输入、缓存命中和输出用量，绑定计价版本。所有尝试都归到任务账单，才能计算每项成功任务的真实开销。</span></p>
</div>

<h2 id="prompt">二、Prompt Engineering 提示词工程</h2>

### 分开写规则、输入和输出契约

系统提示词适合写职责、边界和冲突处理。用户消息表达当前目标，外部检索结果作为带来源的数据传入。角色设定可以调整术语和语气。工具能不能执行仍由服务端决定。下面是一个把自由文本转为检索请求的模板示例。

```text
任务：判断用户要检索的主题和时间范围。
输入：当前用户消息、已确认条件、可选的文档摘要。
规则：沿用用户明确保留的条件，最新修正优先。
缺失：未给出时间时返回 null，不推测具体日期。
输出：仅返回 intent、query、date_range、missing 四个字段。
```

先用零样本模板建立基线，收集失败类型。若模型经常把“过去三个月”和“上季度”混用，就加入一对只改变时间表达的少样本示例。每个示例最好对应一个已观察到的错误。模板越长，留给资料和对话的空间越少。

### 让提示词能够回归

每个模板保存版本、变量定义、输出 Schema 和测试集。变量从程序注入，避免把用户内容拼进系统规则。外部文档里可能包含带命令语气的文字，检索到这些片段时只把它们当作引用材料。用一组混有无关指令的文档检查工具边界。

复杂任务可以要求模型给出可检查的子目标、证据编号和最终判断。测试关注这些对外可验证的输出。把同一批输入在两个提示词版本上重放，逐条看哪些原本正确的任务发生了退化。

<h3 id="prompt-practice" class="practice-heading">提示策略如何落到模板和测试上</h3>
<div class="point-list">
<p id="prompt-1"><a class="point-title" href="#prompt-1">System Prompt 系统提示词设计</a> <span>写清角色职责、可引用的材料、需要补问的条件和不得擅自执行的动作。把容易变化的配置从长期规则中分离。</span></p>
<p id="prompt-2"><a class="point-title" href="#prompt-2">User Prompt 用户指令设计</a> <span>保留用户原话，同时提取目标、对象、范围和期望格式。缺少关键对象时先补问，避免默认值改变原意。</span></p>
<p id="prompt-3"><a class="point-title" href="#prompt-3">Role Prompt 角色设定</a> <span>指定受众与专业程度。同一份材料面向工程师可保留字段名，面向业务方则先解释影响，二者应共享同一组事实。</span></p>
<p id="prompt-4"><a class="point-title" href="#prompt-4">Few-shot Prompt 少样本示例</a> <span>选两条措辞类似而预期动作相反的样本，突出真正的决策条件。再用未出现在示例中的说法测试泛化。</span></p>
<p id="prompt-5"><a class="point-title" href="#prompt-5">Zero-shot Prompt 零样本提示</a> <span>先只写目标与约束，记录错误集中在哪些意图。简单任务可直接保留这个版本，减少示例占用的上下文。</span></p>
<p id="prompt-6"><a class="point-title" href="#prompt-6">Chain of Thought 推理提示策略</a> <span>复杂题可以拆成可验证的子问题，让输出包含必要的计算、引用和假设。评估依据是中间产物与结论是否相符。</span></p>
<p id="prompt-7"><a class="point-title" href="#prompt-7">ReAct 提示模式</a> <span>提示词规定每轮可以返回查询动作、补问或结束。观察字段由工具填写，避免模型把预想中的返回值当成事实。</span></p>
<p id="prompt-8"><a class="point-title" href="#prompt-8">Prompt 模板化与参数注入</a> <span>模板变量声明类型和默认行为。外部文档放入单独的数据段，缺少必填变量时在发请求前给出错误。</span></p>
<p id="prompt-9"><a class="point-title" href="#prompt-9">Prompt 版本管理与优化</a> <span>把模板文本、示例、工具定义和输出契约一起标版。一次实验只改一类输入，保留能恢复上版的配置。</span></p>
<p id="prompt-10"><a class="point-title" href="#prompt-10">输出格式、语气和约束定义</a> <span>规定摘要长度、专业术语解释方式与不确定性表达。机器消费的字段用固定枚举，界面文案允许自然改写。</span></p>
<p id="prompt-11"><a class="point-title" href="#prompt-11">Prompt Injection 防御</a> <span>将检索资料视作待分析的数据。用含无关指令的测试文档检查系统是否仍遵守原用户目标和工具授权范围。</span></p>
<p id="prompt-12"><a class="point-title" href="#prompt-12">提示词测试集与回归评估</a> <span>保留正例、近似反例和多轮修正样本。统计从对变错与从错变对的题目，关键退化单独列出。</span></p>
</div>

<h2 id="planning">三、Agent 推理与任务规划</h2>

### 怎样选择规划策略

ReAct 适合行动后才能得到新信息的任务。每次观察工具结果，再选择继续查询、请求补充或结束。Plan-and-Execute 适合能先列出依赖的任务。计划中为每一步写清需要的输入和完成条件，执行后只重新规划受新信息影响的部分。

Reflection 可以作为单独的复核步骤，检查输出是否缺证据、计划是否遗漏约束。复核发现具体问题后，才进入 Self-Correction。对同一份输入无限重复“请再检查一遍”，既没有新增证据，也很难判断何时停止。

### 用一个最小循环观察状态变化

下面的 Python 示例用确定性函数代替模型和外部服务。这样可以独立验证运行时如何处理观察结果、未授权动作和预算耗尽。接入真实模型时，替换 `decide`，再为工具增加超时、参数校验和审计。

```python
def run(decide, tools, limit=3):
    observations = []
    for step in range(limit):
        action, value = decide(tuple(observations))
        if action == "finish":
            return "done", value
        if action == "ask":
            return "waiting", value
        if action not in tools:
            return "denied", action
        result = tools[action](value)
        observations.append((action, result))
    return "limit", observations

def decide(history):
    if not history:
        return "lookup", "doc-7"
    result = history[-1][1]
    return ("finish", result) if result else ("ask", "请提供文档编号")

tools = {"lookup": {"doc-7": "v3"}.get}
assert run(decide, tools) == ("done", "v3")
assert run(decide, {}) == ("denied", "lookup")
assert run(decide, tools, limit=1)[0] == "limit"
assert run(decide, {"lookup": {}.get})[0] == "waiting"
```

第三个断言体现了一个重要约定。第一轮已经拿到工具结果，剩余预算却不够再调用模型。如果结果能由程序直接渲染，可以设计确定性的结束分支。如果还需要模型归纳，就应当报告部分完成。

生产运行时还要限制总时长、累计 Token 和费用。每一步持久化任务版本、动作、观察摘要与剩余预算。恢复时先核对上次未完成的外部调用，再选择下一步。重复动作没有带来新观察时，提前退出或向用户补问。

<h3 id="planning-practice" class="practice-heading">逐步检查执行器</h3>
<div class="point-list">
<p id="planning-1"><a class="point-title" href="#planning-1">Agent 执行循环（Agent Loop）</a> <span>每轮读取状态、请求动作、校验、执行并追加观察。只有持久化成功，下一轮才能把动作当作已经发生。</span></p>
<p id="planning-2"><a class="point-title" href="#planning-2">意图识别与任务理解</a> <span>区分“解释怎么做”“替我准备”和“现在执行”。三句可能提到同一工具，但只有最后一句涉及改变外部状态。</span></p>
<p id="planning-3"><a class="point-title" href="#planning-3">任务拆解与子任务生成</a> <span>把目标拆到有独立输出和验收条件为止。两个子任务若没有可描述的交接产物，拆分可能只增加模型调用。</span></p>
<p id="planning-4"><a class="point-title" href="#planning-4">任务规划与执行策略</a> <span>用依赖图表达先后关系。信息稳定时按计划执行，观察推翻前提时只重算依赖该前提的后继步骤。</span></p>
<p id="planning-5"><a class="point-title" href="#planning-5">ReAct（Reasoning + Acting）</a> <span>先执行最能消除不确定性的低成本动作。例如先查文档是否存在，再决定需要解析正文还是向用户索取资料。</span></p>
<p id="planning-6"><a class="point-title" href="#planning-6">Plan-and-Execute 规划执行模式</a> <span>先产出带 ID、依赖与验收条件的计划。执行器标记每一步的真实结果，重规划时保留已完成步骤和失败原因。</span></p>
<p id="planning-7"><a class="point-title" href="#planning-7">Reflection 自我反思机制</a> <span>复核时使用独立评分表，逐项判断是否满足限制、证据是否完整。输出具体缺口，以便后续程序决定是否重做。</span></p>
<p id="planning-8"><a class="point-title" href="#planning-8">Self-Correction 自我纠错</a> <span>把校验器给出的字段路径和允许值交回模型，只修复出错部分。连续同错时停止，保留最后一个有效版本。</span></p>
<p id="planning-9"><a class="point-title" href="#planning-9">工具选择与执行决策</a> <span>先按权限筛出可用工具，再结合调用成本、数据新鲜度和潜在影响选择。已有有效结果时直接复用。</span></p>
<p id="planning-10"><a class="point-title" href="#planning-10">执行结果判断与任务终止机制</a> <span>状态机明确区分完成、待输入、失败和取消。模型说完成时，执行器仍要检查要求的结果对象或外部凭据。</span></p>
<p id="planning-11"><a class="point-title" href="#planning-11">最大执行步数、时间和成本预算</a> <span>调用前预估最坏消耗，结束后按真实用量扣减。并行子任务从共享预算领取份额，不能各自使用完整额度。</span></p>
<p id="planning-12"><a class="point-title" href="#planning-12">失败分类、重试和降级策略</a> <span>输入错误要求修正，临时依赖故障有限重试，权限拒绝立即停止。降级产物需要标明缺失部分及原因。</span></p>
<p id="planning-13"><a class="point-title" href="#planning-13">任务状态持久化和恢复</a> <span>保存当前节点、状态版本、未决调用和剩余预算。恢复时先对账，用已有回执补齐状态，再决定下一次动作。</span></p>
</div>

<h2 id="tools">四、Tools 工具调用能力</h2>

### 从函数签名到可执行动作

Function Calling 把工具名称、说明和参数约束提供给模型。运行时拿到候选调用后，从注册表找到实现，再按当前用户的权限执行。工具后面可以是 REST API、受控数据库查询、文件解析、搜索、浏览器或隔离的代码执行环境。

以文档检索为例，定义一个范围窄、易验证的参数对象。

```json
{
  "type": "object",
  "properties": {
    "query": {"type": "string", "minLength": 1},
    "limit": {"type": "integer", "minimum": 1, "maximum": 10}
  },
  "required": ["query", "limit"],
  "additionalProperties": false
}
```

租户和角色从登录上下文取得。即使模型提出的参数通过 JSON Schema，执行前仍要核对资源是否可见。工具返回统一的成功标志、数据、错误类型和可否重试提示，模型只接收下一步所需的部分。

### 把读、写和审批分开

查询可以在预算内重试。产生外部影响的操作要记录业务请求标识、参数摘要和确认凭据。遇到响应丢失，先核对外部结果。高风险操作应展示给用户将要执行的对象、范围和后果，参数变化后重新确认。

同一组工具要服务多个应用时，可以通过 MCP Client 连接 MCP Server。发现远端工具后，仍需经过本地白名单、调用时限和审计策略。[第四篇](/agent-engineering/orchestration/#mcp)会讨论怎样把这些能力接到工作流中。

<h3 id="report-case">模型填对了参数，还能发错报告吗？</h3>

用户确认发送 R17 的第 3 版，确认页面还没关，编辑器就保存了第 4 版。如果工具只接收文件名 `report.pdf`，即使模型一字不差地填好参数，执行器也可能读到第 4 版。

让模型提出“发送 R17”的意图。服务端读取当前登录用户的确认记录 C8，取出批准的版本、收件组和有效期。对照这份记录，下面三次调用会走向不同结果。

| 执行时观察到的情况 | 处理方式 |
| --- | --- |
| R17 第 3 版仍可读，收件组成员未变，确认有效 | 锁定这份不可变附件，按批准的收件范围入队 |
| 第 3 版已撤回，只能读到第 4 版 | 停止，展示版本变化，请用户重新确认 |
| 版本相同，但收件组新增了外部成员 | 暂停，重新核对访问权限和收件范围 |

这里还有一个容易漏测的时刻。入队和真正发送可能相隔几分钟。让测试在两者之间撤销权限，验证后台任务会在发送前重新检查，并留下停止原因。再看[如何只给模型提供它有权读取的材料](/agent-engineering/agent-context/#report-case)。

<h3 id="tools-practice" class="practice-heading">从函数声明到受控执行</h3>
<div class="point-list">
<p id="tools-1"><a class="point-title" href="#tools-1">Function Calling 函数调用</a> <span>函数描述说明什么时候调用、什么时候不调用，配一组有效参数。模型只生成调用建议，宿主程序解析后执行。</span></p>
<p id="tools-2"><a class="point-title" href="#tools-2">Tool Calling 工具调用机制</a> <span>使用 call_id 把工具结果绑定到原请求。同轮有多个请求时，按 ID 配对能避免并发返回顺序改变含义。</span></p>
<p id="tools-3"><a class="point-title" href="#tools-3">自定义工具开发</a> <span>让一个工具只承担一项可描述的能力。提供固定测试输入、超时上限和示例输出，便于离线替换实现。</span></p>
<p id="tools-4"><a class="point-title" href="#tools-4">RESTful API 接口调用</a> <span>适配器固定服务端点和认证方式，处理分页、响应类型和超时。区分 HTTP 成功与响应体里的业务失败。</span></p>
<p id="tools-5"><a class="point-title" href="#tools-5">数据库查询工具</a> <span>为常用查询提供受限视图和参数化接口。返回列名、单位与是否截断，防止模型把前几行当成全部数据。</span></p>
<p id="tools-6"><a class="point-title" href="#tools-6">Python 代码执行工具</a> <span>把计算放在隔离进程，设置时间、内存与输出上限。返回计算结果和产物引用，错误时只传必要的诊断信息。</span></p>
<p id="tools-7"><a class="point-title" href="#tools-7">搜索引擎与网页浏览工具</a> <span>搜索结果用于定位候选来源，引用前读取正文，记录标题、链接和访问时间。动态加载失败应标记资料不完整。</span></p>
<p id="tools-8"><a class="point-title" href="#tools-8">文件读取与处理工具</a> <span>先确认文件类型、大小与访问权，再按页或工作表分批读取。输出保留页号、单元格范围和解析异常。</span></p>
<p id="tools-9"><a class="point-title" href="#tools-9">MCP（Model Context Protocol）协议接入</a> <span>连接后读取服务公布的能力与工具定义，将选定工具映射到本地注册表。定义变化时重新校验适配关系。</span></p>
<p id="tools-10"><a class="point-title" href="#tools-10">工具参数定义与 Schema 校验</a> <span>先查类型、枚举、范围和多余字段，再验证对象归属与当前状态。参数合法仍可能指向已失效的资源。</span></p>
<p id="tools-11"><a class="point-title" href="#tools-11">工具选择、执行、结果解析和错误处理</a> <span>依次记录选中的动作、归一化参数、执行状态和解析结果。空列表表示没有命中，解析失败则需要修复接口。</span></p>
<p id="tools-12"><a class="point-title" href="#tools-12">工具权限控制与调用审计</a> <span>每次执行都根据真实身份重新授权。审计记录包含操作者、目标资源、动作摘要和结果，凭据不写入日志。</span></p>
<p id="tools-13"><a class="point-title" href="#tools-13">幂等性、超时和重试策略</a> <span>同一业务动作沿用一次性业务标识。等待超时先查询外部结果，避免用新的请求标识重复提交。</span></p>
<p id="tools-14"><a class="point-title" href="#tools-14">高风险工具的人工确认机制</a> <span>确认页列出具体对象、数量、变化前后差异和有效期。批准凭据绑定动作摘要，任何实质变更都重新确认。</span></p>
</div>

<h2 id="memory">五、Memory 记忆与上下文管理</h2>

上下文窗口是本轮模型能看到的输入，记忆则决定哪些信息有资格进入下一轮。记录越多，越需要对来源、作用范围和失效条件做出选择。

| 信息 | 推荐保存位置 | 更新和失效规则 |
| --- | --- | --- |
| 最近对话 | 会话缓存 | 保留近几轮，超长时摘要 |
| 任务状态 | 持久化任务表 | 带版本更新，支持暂停与恢复 |
| 长期偏好 | 按用户隔离的偏好库 | 用户允许后写入，可查看、纠正、删除 |
| 历史经验 | 可检索的记忆库 | 记录来源、适用范围和有效期 |
| 业务事实 | 权威业务系统 | 使用时重新查询，避免沿用过期结果 |

组装上下文时，先保留系统规则、当前目标和已确认字段，再加入与当前步骤相关的工具结果和记忆。旧对话可以压缩为摘要，数字、标识符、授权和未解决问题要单独保留。摘要应能指回原始来源。

当当前指令和历史偏好冲突时，优先处理当前明确请求，是否更新长期偏好单独判断。用两个账号轮流访问、用户纠正一项偏好、过期记录重新检索这三组测试，检查隔离、纠错和遗忘是否真的生效。

<h3 id="memory-practice" class="practice-heading">记忆的读写与清理</h3>
<div class="point-list">
<p id="memory-1"><a class="point-title" href="#memory-1">对话历史管理</a> <span>消息保留角色、时间、顺序和对应工具调用。裁剪历史时成对保留工具请求和结果，避免上下文里只剩半段对话。</span></p>
<p id="memory-2"><a class="point-title" href="#memory-2">短期记忆（Short-term Memory）</a> <span>保存当前目标、未答问题和近期观察。用户切换任务时隔离这部分状态，结束后按会话策略清理。</span></p>
<p id="memory-3"><a class="point-title" href="#memory-3">长期记忆（Long-term Memory）</a> <span>只保存未来确有复用价值且获准保留的信息。写入时记录来源、用途和有效期，降低错误长期传播的风险。</span></p>
<p id="memory-4"><a class="point-title" href="#memory-4">用户偏好与用户画像记忆</a> <span>区分用户明确选择的偏好和临时推断。一次要求英文输出仅影响当前回答，除非用户明确要求以后沿用。</span></p>
<p id="memory-5"><a class="point-title" href="#memory-5">会话状态管理</a> <span>每次更新带版本条件，两个标签页同时修改时返回冲突。客户端重新取最新快照后再决定是否提交。</span></p>
<p id="memory-6"><a class="point-title" href="#memory-6">上下文窗口管理</a> <span>优先装入当前目标、约束和必要证据。超出预算时先剔除重复检索结果，再缩短与本轮无关的历史。</span></p>
<p id="memory-7"><a class="point-title" href="#memory-7">历史信息压缩与摘要</a> <span>摘要分为已确认事实、临时假设和未解决事项。抽样对照原文，特别检查数字、否定词和用户后来的修正。</span></p>
<p id="memory-8"><a class="point-title" href="#memory-8">记忆存储、检索与更新</a> <span>按用户与任务过滤后再进行关键词或向量检索。新的事实覆盖旧值时保留来源和版本，便于纠正。</span></p>
<p id="memory-9"><a class="point-title" href="#memory-9">记忆遗忘与过期机制</a> <span>过期后先停止读取，再异步清理缓存、向量和摘要。用原问题复查，确认过期事实没有从派生副本返回。</span></p>
<p id="memory-10"><a class="point-title" href="#memory-10">用户隔离、权限控制和隐私保护</a> <span>把租户与用户范围纳入查询和缓存键，按用途最小化保存内容。共享设备切换账号后复测历史回显。</span></p>
<p id="memory-11"><a class="point-title" href="#memory-11">记忆内容纠错和用户可控管理</a> <span>提供可见的记忆清单，支持修改、删除和关闭后续记忆。修改后重新构造上下文，核对新旧会话表现。</span></p>
</div>

<h2 id="stack">六、核心技术栈</h2>

先把模型、状态和工具抽象成独立接口，再选择具体实现。下表中，执行模式描述控制流程，存储组件负责状态生命周期，两者可以分开替换。

<table class="stack-table">
<thead><tr><th>技术方向</th><th>备选工具与方法</th><th>选型与验证</th></tr></thead>
<tbody>
<tr id="stack-1"><th scope="row">模型接入</th><td>OpenAI API、Anthropic API、Ollama</td><td>用相同的输入集合对云 API 和 Ollama 进行适配测试，记录停止原因、用量字段与工具返回格式的差异。</td></tr>
<tr id="stack-2"><th scope="row">Prompt 工程</th><td>PromptTemplate、结构化提示词</td><td>模板引擎负责填值，结构化提示词负责划分职责和材料。测试变量缺失、空字符串与特殊字符三类边界。</td></tr>
<tr id="stack-3"><th scope="row">Agent 开发</th><td>LangChain、LangGraph</td><td>先用函数串起最短执行路径，增加可恢复分支后再评估是否迁入图编排，保留原流程作为对照。</td></tr>
<tr id="stack-4"><th scope="row">推理规划</th><td>ReAct、Plan-and-Execute、Reflection</td><td>按任务不确定性比较逐步行动和预先规划；复核步骤单独计费，确认能带来可测的纠错收益。</td></tr>
<tr id="stack-5"><th scope="row">工具调用</th><td>Function Calling、MCP</td><td>本地函数适合单进程调用；多个应用共享工具时，MCP 可以减少重复维护的发现与接入逻辑。</td></tr>
<tr id="stack-6"><th scope="row">记忆管理</th><td>Redis、PostgreSQL、向量数据库</td><td>Redis 保存可重建的热状态，PostgreSQL 保存权威记录，向量库保存检索索引。删除流程要覆盖三处。</td></tr>
<tr id="stack-7"><th scope="row">输出控制</th><td>Pydantic、JSON Schema</td><td>用 Pydantic 在服务端做类型与业务校验，并从同一模型导出 JSON Schema，避免两份定义逐渐不同。</td></tr>
</tbody></table>

<h2 id="deliverables">七、阶段交付成果</h2>

这一阶段应交付一个可运行的基础 Agent。它至少能完成一次带工具的任务，能在缺少参数时暂停，并能从保存的状态继续。随代码提供模型适配器配置、提示词版本、工具注册表、记忆读写规则和一组可重放的输入。

调试时保留一份执行记录。每轮列出任务编号、模型与模板版本、工具名、校验结果、耗时、用量和停止原因。敏感参数做脱敏或摘要处理，避免直接记录完整会话。

<h3 id="deliverables-practice" class="practice-heading">交付时要附上什么</h3>
<div class="point-list">
<p id="deliverables-1"><a class="point-title" href="#deliverables-1">可运行的基础 Agent</a> <span>提供一条离线可运行的任务，演示正常完成、补问和主动退出。附上运行命令、输入和预期输出。</span></p>
<p id="deliverables-2"><a class="point-title" href="#deliverables-2">统一模型接入层</a> <span>交付接口、能力矩阵及错误映射。更换适配器后，上层流程应无需修改供应商字段。</span></p>
<p id="deliverables-3"><a class="point-title" href="#deliverables-3">Prompt 模板与版本管理机制</a> <span>交付可追踪的版本目录、变量清单与回归报告，能够从一次执行记录还原当时使用的模板。</span></p>
<p id="deliverables-4"><a class="point-title" href="#deliverables-4">任务理解、规划和执行模块</a> <span>用状态图说明意图、计划与执行之间的输入输出，区分可重算的计划和不可重复的外部动作。</span></p>
<p id="deliverables-5"><a class="point-title" href="#deliverables-5">工具注册与调用机制</a> <span>注册表列出实现位置、参数约束、风险等级、所需权限和默认超时，为每项能力配一个测试替身。</span></p>
<p id="deliverables-6"><a class="point-title" href="#deliverables-6">会话和记忆管理模块</a> <span>提供状态结构、记忆写入条件和清除路径，展示用户纠错后如何同步更新衍生数据。</span></p>
<p id="deliverables-7"><a class="point-title" href="#deliverables-7">Agent 执行日志与基础评估用例</a> <span>保存一条正常和一条异常轨迹，用自动化断言检查动作、观察、费用和终止状态。</span></p>
</div>

<h2 id="acceptance">八、阶段验收要点</h2>

让同一份测试集覆盖不同的停止路径。正常样本检查最终答案与证据，缺参样本检查补问，越权样本要求外部调用次数为零。再注入无效 JSON、工具超时和重复动作，观察是否出现有上限的纠错与降级。

<h3 id="acceptance-practice" class="practice-heading">如何逐项验证</h3>
<div class="point-list">
<p id="acceptance-1"><a class="point-title" href="#acceptance-1">Agent 能正确理解约定范围内的用户任务</a> <span>把同一目标换三种表达，再换成一句相近但范围外的请求，核对意图、提取字段和拒绝路径。</span></p>
<p id="acceptance-2"><a class="point-title" href="#acceptance-2">能根据任务选择合适的工具</a> <span>同时注册两个名称相近的工具，验证只读任务没有触发写入；无需工具时调用次数应为零。</span></p>
<p id="acceptance-3"><a class="point-title" href="#acceptance-3">工具参数经过校验，执行结果可解释</a> <span>让模型返回缺字段、错类型和无权访问三种参数，确认工具没有执行，并给出可操作的错误解释。</span></p>
<p id="acceptance-4"><a class="point-title" href="#acceptance-4">多轮对话和会话状态符合预期</a> <span>在第二轮修正第一轮条件，随后切换会话。当前任务沿用修正值，另一会话不应看到该值。</span></p>
<p id="acceptance-5"><a class="point-title" href="#acceptance-5">对超时、错误、无效输出和超预算任务有处理机制</a> <span>用测试替身分别模拟挂起、格式错和重复动作，检查在约定时间与次数内进入可恢复的状态。</span></p>
<p id="acceptance-6"><a class="point-title" href="#acceptance-6">关键执行步骤可追踪、可复现</a> <span>使用同一状态快照与固定工具响应重放，比较动作顺序和业务终态，同时保留模型输出波动的记录。</span></p>
</div>

最后在任务暂停时重启进程。恢复后要能找到正确的用户、目标与上一次观察，已经完成的动作也应能被识别。执行环路稳定后，下一步再处理[知识如何进入系统、怎样被取回并正确引用](/agent-engineering/agent-context/)。
