---
name: subject-review-generator
description: 学科复习网页生成器（主编排）。输入 /生成复习页 + 资料文件夹 + 学科名，以严谨的数据提取与双源校对为兜底底座，赋能 Agent 结合学科气质自由选择稳健模板兜底（路线 A）或学科创意构建（路线 B：魔改模板/自由定制），产出单文件复习网页。
---

# 学科复习网页生成器（主编排）

> **核心理念：数据底座严密兜底，模板视觉高度统一，创意在插槽上自由生长。**
>
> 模板已拆解为模块化结构件目录 `./template-kit/`（样式 Token、三栏布局、知识卡与掌握度三档竖线、六类题型与错题本、创意插槽运行时 `window.RV_KIT`）。**无论路线 A 还是路线 B，均沿用同一套 Soft UI 视觉基因与知识卡体系**——创意模式**不从头重造整站**，而是直接去 `./template-kit/` 查阅可用结构件，通过 `RV_KIT.registerTab` / `RV_KIT.registerDetailWidget` 在原页面内新增学科专属互动 Tab（如动态曲线实验台、抑制对比矩阵、时间轴、病例推理台）和详情微交互。

## 触发条件

用户说「生成复习页」「/subject-review-generator」「把资料做成复习网页」或提供了资料文件夹路径/学科名时启动。优先从用户消息提取资料路径、学科名与偏好；缺什么补问什么，不机械向用户复述技能手册。

## 输入与输出

- **输入**：资料文件夹路径（PDF / Word / PPT / Markdown / 纯文本 任一或混合）+ 学科名（可从文件夹或文档推断）
- **输出**（默认落在资料文件夹内的 `<学科名>/` 子目录）：
  - `index.html`：单文件复习网页（双击即开，零外部 CDN / 字体请求；公式内联 KaTeX MathML，化学结构式内联 SVG）
  - `answer-audit.md`：题目答案双源审查报告
  - `polish-report.md`：优化与验收摘要（记录关键改进、创意亮点与修复项）
  - `theme.css`（可选，路线 A 或路线 B 模板魔改使用独立主题文件时保留）

## 工作目录契约（资料文件夹 `xxx/` 内部）

中间产物与最终交付统一收口在 `xxx/` 内，避免在工作目录外或 `xxx/` 根目录散落文件：

```text
xxx/
├── data/
│   ├── raw/          # 清洗后文本 (*_clean.txt)
│   ├── processed/    # 结构化数据 data.json（categories + questions + formulas + config）
│   ├── sample/       # 模板副本（走路线 A 或基于 v3 魔改时存放，绝不直接改源 samples/）
│   └── temporary/    # 解析报告、分批中间 JSON、校验报告、一次性临时脚本
└── <学科名>/         # 最终交付产物（index.html、answer-audit.md、polish-report.md 等）
```

> 本家族脚本一律保留在各 skill 自带 `scripts/` 目录中通过 `__dirname` 定位资源，不要复制到工作目录。

## 路径解析约定

| 写法 | 含义 | 示例 |
|---|---|---|
| `./xxx` | 当前 skill 目录自带资源 | `./scripts/fill-template.js`、`./docs/GUARDRAILS.md`、`./samples/` |
| `<同级skill:名称>/xxx` | 同目录兄弟 skill 资源 | `<同级skill:rv-data-builder>/scripts/renumber-chapters.js` |
| `<review-page-skill>/xxx` | 家族根（向上查找 `review-page-skill` 目录） | `docs/GUARDRAILS.md`、`samples/` |
| `xxx/data/sample/` | 当前学科模板副本 | `xxx/data/sample/基础模板-复习页-v3.html` |

---

## 一、四条不可妥协的核心底线（所有路线通用）

无论你直接套兜底模板，还是从头打造一个独一无二的学科学习应用，以下 4 条底线不可放松：

1. **单文件离线可用**：最终交付是自包含 `index.html`，断网双击即开，零外链 CDN/字体；公式构建期转 MathML、化学结构式内联 SVG。
2. **资料完整、考点不删**：文档提取须过完整性检查（防 PDF/DOC 静默少提）；结构化是重组表达，**不删核心考点、不编造事实**。
3. **事实与科学零幻觉**：
   - 题目答案必须经过双源对比核验（资料原文必查，联网可用时追加检索）并产出 `answer-audit.md`；
   - 化学结构式绝不凭记忆手写 SMILES，必须走 `build-formulas.py`（PubChem 定案 + ChEBI 复核 + RDKit 校验出图）。
4. **交互零报错、可读可用**：零运行时 JS 异常、题型判分与错题本逻辑正确、对比度满足 WCAG AA（≥4.5:1）、移动端可用、无未替换占位符。

> 详细护栏见 `./docs/GUARDRAILS.md`——**第一部分（通用核心护栏）**所有路线必读；**第二部分（v3 模板避坑指南）**仅在复用 v3 模板时按需查阅。

---

## 二、双轨构建路线（稳健兜底 + 创意自由）

完成数据底座并通读资料后，由 Agent 结合学科特质、资料体量与用户偏好在两条路线中选择：

