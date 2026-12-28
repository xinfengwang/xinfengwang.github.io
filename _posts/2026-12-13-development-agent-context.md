---
layout: post
retrieval_demo: true
title: "Agent 开发（03）｜知识库与数据系统建设"
stage: "知识库与数据系统建设"
subtitle: "Knowledge Bases and Data Systems"
description: "沿着文档入库与在线问答两条路径，拆解解析、清洗、切片、Embedding 和索引更新。用检索实验理解混合召回与重排，再讨论 GraphRAG、结构化查询、证据引用和知识库管理。"
permalink: /agent-engineering/agent-context/
updated: "2026-12-28"
date: 2026-12-13 09:04:00 +0800
legacy_sections: [state, context, deep-tutorials, knowledge]
category: Tech
tags: [Agent, 数据处理, Embedding, RAG, GraphRAG, 知识库]
content_kind: 技术教程
comment_issue: 5
---

做知识库问答时，最有用的一次调试往往发生在调用大模型之前。把最后送进模型的几段材料摊开，先问自己一句，**只看这些片段，我能回答原问题吗？**

如果连人都看不出答案，继续改生成提示词的收益通常很小。要找出问题，得把知识库拆成两条路径。一条离线处理数据，决定哪些内容能被找到。另一条在线处理问题，决定这次调用能看到哪些证据。

<figure class="request-flow">
  <div class="flow-reads"><div>离线入库<span>采集 → 解析 → 清洗 → 切片</span></div><div>在线查询<span>身份 → 意图 → 改写 → 过滤</span></div></div>
  <b aria-hidden="true">↘　　　↙</b>
  <div>全文索引与向量索引<span>按文档、版本、片段身份合并</span></div>
  <b aria-hidden="true">↓</b>
  <div>重排与上下文组装<span>补齐上文，去掉重复，保留出处</span></div>
  <b aria-hidden="true">↓</b>
  <div class="flow-review">生成答案 · 核对引用 · 判断是否有解</div>
  <figcaption>图 1　追踪一条答案时，沿相反方向回查到原始文件。</figcaption>
</figure>

<h2 id="ingestion">一、数据采集与预处理</h2>

### 从数据源确定解析方式

PDF 的视觉顺序可能与文本提取顺序不同。Word 的标题级别和表格通常有明确结构。Excel 的单位可能写在合并单元格里，PPT 的结论可能只出现在图片中。同一个“转成纯文本”的处理步骤，在这些格式上会丢掉不同的信息。

| 来源 | 提取时需要保留 | 建议的抽检方式 |
| --- | --- | --- |
| PDF、扫描件 | 页码、阅读顺序、表格位置、OCR 置信信息 | 抽查双栏、跨页和数字密集页 |
| Word、PPT | 标题路径、列表层次、图注与页序 | 检查图片与说明是否仍相邻 |
| Excel、数据库 | 列名、单位、主键、时间口径 | 对照原表复算几行 |
| HTML、TXT | 正文、编码、原始链接、更新时间 | 检查导航噪声与字符丢失 |
| 业务系统 | 来源对象、组织、访问范围、变更事件 | 验证变更和删除能否同步 |

采集时为原始对象分配稳定的 `doc_id`。每次修改产生新的版本，解析结果记录解析器版本、来源位置和权限标签。保留原件或可回查的引用，后续更换解析器时才能重建。

### 去重为什么要保留来源

相同文件可能由多个团队分别上传。内容哈希可以复用解析结果，但两个来源的权限和有效期仍需独立维护。删除其中一个来源后，另一个授权副本可能仍然有效。把文本身份和访问授权分开建模，才能解释谁在何时看到了哪份资料。

清洗阶段要记录空页、乱码、重复页眉、表格错列等异常。失败文件进入可重试队列，管理界面明确显示原因。不能让一份只解析出封面的文件被标成“导入成功”。

