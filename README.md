# Wang Xinfeng's Blog

Jekyll / GitHub Pages 技术博客。

新增或修改文章后，执行 `python scripts/build_connections.py` 更新真实反向引用和带理由的相关推荐，并一同提交 `_data/connections.json`。脚本仅使用 Python 标准库。

术语定义见 `_data/glossary.json`，系列复盘见 `_data/series_reviews.json`，固定版本的项目资料见 `_data/project_evidence.json`。项目资料卡表示查阅来源，不表示本轮测试通过。反馈状态在读者展开后主动加载自公开 GitHub Issues；关闭不会自动标为已修订。

深度教程写作见[文章规范](scripts/engineering-writing.md)和[可复用文章模板](scripts/templates/engineering-article.md)。专题的已有内容、缺口、问答状态与建设顺序见[知识覆盖清单](scripts/engineering-content-map.md)。

首页和系列文章共用 `_data/collections_guide.yml`。Agent 开发按固定链接排序，预览使用文章的中英文标题、导读和日期。旧专题入口跳转至对应阶段。归档只列出六篇，按阶段排序。

## AI Agent 全栈开发六讲

Tech、/tech/ 和 Series 共用六篇主线文章。按《AI Agent 全栈开发技术体系与实施路线图》第 2 至 7 章编排，正文各有 7、8、9、9、9、9 个主节，共 51 节，技术选型与验收材料随所属阶段呈现。顺序由 _data/collections_guide.yml 控制，文章的 stage 字段用于系列导航，comment_issue 指向本仓库的固定公开讨论帖。阅读页使用 _includes/volume-start.html、_includes/comments.html 和 assets/css/agent-series.css。评论按需从公开 API 读取，发表和回复在 GitHub 完成。旧工具篇链接跳转到第二篇工具小节。

运行 `python scripts/check_roadmap.py ../AI_Agent_全栈开发技术体系与实施路线图.md` 对照原始文档，检查每章小节、分点、选型名称和工具的顺序以及讲解是否非空。六篇共 461 条分点、52 行技术选型。讲解的技术深度仍需人工审阅。