| 路线 | 定位 | 做法与自由度 | 适用场景 |
|---|---|---|---|
| **路线 A · 稳健兜底（Fallback）** | 高下限安全网 | 直接使用 `基础模板-复习页-v3.html` + `patch-enhance.js` + `fill-template.js`，配套 `render-compare.js` + `check-theme.js` 把关 | 超厚教材求稳、时间紧、用户指定经典三栏 Soft UI、或创意方案出现风险时随时回退 |
| **路线 B · 原模板创意扩展（Creative Kit）** | 在原模板上做插件式创意扩展 | **不从头搭建网页，观感 100% 统一**：<br>① 直接查阅 `./template-kit/KIT-README.md` 与 `styles/01-tokens.css` / `06-creative-slots.css`；<br>② 保留全部知识卡、掌握度三档竖线、筛选轨、六类题型与错题本；<br>③ 编写学科专属创意插件（`xxx/data/temporary/creative/*.js|*.css`），用 `RV_KIT.registerTab()` 新增互动 Tab（如曲线图/对照台/流程演示）、用 `RV_KIT.registerDetailWidget()` 增强知识卡详情；<br>④ 一行 `node ./scripts/build-from-kit.js --data ... --theme ... --creative ... --out index.html` 打包成单文件 | **默认鼓励优先采用**：既保住全学科复习页观感统一，又能按学科痛点做出真正好用的互动实验与视觉亮点 |

> **兜底承诺**：路线 B 若在复杂交互中出现难以收敛的缺陷，随时可无损退回**路线 A**——因为两条路线共享同一份严格校验过的 `data.json`。

---

## 三、柔性工作流（四大阶段，按资料体量自适应）

> **轻量自适应原则**：
> - **厚教材 / 多文档**：按章节分批执行，善用脚本与子代理防截断。
> - **薄资料 / 讲义 / 轻量复习单**：允许在同一上下文内顺滑合并相邻步骤（例如提取清洗与建模连贯完成），不搞形式主义重复交接，但**提取校验、公式权威校验与答案双源核对不可省**。
> - **先做底座、读懂资料再聊创意**：路径和学科名就绪后直接启动阶段 1，读完真实资料后再向用户对齐创意方向（若用户明确说“你自由发挥/直接做好”，Agent 自主选最优方案直通交付）。

### 阶段 1 · 资料提取与数据底座（硬底座）

1. **快速过通用护栏**：读 `./docs/GUARDRAILS.md` 第一部分；若走路线 A 再看第二部分。
2. **初始化工作目录**：创建 `xxx/data/{raw,processed,sample,temporary}` 与 `xxx/<学科名>/`。需参考或魔改模板时，复制 `cp ./samples/基础模板-复习页-v3.html xxx/data/sample/`（**绝不修改源 `samples/`**）。
3. **提取与清洗（`rv-doc-extractor`）**：`extract-any.py` 提取 → `clean-text.js` 清洗为 `*_clean.txt` → 跑 `check-extraction.js` 防静默少提（PDF/DOC 异常补跑备选）。
4. **知识与习题建模（`rv-data-builder`）**：通读全部 `*_clean.txt`，建立 `categories[]`、`questions[]` 与 `formulas`（math/chem 语义标记，chem 的 `smiles` 留空）；用 `renumber-chapters.js`、`check-categories.js`、`check-formulas.js` 校验。

### 阶段 2 · 学科洞察与创意构思（赋予灵魂）

5. **学科学习体验设计**（必须基于已通读的真实资料，引用具体章节/概念）：
   - 诊断这门学科的**核心痛点与记忆结构**：是易混对比？公式推演？空间/解剖结构？时间因果？流程状态？还是实战案例？
   - 参考 `node ./scripts/list-modules.js` 查看已有模块库，同时构思 **1~2 个贴合本学科的创意交互或视觉亮点**（例如：互动公式参数滑块、病例/实验对照工作台、可缩放时间轴、机制分步演示、盲测速记翻牌等）。
   - **确认路线与风格**：若尚未授权自动执行，向用户一次性简明呈现「推荐路线（A 兜底 / B 创意）+ 视觉气质 + 特色交互构想」确认后即写入 `config` 并继续。

### 阶段 3 · 内容深化、题库与科学核验（硬品质）

6. **内容结构化与公式出图（`rv-content-refiner`）**：
   - 逐卡重组表达，**考点 100% 保真**。路线 A 按 v3 三段式与 4 种增强标记格式输出；路线 B 可按学科特点自由采用更具教学感染力的结构化排版（并允许扩展概念卡专属字段）。
   - 含化学结构式时，必跑 `build-formulas.py <data.json> --write` 完成 PubChem 定案 + ChEBI 复核 + RDKit 出矢量 SVG，并跑 `check-formula-coverage.js`。
7. **出题与双源审题（`rv-quiz-designer` + `rv-answer-verifier`）**：
   - 确保 `isKey: true` 必背考点全覆盖，题型依学科特点灵活搭配，每题配实质解析（`check-explanation.js` + `dedup-questions.js`）。
   - 逐题完成双源核验（资料原文必查，联网可用时追加检索）并输出 `<学科名>/answer-audit.md`。