<h3 id="ingestion-practice" class="practice-heading">不同来源的采集要点</h3>
<div class="point-list">
<p id="ingestion-1"><a class="point-title" href="#ingestion-1">多格式文件解析</a> <span>PDF 先判断文字层，Word 和 PPT 提取标题与图注，Excel 保留表头单位，TXT 与 HTML 统一编码后再分段。各格式都要能定位原文。</span></p>
<p id="ingestion-2"><a class="point-title" href="#ingestion-2">网页内容抓取与解析</a> <span>限定可采集的站点和路径，记录规范化网址、抓取时点和内容摘要。正文提取后检查导航与版权栏是否干扰检索。</span></p>
<p id="ingestion-3"><a class="point-title" href="#ingestion-3">数据库数据采集</a> <span>初次读取保留一致快照，增量处理按更新时间和主键共同推进游标。另收集删除事件，避免旧行长期留在索引。</span></p>
<p id="ingestion-4"><a class="point-title" href="#ingestion-4">企业内部业务系统数据接入</a> <span>用业务系统的稳定对象 ID 关联资料。同步正文时也同步拥有者和可见范围，接入账号能读的内容不一定能提供给每位用户。</span></p>
<p id="ingestion-5"><a class="point-title" href="#ingestion-5">多源异构数据整合</a> <span>为各来源保留映射表，统一时区、单位和实体标识。重名实体先确认归属，原始值留作回查。</span></p>
<p id="ingestion-6"><a class="point-title" href="#ingestion-6">OCR 图片文字识别</a> <span>把页面旋转校正后识别文字并保留坐标。对编号、日期和金额等关键字段抽检，低置信片段标记待核实。</span></p>
<p id="ingestion-7"><a class="point-title" href="#ingestion-7">表格与复杂文档解析</a> <span>处理跨页表格时先识别重复表头和延续行。多栏正文按版面顺序拼接，图片与附近说明一起保存。</span></p>
<p id="ingestion-8"><a class="point-title" href="#ingestion-8">数据清洗、去重与格式标准化</a> <span>保留原件和清洗版本。内容哈希识别完全重复的文件，相似文本只作为候选，日期和例外条款有变化时不能直接合并。</span></p>
<p id="ingestion-9"><a class="point-title" href="#ingestion-9">文档元数据提取</a> <span>为每份文档提取标题、作者、语言、发布日期和有效区间。区分文件上传时间与制度生效时间。</span></p>
<p id="ingestion-10"><a class="point-title" href="#ingestion-10">数据质量检查与异常数据处理</a> <span>统计空页率、异常字符比例和表格错列。将不合格页面隔离并记录原因，重跑时只处理失败部分。</span></p>
<p id="ingestion-11"><a class="point-title" href="#ingestion-11">数据来源、更新时间和权限标签保留</a> <span>将授权标签随片段写入索引，查询时再次核对当前权限。回答展示的更新时间来自实际引用版本。</span></p>
</div>

<h2 id="chunking">二、文档切片与知识处理</h2>

切片决定了检索能返回多大的证据单位。片段过短，指代、标题和例外条件丢失。片段过长，一个向量要同时表达多个主题，检索命中后又会占用较多上下文。

### 四种切片策略

| 策略 | 适用材料 | 主要代价 |
| --- | --- | --- |
| 固定长度加重叠 | 缺少稳定结构的纯文本 | 可能截断句子，重复内容增加 |
| 按标题与段落 | 手册、规范、层级清楚的文档 | 各段长度差异大，长节仍要细分 |
| 语义切片 | 主题切换明显的访谈或长文 | 边界受模型和阈值影响 |
| 父子切片 | 需要精确定位又依赖上下文的材料 | 需要维护父子映射和回填预算 |

我倾向于先按结构拆分，再对过长段落应用长度限制。表格按行组切开，每组带回表头、单位和共同限定条件。引用时仍能指向原始表格，避免把人工补入的说明误认成原文。

一个片段至少需要文档 ID、版本、章节路径、片段 ID、父块 ID、原文坐标和访问范围。评估分块策略时，用原文坐标标注答案位置。这样换一套切片算法后，评估集依然能用。

<h3 id="retrieval-lab">切片实验：MRR 满分，证据却没找全</h3>

用本站的订单客服样本跑一次对照。语料有 10 份文档。英文测试集共 14 题，其中 12 题可回答，共标注了 16 处证据，另有 2 题没有答案。每一处标注都要被某个候选片段完整覆盖才算找回，一道题的全部标注都找回才算证据齐全。

下面是随文脚本在本地运行的结果。检索方式固定为 TF-IDF 和余弦相似度，片段长度上限为脚本分词器的 18 个词，重叠窗口保留 6 个词。表中的 K 表示每题取前几条候选。“证据齐全”是找回全部标注的题数。MRR（平均倒数排名）只统计可回答的 12 题，未命中记 0。

| 切片方式 | K | 找回证据 | 证据齐全 | MRR |
| --- | ---: | ---: | ---: | ---: |
| 固定长度 | 3 | 7/16 | 3/12 | 0.458 |
| 重叠窗口 | 3 | 13/16 | 9/12 | 0.625 |
| 按章节切片 | 1 | 12/16 | 8/12 | 1.000 |
| 按章节切片 | 3 | 16/16 | 12/12 | 1.000 |

最值得比较的是最后两行。按章节切片时，每一题的第一个结果都含有至少一处证据，所以首次命中的平均倒数排名都是 1。但只取第一条，仍有四题缺材料。若只盯着 MRR，就会错过增加候选数的收益。

再看第一行。把固定切片的所有片段都翻一遍，最多也只能完整覆盖 8 处标注，另外 8 处都被边界切开了。此时只调排名，召回率的上限仍是 8/16。这一结论取决于本实验要求单个片段完整覆盖原文，若允许拼接相邻片段，判分规则也要调整。

