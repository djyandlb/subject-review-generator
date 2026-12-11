---
name: rv-polisher
description: 最终优化与打磨。站在真实学习者视角对生成的复习网页进行全面彻查（UI 美感、交互流畅度、学科体验细节、潜在 Bug），修复并回归验证，产出 polish-report.md。
---
> **护栏必读**：执行前必须先读 `<review-page-skill>/docs/GUARDRAILS.md` 全文。

# 最终优化与打磨（rv-polisher）

> **定位**：把「能跑的复习页」打磨成「学生真愿意打开背书刷题的好产品」。在严格保持 v3 Soft UI 三栏骨架与主题统一的前提下，彻底清除 Bug、对齐细节、优化扩展组件观感与微交互体验。

## 触发条件

- 主编排阶段 4（`rv-verifier` 阶段②验收之后）
- 独立调用：`/rv-polisher` + 目标 `index.html`

## 输入与输出

- **输入**：生成的 `xxx/<学科名>/index.html`、配套 `data.json`、验收报告 `verify-report.md`
- **输出**：优化后的 `index.html` + `xxx/<学科名>/polish-report.md`（按 Bug / UX / UI 列出「问题 → 改法 → 验证结果」）

---

## 工作流程

### 1. 全面诊断（Bug + 学习体验 + 视觉去 AI 味）
- 对目标 `index.html` 进行代码与体验扫描（大型复杂页面可调 `recheck` 深度彻查；视觉审查可结合 `de-slop` / `emil-design-eng`）：
  - **Bug 维度**：事件绑定失效、状态不同步、边界空值、题型判分/错题本异常、公式或 SVG 溢出裁切。
  - **UX 维度**：复习路径是否顺手（快速切章、快捷键/翻页、搜索高亮、错题回看、移动端抽屉与触控目标 ≥40px）、反馈是否及时克制。
  - **UI 维度**：信息层级与留白节奏、配色对比度（≥4.5:1）、去 AI 模板味（去掉多余装饰徽章、泛滥 Emoji、无意义霓虹渐变），让视觉更贴合当前学科气质。

### 2. 优化边界（严格统一，不改骨架）
- 聚焦修 Bug、细节间距、对比度、交互顺滑度、主题硬编码覆盖以及扩展组件的 CSS 对齐与视觉统一（如侧栏对齐、滑块质感、表格防折行、按钮克制美观）；**禁止破坏 v3 三栏骨架，所有样式调整必须走 `:root` 变量与 `06-creative-slots.css` 基类**。

### 3. 逐项修复与回归验收
- 修复后立即重跑 `rv-verifier` 阶段②全量 4 道脚本验收（`test-boot.js` / `check-quiz-logic.js` / `render-compare.js` / `check-theme.js` 全 PASS）。
- 撰写 `xxx/<学科名>/polish-report.md`，记录关键修复与体验提升点，做到可追溯。
- **双维成长沉淀**：若本次发现**跨学科通用的新坑**，按永久编号顺延补充到 `<review-page-skill>/docs/GUARDRAILS.md`（通用坑入第一部分、v3 坑入第二部分）与 `EVOLUTION.md`；若本次打磨出**值得跨学科复用的优秀交互/视觉范式**，沉淀到 `GUARDRAILS.md` 第三部分（`P*` 顺延）或经 `rv-module-developer` 入库。学科特有调整只留在 `polish-report.md`，无新通用沉淀如实略过、不注水。

## 协作技能

- 深度排查：`recheck`、`code-review`、`superpowers-systematic-debugging`
- 视觉与动效打磨：`emil-design-eng`、`de-slop`、`ui-ux-pro-max`、`web-animations`
- 回归验证：`rv-verifier`
