---
name: rv-verifier
description: 质检验收。阶段①校验 data.json 数据质量与覆盖；阶段②按构建路线分层验收页面（通用核心功能/科学渲染/可读性全路线必过，v3 模板一致性与主题审计仅路线 A 启用）。
---
> **护栏必读**：执行前先读 `<review-page-skill>/docs/GUARDRAILS.md`（第一部分通用核心护栏所有路线必守；第二部分仅路线 A 验收时参照）。

# 质检验收（rv-verifier）

> **定位**：守住「内容真、覆盖全、能运行、无幻觉、好用」的底线，同时**不再用 v3 模板的外观一致性去扼杀路线 B 的创意设计**。
> 任何一项适用验收项不通过 → 明确报 `FAIL + 原因 + 涉及 id/位置`，绝不静默通过。

## 触发条件

- **阶段 ①（数据校验）**：主编排阶段 3 末尾（出题与答案审查之后）
- **阶段 ②（页面验收）**：主编排阶段 4（网页生成之后、打磨之前及打磨回归）
- 独立调用：`/rv-verifier` + `data.json` 或 `index.html`

## 输入与输出

- **阶段 ①**：输入 `xxx/data/processed/data.json` → 输出 `xxx/data/temporary/check-report.md`
- **阶段 ②**：输入 `xxx/<学科名>/index.html` + `data.json` + `xxx/<学科名>/answer-audit.md` → 输出 `xxx/data/temporary/verify-report.md`

---

## 阶段 ① · 数据校验（所有路线必做）

逐项核验 `data.json`，全部 PASS 才进入网页构建：

1. **结构完整**：`subject`、`categories`、`questions` 存在且 `categories` 非空；JSON 语法合法（`JSON.parse` 无报错）。
2. **概念质量**：`id` 全局唯一；`title` / `summary` / `content` 非空；`subcategory` 引用存在且 `subcategories[].name` 为人类可读名称（非裸 ID）；`mastery ∈ {掌握, 熟悉, 了解}` 且非全标同一档（跑 `<同级skill:rv-data-builder>/scripts/check-categories.js`）。
3. **章节与题库规范**：`questions[].chapter ∈ categories[].id`；`type ∈ {single, multi, tf, fill, terminology, essay}`（或路线 B 声明的自定义扩展题型）；`single/multi` 的 `options` 纯文本无 `A.` 序号前缀且 `answer` 为合法索引；`explanation` 非空且为实质解析（跑 `<同级skill:rv-data-builder>/scripts/check-explanation.js`）。
4. **必背考点覆盖**：每个 `isKey: true` 概念至少被一道题关联覆盖。
5. **公式与化学式闭环（若含 `formulas`）**：跑 `<同级skill:rv-data-builder>/scripts/check-formulas.js` 与 `<同级skill:rv-content-refiner>/scripts/check-formula-coverage.js`，确认化学结构式均经权威库与 RDKit 校验且正文占位符全闭合。
6. **v3 增强标记格式（仅路线 A 或启用 v3 速览时必跑）**：跑 `<同级skill:rv-data-builder>/scripts/check-enhance.js` 与 `check-enhance-coverage.js`。

---

## 阶段 ② · 页面验收（按路线分层）

### 通用核心验收（Core AC1–AC10，路线 A 与路线 B 全部必过）

| 编号 | 验收项 | 验证方式 |
|---|---|---|
| **Core-1** | **零启动与运行报错**：页面脚本语法合法、初始化无控制台异常、核心视图正常渲染 | 路线 A/模板魔改跑 `node ./scripts/test-boot.js <index.html>`；路线 B 自由定制跑同等 Node/vm 或浏览器无报错冒烟校验 |
| **Core-2** | **单文件完全离线**：零外链 `<script src="http...">` / `<link href="http...">` / CDN 字体，双击即开 | 源码扫描 + 本地直接打开核验 |
| **Core-3** | **数据全量无残留**：全部章节与概念可浏览/检索；源码与页面文本中无 `{{`、`[[math:`、`[[chem:` 等未展开占位符 | 文本扫描 + 抽查渲染结果 |
| **Core-4** | **公式与化学结构式渲染正确**：公式以 MathML 展示（无原始 `\frac`/`\sqrt` 源码裸露，`<annotation>` 已隐藏，不竖向折断）；化学式为内联清晰 SVG（图注不被裁切） | 渲染检查 + 视觉抽查 |
| **Core-5** | **题库与判分逻辑准确**：启用的全部题型均可作答/查看解析；判断题同类型归一化（点对判对、点错判错）；多选题错选标错、正确标绿；答案与解析不重复叠加前缀 | 路线 A 跑 `node ./scripts/check-quiz-logic.js <index.html>`；路线 B 逐题型实测判分与展示 |
| **Core-6** | **错题本与进度持久化**：所有判错入口同步收录至错题本、移除后计数同步、刷新页面后收藏/进度/错题不丢失，且 `localStorage` 键含学科标识防串味 | 交互验证 / 源码逻辑核验 |
| **Core-7** | **必背覆盖与答案双源审计**：`xxx/<学科名>/answer-audit.md` 存在，覆盖全部题目且有明确证据来源 | 对账 `questions.length` 与报告条数 |
| **Core-8** | **学科专属创意/模块可用**：阶段 2 选定的已有模块或自定义创意交互功能真实可点、状态联动正常、无死按钮或空面板 | 逐功能交互核验 |
| **Core-9** | **可读性与对比度（WCAG AA）**：正文/标签/按钮/高亮区域无浅底亮字、无亮色压白字、无直角外框光圈，对比度 ≥ 4.5:1 | 视觉检查 + 关键色值核算 |
| **Core-10** | **响应式可用**：桌面端与移动端（<768px）均无横向溢出裁切，导航切换与触控目标顺畅 | 窄屏/宽屏切换核验 |

### 路线 A 兜底模板附加验收（仅走路线 A 时追加）

走路线 A（直接沿用 `基础模板-复习页-v3.html`）时，额外执行以下 3 项脚本/契约把关：

- **TPL-1 · 模板完整性**：`node ./scripts/render-compare.js <成品> <xxx/data/sample/原模板副本>`（CSS/JS 完整性与变量覆盖）。
- **TPL-2 · v3 主题硬编码审计**：`node ./scripts/check-theme.js <成品>` 报 0 处未覆盖、无直角光圈（暗色主题硬门槛）。
- **TPL-3 · v3 详情增强与未选模块隔离**：含 `【】` 标记的概念可渲染增强卡且原文已剥离；未选模块代码未混入页面。

> **重要**：走**路线 B（创意构建）**时，不强制要求三栏 Grid、不跑 `render-compare.js` 对比原模板行数、也不因主动重构了样式而触发 `check-theme.js` 的 v3 浅色选择器误报——以 **Core-1 至 Core-10** 作为唯一权威验收标准。

---

## 阶段自检与协作

- 阶段①报告 `check-report.md`、阶段②报告 `verify-report.md` 须明确标出所走路线（A 或 B）与逐项 PASS/FAIL 结论；任一项 FAIL 明确指出原因与定位，退回对应工位（数据问题 → `rv-data-builder`/`rv-quiz-designer`；页面与交互问题 → `rv-builder`/`rv-polisher`）修复并复验。
- 脚本工具：`./scripts/test-boot.js`、`./scripts/check-quiz-logic.js`、`./scripts/render-compare.js`、`./scripts/check-theme.js`。