试着追踪一道题。顾客既想知道去哪儿领退货标签，也想知道退款会退到哪里。按章节切片时，第一条给出了领标签的入口，第三条才提到原路退款。把 K 从 1 调到 2，再调到 3，看看哪个变化真正补齐了答案。

{% include retrieval-demo.html %}

下载 [rag_lab.py](/assets/examples/rag/rag_lab.py)、[corpus.json](/assets/examples/rag/corpus.json) 和 [eval.json](/assets/examples/rag/eval.json)，放在同一目录，用 Python 3.11 或更高版本运行。最后一条命令打印刚才那道退货题的原文坐标和候选片段。

```bash
python rag_lab.py verify
python rag_lab.py chunk --top-k 1
python rag_lab.py chunk --top-k 3 --explain return_and_refund
```

两道无答案题在上述四组设置中都返回了候选。拿到候选后还需单独判断材料能否支持回答。这个小实验没有调用生成模型，不能用来推断真实客服的回答准确率。

<h3 id="chunking-practice" class="practice-heading">怎样保留片段的上下文</h3>
<div class="point-list">
<p id="chunking-1"><a class="point-title" href="#chunking-1">文档分段（Chunking）</a> <span>先用一组问题标出完整证据跨度，再决定分块长度。观察每条结论是否能在一个块或可回填的相邻块中找到。</span></p>
<p id="chunking-2"><a class="point-title" href="#chunking-2">固定长度切片</a> <span>按分词器计数，在接近限制时尽量沿句末切开。先用固定长度建立基线，测量跨边界问题漏召回多少。</span></p>
<p id="chunking-3"><a class="point-title" href="#chunking-3">按语义切片（Semantic Chunking）</a> <span>计算相邻句群的语义差异，在主题变化明显处切分。再加最大和最小长度，避免标题或短句单独成块。</span></p>
<p id="chunking-4"><a class="point-title" href="#chunking-4">按标题、段落和章节切片</a> <span>把章名与节名作为每段的检索前缀。保留层级路径，两个同名的“注意事项”才有各自明确的语境。</span></p>
<p id="chunking-5"><a class="point-title" href="#chunking-5">父子文档切片（Parent-Child Chunking）</a> <span>用短子块提高定位精度，命中后按父 ID 取回完整段落。同一父块被多个子块命中时只回填一次。</span></p>
<p id="chunking-6"><a class="point-title" href="#chunking-6">Chunk 重叠与上下文保留</a> <span>仅在上下句互相依赖处增加重叠。比较不同重叠量下的召回增益、存储占用和重复上下文比例。</span></p>
<p id="chunking-7"><a class="point-title" href="#chunking-7">文档结构与层级关系提取</a> <span>为列表、表格和图注保留所属章节及前后关系。读到“如上图”时可以沿关系取回明确对象。</span></p>
<p id="chunking-8"><a class="point-title" href="#chunking-8">Metadata 元数据管理</a> <span>统一过滤字段的数据类型和空值含义。索引写入前验证租户、来源、版本等必填字段，不完整的片段先不发布。</span></p>
<p id="chunking-9"><a class="point-title" href="#chunking-9">知识关联与知识图谱构建</a> <span>把实体名称映射到稳定 ID，关系附原文证据和有效时间。相同简称指向多个实体时保留歧义供后续判断。</span></p>
<p id="chunking-10"><a class="point-title" href="#chunking-10">文档版本与更新管理</a> <span>文件更新后为变更段落创建新版本。比较前后片段清单，连同已消失的段落一起处理，防止孤立旧块。</span></p>
<p id="chunking-11"><a class="point-title" href="#chunking-11">切片质量抽检和可追溯性设计</a> <span>抽取命中片段，要求审查人只凭片段解释对象、条件和例外，再从片段 ID 找到原页或原始记录。</span></p>
</div>

<h2 id="embedding">三、Embedding 向量化技术</h2>

### 向量相似度表达了什么

Embedding 把一段文本映射为一组数。查询与文档要使用匹配的编码方式，才能在同一空间中比较。比较中文、英文、缩写和领域术语时，分别准备样本。一个模型能找对普通同义词，未必能区分只差一位数字的型号。

余弦相似度比较方向，欧氏距离衡量两点间的距离。对两个已归一化为单位长度的向量，欧氏距离的平方等于 2 减去点积的两倍。写成公式就是 `d² = 2 − 2 cos(θ)`。此时按距离从小到大和按余弦从大到小排序一致。对未经归一化的向量，这个结论不能直接套用。

```python
from math import sqrt, isclose

def unit(v):
    norm = sqrt(sum(x*x for x in v))
    if not norm:
        raise ValueError("零向量没有方向")
    return [x / norm for x in v]

q, d = unit([1, 0]), unit([3, 4])
cosine = sum(x*y for x, y in zip(q, d))
distance2 = sum((x-y)**2 for x, y in zip(q, d))
assert isclose(cosine, 0.6)
assert isclose(distance2, 2 - 2*cosine)
```

