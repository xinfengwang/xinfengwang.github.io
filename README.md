# Wang Xinfeng's Blog

Jekyll / GitHub Pages 技术博客。

## AI 开源周刊

入口为 `/weekly/`。每期保存在 `weekly/周一日期.md`，按北京时间周一归档，`published_on` 是实际采集日。周刊不进入六讲的 `_posts`。项目字段用单行 JSON 数组，模板统一生成 GitHub 和 README 链接。可手工添加已核实的 HTTPS 项目主页 `docs`。

跨期项目库位于 `/weekly/projects/`，同一 GitHub 仓库 ID 只展示最近一次收录。分类名称、别名和方向映射见 `_data/weekly_categories.json`。生成时根据选题方向、仓库主题、描述和简介匹配最多三类，必要时可编辑当期项目的 `categories` 数组。分类独立于每期选题方向 `area`，多智能体评测可以同时出现在两类。

GitHub Actions 的 AI Weekly 每日北京时间 08:00 计划运行。搜索近 35 天更新的 28 个主题和近 30 天新仓库，在 `blog-ops` 分支保留八天的 `ai-stars.json`。每周首次运行补充 GitHub Trending，优先使用榜单周增量，其余仓库有七天前的快照才显示净增。按仓库 ID 和完整名称排除历期已收录项目，同一期每个组织和细分方向最多一项。

选题综合周增量、相对增速、总量及最近四期各分类的收录次数。分大类轮流读取 README，给多智能体、评测与观测、模型与训练留出备选。每期优先从这三类中选两个不同主类，近期出现较少的优先。一个项目只占一个主类名额，项目库保留多个标签。其余名额优先分给本期尚未覆盖的大类。带开发工具标签的项目每期最多一个，上期已选过时优先让给其他方向。复核不通过时重新选择，某类缺少合适候选则由其他类补位。

创刊前回顾标记为 `recap: true`，按 `issue` 和 `week_end` 显示所属周，`published_on` 为实际补录日，`chart_url` 指向当周快照。回顾参与去重，不占正式期号。

仅本周缺刊时用运行器上的 Qwen 生成及复核 5 至 6 项。资料不足或生成失败时保留旧刊，次日重新尝试。创建新文件后主动请求 Pages 构建。手动运行 `preview` 会更新当日快照并将试稿输出到任务摘要，`publish` 只补缺刊。若文件已创建但 Pages 构建失败，可在 Pages 的构建记录里重跑。运行 `node --test .github/blog/ai-weekly.test.mjs` 检查日期、增长、去重和生成约束。

## 文章维护

新增或修改文章后，执行 `python scripts/build_connections.py` 更新真实反向引用和带理由的相关推荐，并一同提交 `_data/connections.json`。脚本仅使用 Python 标准库。

术语定义见 `_data/glossary.json`，系列复盘见 `_data/series_reviews.json`，固定版本的项目资料见 `_data/project_evidence.json`。项目资料卡表示查阅来源，不表示本轮测试通过。反馈状态在读者展开后主动加载自公开 GitHub Issues；关闭不会自动标为已修订。

深度教程写作见[文章规范](scripts/engineering-writing.md)和[可复用文章模板](scripts/templates/engineering-article.md)。专题的已有内容、缺口、问答状态与建设顺序见[知识覆盖清单](scripts/engineering-content-map.md)。

首页和系列文章共用 `_data/collections_guide.yml`。Agent 开发按固定链接排序，预览使用文章的中英文标题、导读和日期。旧专题入口跳转至对应阶段。归档只列出六篇，按阶段排序。

## AI Agent 全栈开发六讲

Tech、/tech/ 和 Series 共用六篇主线文章。按《AI Agent 全栈开发技术体系与实施路线图》第 2 至 7 章编排，正文各有 7、8、9、9、9、9 个主节，共 51 节，技术选型与验收材料随所属阶段呈现。顺序由 _data/collections_guide.yml 控制，文章的 stage 字段用于系列导航，comment_issue 指向本仓库的固定公开讨论帖。阅读页使用 _includes/volume-start.html、_includes/comments.html 和 assets/css/agent-series.css。评论按需从公开 API 读取，发表和回复在 GitHub 完成。旧工具篇链接跳转到第二篇工具小节。

运行 `python scripts/check_roadmap.py ../AI_Agent_全栈开发技术体系与实施路线图.md` 对照原始文档，检查每章小节、分点、选型名称和工具的顺序以及讲解是否非空。六篇共 461 条分点、52 行技术选型。讲解的技术深度仍需人工审阅。
