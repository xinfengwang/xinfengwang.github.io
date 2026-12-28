---
layout: default
title: 阅读指南与动手实验
description: 按学习目标选择 Agent 教程，跟着周报案例自测，用本地 Python 实验核对检索、执行与失败恢复。
permalink: /reading-guide/
---
<article class="narrow-page knowledge-page" markdown="1">

# 阅读指南与动手实验

<p class="guide-intro">如果你第一次搭 Agent，可以按顺序读六讲。手里已经有一个跑不稳的系统，就从它最先出错的那一步读起。</p>

## 带着问题读

- **想从零做一个能调用工具的助手。** 先[写清任务的验收条件](/agent-engineering/system-design/#needs)，再[跑通最小执行循环](/agent-engineering/agent-loop/#planning)。让工具返回空结果，观察它会补问、停止，还是继续重复调用。
- **知识库明明有资料，答案却漏了一半。** 从[切片对照实验](/agent-engineering/agent-context/#retrieval-lab)开始，再看[引用核对](/agent-engineering/agent-context/#rag)。用同一问题对照原文、候选片段和模型最后看到的材料。
- **操作超时，拿不准能不能重试。** 从[补发与回执](/agent-engineering/orchestration/#automation)读到[页面重连](/agent-engineering/evaluation-deployment/#report-case)，再检查[重复投递怎样影响成功率](/agent-engineering/operations/#report-case)。
- **准备技术面试。** 先试[可靠性与指标计算](/interviews/#agent-reliability)，再去[面试笔记](/interviews/)按题目、答案或题号搜索。可以在筛选结果里随机抽题，没把握的题点“加入复习”。
- **想看项目。** [手机操作知识库](/projects/#gui-knowledge)展示路径检索，[智能家居](/projects/#smart-home)展示多角色协作，[ReproLab](/projects/#reprolab)关注图表溯源。找外部项目可以用[周刊项目库](/weekly/projects/)。

## 跟一份周报走完六讲

每讲都有一个独立案例。下面的数字按开发顺序排列。也可以先[做六道情境题](/practice/)，遇到拿不准的选择再回正文看依据。

{% for step in site.data.report_case %}
**0{{ forloop.index }}　[{{ step.label }}]({{ step.article }})**　{{ step.title }}

{% endfor %}

<h2 id="labs">三个可以复跑的实验</h2>

下面的脚本使用 Python 3.11 或更高版本和标准库，不需要模型密钥。把同一实验的文件下载到同一个目录，在该目录里运行命令。六讲正文里的短代码可以单独复制执行，断言通过时通常没有输出。

### 工具什么时候应该停止？

下载 <a href="/assets/examples/agent-engineering/agent_loop.py" download>agent_loop.py</a> 和 <a href="/assets/examples/agent-engineering/support_acceptance.py" download>support_acceptance.py</a>。

```bash
python agent_loop.py
python support_acceptance.py
```

第一个脚本用固定输入检查权限、证据、重试和终止条件。第二个脚本刻意让候选版本少走一步。看到 `release gate: blocked` 表示回归测试拦住了缺少证据的改动。回到[第六讲的版本比较](/agent-engineering/operations/#evaluation)，想想仅比较两版总分会漏掉什么。

### 多取两条候选，答案就会更完整吗？

可以先在[第三讲的交互实验](/agent-engineering/agent-context/#retrieval-demo)里试一遍。选“按章节切片”，把候选数从 1 调到 3，看看退货问题的哪一半是在第三条里才找到的。再对照“扫描延迟”的公开和内部版本，看权限怎样影响检索结果。

下载 <a href="/assets/examples/rag/rag_lab.py" download>rag_lab.py</a>、<a href="/assets/examples/rag/corpus.json" download>corpus.json</a> 和 <a href="/assets/examples/rag/eval.json" download>eval.json</a>。

```bash
python rag_lab.py verify
python rag_lab.py chunk --top-k 1
python rag_lab.py chunk --top-k 3
```

在两次输出里找到 `section/tfidf`，对比 `complete_queries` 和 `mrr`。一个看证据是否齐全，另一个看第一处相关证据出现得有多早。用[第三讲的结果表](/agent-engineering/agent-context/#retrieval-lab)核对数字。

### 写入成功后进程退出，重启会写第二次吗？

下载 <a href="/assets/examples/agent-engineering/durable_receipts.py" download>durable_receipts.py</a>。

```bash
python durable_receipts.py
```

脚本使用临时目录中的两个 SQLite 数据库。它让子进程在目标库提交后退出，再恢复原任务。对照前两行的版本号和回执数，最后两行是预期的冲突检查。回到[第四讲的补发案例](/agent-engineering/orchestration/#report-case)，看看目标系统不能查单时还缺什么条件。

<h2 id="tools">阅读、保存与反馈</h2>

<details>
  <summary>怎样找小节、调整字号或继续上次阅读？</summary>
  <p>按 Ctrl+K、⌘K 或 / 打开<a href="/search/">站内搜索</a>，用空格分隔多个关键词。在文章页，电脑右侧和手机正文上方的“本文目录”可以查找标题、具体知识点和技术选型。点击带虚线的术语可查看解释。</p>
  <p>标题下方的“阅读设置”可以调整字体、字号与宽度。“专注阅读”可用 Esc 或退出按钮关闭。明暗主题默认跟随系统，手动选择后以你的设置为准。</p>
  <p>首页和系列页会显示最近没读完的文章。在文章页点“继续上次阅读”回到上次的小节。读完后，可以展开文末的“收藏、分享与勘误”标记已读。</p>
</details>

<details>
  <summary>收藏、摘录和离线保存有什么区别？</summary>
  <p>收藏会把链接放进<a href="/library/">我的书架</a>。选中文字并点“收藏摘录”，可以在书架补充笔记。导出的 Markdown 清单包含文章链接、进度和摘录，供自己留存。</p>
  <p>文章顶部的“离线保存”会下载正文和阅读素材。联网时优先打开最新页面，断网时使用手动保存的版本。在<a href="/offline/">离线文章</a>里可以删除副本。视频、外部链接和 GitHub 评论需要联网。</p>
  <p>这些记录和面试题的复习标记只保存在当前浏览器。清除站点数据或浏览器回收存储后可能丢失，禁止存储时也无法跨访问保留。重要笔记请另行备份。</p>
</details>

<details>
  <summary>怎样引用段落、报告问题或订阅更新？</summary>
  <p>选中文字可以复制、生成分享链接或带二维码的图片。小节末尾也有分享和反馈入口。文章改写后，旧链接可能无法精确定位。表格支持复制为表格数据或 Markdown，过宽的内容可以横向滚动。</p>
  <p>反馈面板会带上小节、引用和链接。请附上复现步骤和运行版本，核对后再到 GitHub 提交。文末可查看反馈记录、修改历史或通过“编辑原文 / 提 PR”修订文章。关闭的 Issue 只有带明确修复标签才会显示为已修订。</p>
  <p>评论和 Issue 都是公开的，请勿提交密钥、个人资料或内部数据。也可以<a href="/about/#contact">联系作者</a>，或通过 <a href="/feed.xml">RSS 订阅文章和周刊</a>。</p>
</details>

</article>