8. **数据校验（`rv-verifier` 阶段①）**：校验 `data.json` 结构、引用完整性、题库规范与必背覆盖。

### 阶段 4 · 网页构建、分层验收与打磨

9. **构建网页（`rv-builder` + `build-from-kit.js`）**：
   - **路线 A（稳健兜底）**：`rv-builder` 生成主题 `theme.css` → 运行 `node ./scripts/build-from-kit.js --data xxx/data/processed/data.json --theme xxx/<学科名>/theme.css --out xxx/<学科名>/index.html`（或用 `patch-enhance.js` + `fill-template.js`）直接输出单文件网页。
   - **路线 B（原模板创意扩展）**：
     - 先读 `./template-kit/KIT-README.md` 与 `./template-kit/styles/01-tokens.css`、`06-creative-slots.css`，**直接复用原模板全部 CSS Token、知识卡与掌握度体系**；
     - 在 `xxx/data/temporary/creative/` 下编写学科专属创意插件（如 `01-curve-lab.js` 用 `RV_KIT.registerTab()` 注册互动曲线 Tab、`RV_KIT.registerDetailWidget()` 在知识卡详情下加联动小工具）；
     - 运行 `node ./scripts/build-from-kit.js --data xxx/data/processed/data.json --theme xxx/<学科名>/theme.css --creative xxx/data/temporary/creative --out xxx/<学科名>/index.html` 一步编译并展开全部 MathML 与化学 SVG。
   - 若诞生了可跨学科复用的通用好组件，可经 `rv-module-developer` 沉淀入库；若为学科专属创意插件，随本次构建内联进页面即可。
10. **分层验收（`rv-verifier` 阶段②）**：
    - **所有路线必过（通用核心验收）**：零运行时报错、全部章节与概念无遗漏且无 `{{`/`[[` 占位残留、公式与化学结构式正确渲染、题库各题型判分与错题本正常、WCAG 对比度达标、移动端可用、`answer-audit.md` 完整。
    - **仅路线 A 追加**：`render-compare.js` + `check-theme.js`（v3 模板一致性与浅色硬编码审计）。
11. **体验打磨（`rv-polisher`）**：站在真实学习者视角审视视觉质感、信息层级、微交互与边界 bug（可调 `recheck` / `de-slop` / `emil-design-eng`），修后回归核心验收，产出 `<学科名>/polish-report.md`。
12. **可选拓展**：多学科合集/打印导出走 `rv-bundle-export`；后续资料变更或二次改版走 `rv-updater`。

### 阶段 5 · 成长复盘（🔴必做，双维沉淀不注水）

本家族是**持续进化的成长型 skill**，每轮交付末尾花 30 秒做一次双维复盘：

1. **新坑固化（防重犯）**：本次若踩到跨学科通用新坑，按原永久编号顺延追加至 `./docs/GUARDRAILS.md`（通用坑入第一部分、v3 模板坑入第二部分，从 `#54` 顺延永不断号），详细来龙去脉记入 `./docs/EVOLUTION.md`；能写进校验脚本的优先固化进脚本。
2. **好创意沉淀（可复用）**：本次在路线 B 若诞生了体验极佳的通用交互或视觉范式——可复用 JS 组件通过 `rv-module-developer` 审查登记入 `modules/manifest.json`；可复用设计/教学范式顺延追加至 `GUARDRAILS.md` 第三部分（`P4`, `P5`…）。
3. **诚实不注水**：若本轮平稳顺畅、确实无新通用坑或新范式，直接在交付汇报里简记一句「成长复盘：本轮无新增通用护栏/范式」，不强行凑字数。

---

## 数据契约速览

- **核心字段**：`{ subject, categories: [{ id, name, icon, subcategories: [{ id, name }], concepts: [{ id, title, subcategory, mastery("掌握"|"熟悉"|"了解"), summary, content, tags, isKey, formulas? }] }], questions: [{ id, chapter, type("single"|"multi"|"tf"|"fill"|"terminology"|"essay"), stem, options, answer, explanation }], config }`
- **公式占位符**：正文、选项、答案、解析中的 `[[math:id]]` / `[[chem:id]]` 在构建期统一展开为 KaTeX MathML 与内联 SVG，成品 `index.html` 不得残留源码或占位符。
- **创意扩展字段（路线 B 允许）**：在不破坏上述核心字段的前提下，可在 `concept`、`category`、`question` 或 `config` 上按需增加学科专属字段（如 `timelineYear`、`caseStudy`、`derivationSteps`、`codeExample`、`interactiveParams` 等），供定制界面渲染。

## 协作技能

- **数据与核验底座**：`rv-doc-extractor`、`rv-data-builder`、`rv-content-refiner`、`rv-quiz-designer`、`rv-answer-verifier`、`rv-verifier`
- **构建、创意与打磨**：`rv-builder`、`rv-polisher`、`rv-module-developer`、`ui-ux-pro-max`、`emil-design-eng`、`de-slop`、`web-animations`、`recheck`
- **维护与导出**：`rv-updater`、`rv-bundle-export`