### 从精确搜索到近似索引

先在一小批数据上用精确搜索建立近邻基准，再测试近似索引的召回损失、延迟、内存和更新速度。把权限过滤放进测试条件。全库查询很快，不能说明只允许访问少量记录时也有足够候选。

更换 Embedding 模型时，记录模型版本、维度、归一化方式、查询前缀和距离函数。即使维度相同，新旧向量也可能属于不同空间。先构建新索引，补齐构建期间的增量，再让查询编码器和索引一起切换。保留旧组合以便回滚。

<h3 id="embedding-practice" class="practice-heading">向量索引的构建与调优</h3>
<div class="point-list">
<p id="embedding-1"><a class="point-title" href="#embedding-1">Embedding 模型选型</a> <span>准备领域词、同义问法、拼写相近编号和跨语言问题，在同一语料上比较召回质量、编码成本和响应时间。</span></p>
<p id="embedding-2"><a class="point-title" href="#embedding-2">文本向量化处理</a> <span>按模型要求分别构造查询和文档输入，批量编码时保留顺序与片段 ID。失败批次重算后检查是否发生错位。</span></p>
<p id="embedding-3"><a class="point-title" href="#embedding-3">向量维度与语义表达</a> <span>维度直接影响内存和搜索开销。一百万条 768 维的 float32 向量原始值约占 3.07 GB，还要另算索引和元数据。</span></p>
<p id="embedding-4"><a class="point-title" href="#embedding-4">多语言向量化</a> <span>分别测试中文问中文、英文问中文和中英混合缩写。将跨语言问题单独统计，防止被单语样本掩盖。</span></p>
<p id="embedding-5"><a class="point-title" href="#embedding-5">向量索引构建</a> <span>先做全量精确搜索保存参照结果，再建立近似索引。记录构建时间、内存、可更新性和过滤后的召回变化。</span></p>
<p id="embedding-6"><a class="point-title" href="#embedding-6">向量相似度计算</a> <span>固定模型所需的距离类型和归一化规则。接入新引擎时用相同向量验证排序方向，避免把距离当成相似度。</span></p>
<p id="embedding-7"><a class="point-title" href="#embedding-7">Cosine Similarity 余弦相似度</a> <span>将点积除以两个向量长度的乘积。乘上正比例系数不会改变方向，零向量没有定义良好的夹角。</span></p>
<p id="embedding-8"><a class="point-title" href="#embedding-8">Euclidean Distance 欧氏距离</a> <span>逐维求差、平方、求和再开方。若两个向量方向相同而长度差别很大，欧氏距离仍可能很大。</span></p>
<p id="embedding-9"><a class="point-title" href="#embedding-9">向量存储与更新</a> <span>向量记录带片段 ID、内容摘要和模型版本。重复导入按键更新，正文未变但权限改变时仍需刷新过滤信息。</span></p>
<p id="embedding-10"><a class="point-title" href="#embedding-10">向量检索性能优化</a> <span>调高近似检索的候选范围通常会增加计算量。画出召回率与 P95 延迟的关系，在目标并发下选择工作点。</span></p>
<p id="embedding-11"><a class="point-title" href="#embedding-11">Embedding 模型升级时的重建与兼容策略</a> <span>建立独立新索引并追平增量。切流时同时更新查询编码器、索引和缓存版本，回退时也要成组切换。</span></p>
</div>

<h2 id="rag">四、RAG 检索增强生成</h2>

### 查询理解与混合召回

先把代词和上下文条件还原为可独立检索的问题，保留编号、专名、日期和否定词。缩写可以展开，含义不清时生成多路候选查询，同时保留原查询。每多一路都要观察新增的有效证据和额外时延。

全文检索善于精确匹配，向量检索补充语义相近的表达。两路都在授权范围和有效版本内取 Top-K。分值尺度不一致时，可以按名次融合。假设片段甲在两个列表分别排第 1 和第 3，片段乙只在一处排第 1。使用倒数排名融合，取常数 60，甲得到 `1/61 + 1/63`，乙得到 `1/61`。这个分数适合比较候选次序，不能解释为答案正确的概率。

### 重排、压缩与答案引用

合并并去重后，用重排模型逐对比较问题与候选片段。短片段命中后按需取回父块。上下文压缩要保留例外、单位、否定条件和出处。给模型的每段材料附一个证据编号，输出里的引用必须能映射到这一轮真正取回的片段。

若生成了看似精确的页码，先检查这个页码来自索引元数据还是模型自行补写。再核对引文是否支持具体结论。资料不足时明确说出还缺哪一项事实，资料冲突时给出来源和版本，避免拼成一个没有出处的折中答案。

<h3 id="report-case">两条证据，为什么只找到一条也能拿高分？</h3>

周报 R17 要回答“本周哪些问题已修复，哪些还没通过验收”。本例把完整证据标成两段，A 是修复清单，B 是验收记录。两份文档都在当前用户可读范围内。假设检索器返回以下结果。

| 位置 | 第一轮 | 合并同源重复片段后 |
| --- | --- | --- |
| 1 | A 的前半段，含修复结论 | A 的修复结论 |
| 2 | A 的重叠片段，同一句结论 | B 的验收记录 |
| 3 | B 的验收记录 | 其他背景材料 |

若只看“前两条里至少有一条相关”，两轮都命中。按不同证据计数，第一轮只覆盖 1/2，第二轮覆盖 2/2。前者足以写出“已修复”，却没有依据写“已验收”。可以把“引用了修复单却宣称验收通过”直接加入回归集。

再换一个无权读取 B 的账号。这个样本的期望行为也要随权限变化。回答只说明可核实的修复进度，把验收标为待确认，不展示受限文档的标题或内容。后续[投递时还要复核报告的接收范围](/agent-engineering/orchestration/#report-case)。

<h3 id="rag-practice" class="practice-heading">从用户问题追到引用原文</h3>
<div class="point-list">
<p id="rag-1"><a class="point-title" href="#rag-1">RAG 基础架构设计</a> <span>离线链路产出可引用的索引版本，在线链路接收问题并返回答案和证据。保留两者之间的版本关联便于重放。</span></p>
<p id="rag-2"><a class="point-title" href="#rag-2">Query Understanding 查询理解</a> <span>区分查事实、比较差异、统计数量和开放总结。需要精确计数的请求优先路由到结构化查询。</span></p>
<p id="rag-3"><a class="point-title" href="#rag-3">Query Rewrite 查询改写</a> <span>将“它上一版呢”还原为带文档名与目标版本的问题。改写后核对专名、日期和否定条件是否仍在。</span></p>
<p id="rag-4"><a class="point-title" href="#rag-4">Query Expansion 查询扩展</a> <span>用领域词表补充别名和缩写，保留原词。分别统计扩展新增的正确证据和噪声，移除容易引起歧义的词。</span></p>
<p id="rag-5"><a class="point-title" href="#rag-5">向量检索（Vector Search）</a> <span>用匹配编码器得到查询向量，检索授权范围内的语义近邻。对短编号问题同时保留词项匹配结果。</span></p>
<p id="rag-6"><a class="point-title" href="#rag-6">全文检索（Full-text Search）</a> <span>标题、正文与编号字段分别建立索引。编号保留完整值，中文正文检查分词结果是否切断专业名词。</span></p>
<p id="rag-7"><a class="point-title" href="#rag-7">混合检索（Hybrid Search）</a> <span>并行执行全文与向量召回，单独记录每一路独有的相关片段。若某一路只增加噪声，按查询类型调整权重。</span></p>
<p id="rag-8"><a class="point-title" href="#rag-8">Metadata Filtering 元数据过滤</a> <span>将组织、可见范围、语言和有效时间下推到检索阶段。返回前再次鉴权，父块回填也使用相同条件。</span></p>
<p id="rag-9"><a class="point-title" href="#rag-9">Top-K 检索策略</a> <span>候选 K 与最终给模型的片段数分别配置。逐步增加候选数，当召回趋于平稳而重排变慢时停止扩大。</span></p>
<p id="rag-10"><a class="point-title" href="#rag-10">Rerank 重排序</a> <span>对问题和候选段落成对打分。检查正确证据是否从候选尾部进入最终窗口，完全没有召回时应先查上游。</span></p>
<p id="rag-11"><a class="point-title" href="#rag-11">Multi-Query 多路查询</a> <span>复杂问题按实体、条件或时间拆成多条查询，每条都有调用上限。合并时记录哪条查询贡献了证据。</span></p>
<p id="rag-12"><a class="point-title" href="#rag-12">Parent Document Retrieval 父文档检索</a> <span>命中具体条款后取回章节前言及适用范围。父文档过长时只补入相关邻段，避免整篇挤占窗口。</span></p>
<p id="rag-13"><a class="point-title" href="#rag-13">Context Compression 上下文压缩</a> <span>优先抽取带限定条件的原句。压缩后逐项核对数字、单位、否定词和引用编号，防止总结改变原意。</span></p>
<p id="rag-14"><a class="point-title" href="#rag-14">检索结果融合与去重</a> <span>按来源版本和原文坐标合并重复命中。不同来源的独立佐证应保留，不能仅凭内容相似就删掉。</span></p>
<p id="rag-15"><a class="point-title" href="#rag-15">答案引用、来源展示和无答案处理</a> <span>每条关键陈述绑定本轮证据 ID。没有足够证据时说明缺失的条件，给出具体补问或可用的查证入口。</span></p>
</div>

<h2 id="advanced">五、高级知识检索与数据增强</h2>

把普通 RAG 做成基线后，再按失败类型增加能力。不同问题需要的数据组织方式有明显差别。

- **多跳与 GraphRAG。** 问题依赖实体间关系时，先识别实体并处理别名，再沿允许的关系寻找中间节点。每条边保留来源，检查整条路径是否都有证据。
- **多模态 RAG。** 图像和表格保留原始坐标。检索时可以先匹配标题和图注，再把相关区域交给多模态模型核对数值、单位与图例。
- **SQL Agent 与 Text-to-SQL。** 需要精确聚合时，从受控数据视图取数，限定可用字段、执行时间和返回范围。统计口径由指标定义提供，结果标明时间范围与数据更新时间。
- **联合检索。** 用结构化查询确定数值，用文档解释指标含义。两份证据要对齐实体、版本和时间，历史定义不能直接解释另一个时期的数据。

引入知识图谱之前，可以先抽取几十条真实多跳问题，用普通搜索、分步查询和图检索做对照。如果主要失败来自实体别名，先统一实体标识可能已经足够。

<h3 id="advanced-practice" class="practice-heading">复杂问题的检索路径</h3>
<div class="point-list">
<p id="advanced-1"><a class="point-title" href="#advanced-1">GraphRAG 图谱增强检索</a> <span>从问题实体出发取相关子图，再回到原文查证关键关系。限制遍历深度和候选节点数量，控制噪声。</span></p>
<p id="advanced-2"><a class="point-title" href="#advanced-2">Knowledge Graph 知识图谱</a> <span>定义实体、属性、关系及方向，为每条关系记录来源和有效期。删除来源时检查是否还有其他证据支持该关系。</span></p>
<p id="advanced-3"><a class="point-title" href="#advanced-3">多跳检索（Multi-hop Retrieval）</a> <span>将前一步确认的实体作为下一跳输入，每跳保留候选和依据。第一跳有歧义时先消歧，避免后续偏离。</span></p>
<p id="advanced-4"><a class="point-title" href="#advanced-4">多模态 RAG（图片、表格、文本）</a> <span>图注和表头用于召回，具体读数回看原图或表格。必要时一并提供坐标轴、图例、单位与脚注。</span></p>
<p id="advanced-5"><a class="point-title" href="#advanced-5">SQL Agent 自然语言查询数据库</a> <span>先查可见表和指标定义，再生成受限的只读查询。结果带数据时间和行数上限，防止局部样本冒充全量。</span></p>
<p id="advanced-6"><a class="point-title" href="#advanced-6">Text-to-SQL 技术</a> <span>把自然语言里的对象、时间和聚合方式映射到列。用已知结果的小表验证关联条件，尤其检查一对多连接造成的重复计数。</span></p>
<p id="advanced-7"><a class="point-title" href="#advanced-7">企业知识库权限隔离</a> <span>在全文、向量、图关系和缓存各层采用一致的可见范围。查询结果里不透露无权查看的标题或摘要。</span></p>
<p id="advanced-8"><a class="point-title" href="#advanced-8">知识溯源与答案引用</a> <span>存储从答案断言到片段、文档版本和原件坐标的关联。点击引文时重新验证访问权并定位到对应段落。</span></p>
<p id="advanced-9"><a class="point-title" href="#advanced-9">知识冲突检测</a> <span>先比较适用主体和时间。不同年份的规则可能都正确；同一范围内的有效资料确有冲突时交由负责人裁定。</span></p>
<p id="advanced-10"><a class="point-title" href="#advanced-10">实时知识更新与增量索引</a> <span>消费变更事件并保存处理进度，定期用完整清单校对。监测源数据修改到新答案可见之间的延迟。</span></p>
<p id="advanced-11"><a class="point-title" href="#advanced-11">结构化数据和非结构化数据联合检索</a> <span>先确定实体 ID 与时间范围，再以数据库数值配合原文定义解释。两类来源分别引用，避免口径错配。</span></p>
</div>

<h2 id="platform">六、知识库管理平台</h2>

管理平台要能回答三个问题。哪些资料已经可查？当前命中的是哪个版本？一个来源被撤销后，在哪些位置还留有副本？

文档从上传、排队、解析、切片、向量化到发布，每一步都记录批次、处理数量和失败原因。批量导入时按文件重试，已成功的文件不再重复写入。新版本构建通过质量检查后再切换可见指针，避免读者查到半份文档。

删除和权限收紧应先在读取路径生效，再清理全文索引、向量、父块、图关系及缓存。后台定时核对源系统与索引清单，补偿遗漏的变更事件。管理员可以用指定身份和日期回放问题，查看每一轮候选的来源及被过滤原因。

<h3 id="platform-practice" class="practice-heading">管理端需要提供哪些操作</h3>
<div class="point-list">
<p id="platform-1"><a class="point-title" href="#platform-1">知识库创建与分类</a> <span>根据内容责任人、权限范围和更新频率划分知识库。跨库检索前确认用户可以访问哪些集合。</span></p>
<p id="platform-2"><a class="point-title" href="#platform-2">文档上传与批量导入</a> <span>每个文件分配处理编号并返回独立进度。批次部分失败时允许单独重试，不必重传已完成的文件。</span></p>
<p id="platform-3"><a class="point-title" href="#platform-3">知识库索引管理</a> <span>展示索引批次、模型版本、片段数、最近同步时间和可见状态。发布前对新旧批次做同题对照。</span></p>
<p id="platform-4"><a class="point-title" href="#platform-4">文档增删改查</a> <span>编辑保留历史版本与修改人，删除先撤销可见性。查看页面可以从正文定位到派生出的切片与索引。</span></p>
<p id="platform-5"><a class="point-title" href="#platform-5">数据同步与定时更新</a> <span>增量任务保存上次成功游标，定时核对遗漏事件。将迟到数据和源端删除纳入同步范围。</span></p>
<p id="platform-6"><a class="point-title" href="#platform-6">知识库访问权限控制</a> <span>分别管理上传、管理、检索和下载权限。角色变化后失效旧缓存，验证直接下载链接也随之受限。</span></p>
<p id="platform-7"><a class="point-title" href="#platform-7">检索效果监控</a> <span>跟踪空结果、候选数量、重排延迟和引用点击后的反馈。稳定的在线流量仍需配合标注样本判断相关性。</span></p>
<p id="platform-8"><a class="point-title" href="#platform-8">知识库质量评估</a> <span>专门抽检长表、矛盾资料、旧版与跨语言问题。按错误来源分给内容维护、解析、检索或生成模块。</span></p>
<p id="platform-9"><a class="point-title" href="#platform-9">文档处理失败重试和任务状态查询</a> <span>记录失败步骤、输入摘要与可重试原因。查询接口返回最后一次进度和下次计划时间，永久错误停止自动重试。</span></p>
<p id="platform-10"><a class="point-title" href="#platform-10">文档删除后的索引清理机制</a> <span>从来源 ID 枚举所有派生项，删除全文、向量、父块和答案缓存。清理完成后用原查询与直接引用分别复查。</span></p>
</div>

<h2 id="stack">七、核心技术栈</h2>

先选一条能从原件走到引用的最短链路。只有当评估集暴露出明确短板时，才追加 OCR、重排、图数据库或专用搜索服务。

<table class="stack-table">
<thead><tr><th>技术方向</th><th>备选工具与方法</th><th>选型与验证</th></tr></thead>
<tbody>
<tr id="stack-1"><th scope="row">文档解析</th><td>Unstructured、Docling、PyMuPDF</td><td>用同一批双栏与跨页样本比较 Docling、Unstructured 和 PyMuPDF 的阅读顺序与表格保真度。</td></tr>
<tr id="stack-2"><th scope="row">OCR</th><td>PaddleOCR、Tesseract</td><td>比较 PaddleOCR 和 Tesseract 的数字、单位与专业缩写错误率，不能只看全文字符准确率。</td></tr>
<tr id="stack-3"><th scope="row">数据处理</th><td>Python、Pandas</td><td>用 Pandas 给列设定显式类型，保留有前导零的编号，避免读入后变成另一个标识。</td></tr>
<tr id="stack-4"><th scope="row">Embedding</th><td>BGE、Qwen Embedding、OpenAI Embeddings</td><td>用相同标注集比较 BGE、Qwen Embedding 与托管接口，记录每千段编码时间及索引空间。</td></tr>
<tr id="stack-5"><th scope="row">向量数据库</th><td>Milvus、Qdrant、Chroma、FAISS</td><td>FAISS 适合先验证本地近邻搜索；需要服务端并发访问、持久化和过滤时，再比较对应数据库方案。</td></tr>
<tr id="stack-6"><th scope="row">RAG 框架</th><td>LlamaIndex、LangChain</td><td>在 LlamaIndex 或 LangChain 中分别导出切片、召回和重排结果，确认能独立替换各步骤。</td></tr>
<tr id="stack-7"><th scope="row">重排序</th><td>BGE Reranker、Cross-Encoder</td><td>Cross-Encoder 对每个候选都需要计算，先限制候选规模，再测重排后的首条有效证据排名。</td></tr>
<tr id="stack-8"><th scope="row">全文检索</th><td>Elasticsearch、OpenSearch</td><td>用 Elasticsearch 或 OpenSearch 对照不同分词与字段权重，单独测试型号、短语和别名。</td></tr>
<tr id="stack-9"><th scope="row">知识图谱</th><td>Neo4j</td><td>用 Neo4j 记录带来源的实体关系。上线前抽查同名消歧和多跳路径是否能逐边核对。</td></tr>
<tr id="stack-10"><th scope="row">业务数据库</th><td>MySQL、PostgreSQL</td><td>使用 MySQL 或 PostgreSQL 的只读视图提供稳定业务口径，记录查询快照时间和可见范围。</td></tr>
</tbody></table>

<h2 id="deliverables">八、阶段交付成果</h2>

可交付的知识库包括原始数据清单、解析与清洗流水线、切片规范、Embedding 与索引版本、在线检索接口、带引用的问答服务和管理界面。为每个模块保存一组输入输出样本，使解析、检索和生成能分别重放。

评估集单独维护问题、预期证据、允许身份、查询时点和可接受答案。同一个问题可以有多个正确来源，也可以在特定身份下没有可用答案。

<h3 id="deliverables-practice" class="practice-heading">交付时要附上什么</h3>
<div class="point-list">
<p id="deliverables-1"><a class="point-title" href="#deliverables-1">企业知识库</a> <span>整理数据目录、来源负责人、更新周期、授权规则和支持的提问范围，为每个集合提供代表性问题。</span></p>
<p id="deliverables-2"><a class="point-title" href="#deliverables-2">文档采集和解析系统</a> <span>保存各格式原件与预期解析结果，能重复执行导入并输出按文档统计的质量报告。</span></p>
<p id="deliverables-3"><a class="point-title" href="#deliverables-3">文档切片与向量化流水线</a> <span>交付分块参数、模型配置、任务状态与版本映射，支持只重跑失败批次。</span></p>
<p id="deliverables-4"><a class="point-title" href="#deliverables-4">向量检索系统</a> <span>提供带范围过滤的查询接口、性能基准和切换步骤，能解释当前结果由哪个索引生成。</span></p>
<p id="deliverables-5"><a class="point-title" href="#deliverables-5">RAG 问答引擎</a> <span>返回答案、证据、版本和明确的无答案状态，支持按问题编号回放检索与生成。</span></p>
<p id="deliverables-6"><a class="point-title" href="#deliverables-6">知识库管理平台</a> <span>演示建库、导入、错误重试、权限变更和删除核对，界面显示真实的处理进度。</span></p>
<p id="deliverables-7"><a class="point-title" href="#deliverables-7">检索质量评估数据集</a> <span>每题附查询者身份、查询时点、相关原文范围及可接受答案。保留需要拒答和多证据的问题。</span></p>
</div>

<h2 id="acceptance">九、阶段验收要点</h2>

假设一题共有 4 个相关片段，前 5 个结果包含其中 3 个。Precision@5 为 3/5，Recall@5 为 3/4。继续看生成答案时，把事实性陈述逐条拆开，检查哪些能由给出的证据支持。检索召回率和答案忠实度要分开报告。

验收时至少做一次全量导入和增量更新，抽查表格、图片和长文档。再撤回一份资料、降低一个账号的权限，分别重查原问题。无答案题单列拒答与误答情况。最后确认一条回答能从引文回到有权限访问的原始位置。

<h3 id="acceptance-practice" class="practice-heading">如何逐项验证</h3>
<div class="point-list">
<p id="acceptance-1"><a class="point-title" href="#acceptance-1">支持约定范围内的文档格式和数据来源</a> <span>对每种约定格式分别提交正常、空白和损坏样本，核对页面、标题和错误提示。</span></p>
<p id="acceptance-2"><a class="point-title" href="#acceptance-2">文档解析、切片和索引流程稳定</a> <span>中途终止一个导入批次再恢复，核对源文档数、有效块数与索引数，检查重复与缺失。</span></p>
<p id="acceptance-3"><a class="point-title" href="#acceptance-3">检索结果具有相关性和权限隔离</a> <span>用不同身份提相同问题。标注相关证据只在授权账号下命中，未授权内容不得进入生成上下文。</span></p>
<p id="acceptance-4"><a class="point-title" href="#acceptance-4">回答能够引用来源，无法确认时能够明确说明</a> <span>逐条点击引用并核对断言，再移除唯一依据，系统应停止给出原来的确定结论。</span></p>
<p id="acceptance-5"><a class="point-title" href="#acceptance-5">文档更新、删除能够正确同步到索引</a> <span>测量修改与撤回生效时间，同时查询全文、向量和答案缓存，确保旧片段不再作为当前依据。</span></p>
<p id="acceptance-6"><a class="point-title" href="#acceptance-6">有检索准确率、召回率和答案忠实度评估结果</a> <span>使用同一版评估集分别报告检索精确率、召回率和有据断言比例，附样本数与典型失败记录。</span></p>
</div>

知识检索一旦成为稳定的能力，就可以作为独立节点加入[工作流与多智能体协作](/agent-engineering/orchestration/)。
