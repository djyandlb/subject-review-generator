---
name: rv-verifier
description: 质检验收工位（主编排第 7 步与第 10 步）。阶段①校验 data.json 数据质量、增强标记与公式闭环；阶段②对最终 index.html 执行全量无豁免验收（启动与交互、题型判分与错题本、v3 模板一致性、主题审计及扩展组件 CSS 挂载与视觉统一检查）。
---
> **护栏必读**：执行前必须先读 `<review-page-skill>/docs/GUARDRAILS.md` 全文。

# 质检验收（rv-verifier）

> **定位**：刚性质量守门员。**不分模式、没有任何豁免条款**——所有交付页面一律通过同一套全量脚本与检查清单。任何一项不通过，明确报 `FAIL + 原因 + 涉及 id/位置` 并退回对应工位返工，绝不带病放行。

## 触发条件

- **阶段 ①（数据校验）**：主编排第 7 步（出题与答案审查之后、构建之前）
- **阶段 ②（页面验收）**：主编排第 10 步（网页生成之后、打磨之前及打磨回归）
- 独立调用：`/rv-verifier` + `data.json` 或 `index.html`

## 输入与输出

- **阶段 ①**：输入 `xxx/data/processed/data.json` → 输出 `xxx/data/temporary/check-report.md`
- **阶段 ②**：输入 `xxx/<学科名>/index.html` + `data.json` + `xxx/<学科名>/answer-audit.md` → 输出 `xxx/data/temporary/verify-report.md`

---

## 阶段 ① · 数据校验（第 7 步，全项必过）

逐项核验 `data.json`，全部 PASS 才允许进入 `rv-builder`：

1. **结构完整**：`subject`、`categories`、`questions` 存在且 `categories` 非空；UTF-8 合法 JSON。
2. **概念质量与三档分级**：`id` 全局唯一；`title` / `summary` / `content` 非空；`subcategory` 引用存在且 `name` 为人类可读名称；`mastery ∈ {掌握, 熟悉, 了解}` 且非全标同一档 → 跑 `<同级skill:rv-data-builder>/scripts/check-categories.js <data.json>`（退出码 0）。
3. **题库、选项均衡与清晰解析**：`questions[].chapter ∈ categories[].id`；`type ∈ {single, multi, tf, fill, terminology, essay}`；`options` 纯文本无 `A.` 前缀且 `answer` 合法；单选题答案在 A/B/C/D 间均衡分布（无扎堆 A）；六类题型 `explanation` 清晰有实质依据与排错/错因定位 → 跑 `<同级skill:rv-quiz-designer>/scripts/balance-options.js <data.json> --check` 与 `<同级skill:rv-data-builder>/scripts/check-explanation.js <data.json>`（均退出码 0）。
4. **必背考点全覆盖**：每个 `isKey: true` 概念至少关联 1 道题。
5. **正文微结构化与增强标记校验**：跑 `<同级skill:rv-content-refiner>/scripts/check-prose-structure.js <data.json>`、`<同级skill:rv-data-builder>/scripts/check-enhance.js <data.json>` 与 `<同级skill:rv-content-refiner>/scripts/check-enhance-coverage.js <data.json>`（均退出码 0，确保每张卡具备精炼 `概述：`、正文无大段实心文字墙与空行占位，已穿插的增强块语法合法且无盲目堆砌）。
6. **公式与化学结构式闭环（若含 `formulas`）**：跑 `<同级skill:rv-data-builder>/scripts/check-formulas.js` + `<同级skill:rv-content-refiner>/scripts/check-formula-coverage.js`（均退出码 0）。

---

## 阶段 ② · 页面全量验收（第 10 步，四道脚本全跑 + 人工核验，零豁免）

### 必跑自动化脚本（全部退出码 0 才算过）

```bash
node ./scripts/test-boot.js xxx/<学科名>/index.html
node ./scripts/check-quiz-logic.js xxx/<学科名>/index.html
node ./scripts/render-compare.js xxx/<学科名>/index.html <同级skill:subject-review-generator>/samples/基础模板-复习页-v3.html
node ./scripts/check-theme.js xxx/<学科名>/index.html
```

### 验收清单（AC1–AC16，全部必过）

| 编号 | 验收项 | 验证方式 |
|---|---|---|
| **AC1** | **零启动与运行报错**：页面初始化、章节切换、筛选、刷题弹窗、全部扩展 Tab 渲染无任何异常 | `test-boot.js` PASS |
| **AC2** | **单文件完全离线**：零外链 `<script src="http">` / `<link href="http">` / CDN 字体，双击即开 | 源码扫描 |
| **AC3** | **无占位残留**：源码与渲染结果无 `{{`、`[[math:`、`[[chem:`、`/*__KIT_` 残留 | `check-quiz-logic.js` + 扫描 |
| **AC4** | **公式与化学结构式渲染正确**：公式为 MathML（隐藏 `<annotation>`，不竖折）；化学式为内联 SVG（图注不裁切） | `check-quiz-logic.js` + 抽查 |
| **AC5** | **章节手风琴习题、真题标签置顶、六类题型与新版刷题模式**：习题侧边栏章节手风琴与知识点章节 1:1 对齐（零孤儿题），点击左侧三角箭头仅控展开/折叠不跳转；全部题目含统一 `source`/`isReal`/`tags` 标记，真题归章并在每章每题型内稳定置顶且仅在题号前单处标注 `【真题】`；筛选条单行横向滚轮/手势可滑；列表 25 题按需懒加载；六类题型判分与新版 Soft UI 刷题模式正常 | `check-quiz-logic.js` + 冒烟 PASS |
| **AC6** | **错题本、已做记录、进度持久化与零重绘即时同步钩子**：所有判错入口同步进错题本并原地刷新徽章（不重播动画）；`localStorage` 键含学科标识（`STORAGE_FAV`/`STORAGE_WRONG`/`STORAGE_PROGRESS`/`STORAGE_DONE`）防串味；若已绑定跨设备同步码可静默走防抖+SSE+键级 LWW 即时同步且离线/无后端时不报错 | `check-quiz-logic.js` PASS |
| **AC7** | **v3 Soft UI 骨架与交互完整**：三栏 Grid、掌握度三档竖线、筛选轨滑块、卡片错峰淡入、正文原位增强块渲染均完好（顶栏简洁，无多余「速览」按钮） | `render-compare.js` PASS |
| **AC8** | **主题与 RGB 变量完整同步**：无未覆盖浅色/冷色硬编码、无直角光圈、`--accent-rgb`/`--header-rgb` 与主色一致、WCAG AA ≥ 4.5:1 | `check-theme.js` PASS |
| **AC9** | **增强块原位穿插渲染与无原文残留**：若正文中按需穿插了 `【对比表/表格/树/流程/速记】`，须按正文自然顺序原位渲染为 Soft UI 组件且不残留原始标记文本 | `test-boot.js` + 抽查详情页 |
| **AC10** | **必背覆盖与答案双源审计**：`xxx/<学科名>/answer-audit.md` 覆盖全部题目且有证据来源 | 题数对账 |
| **AC11** | **扩展组件 CSS 挂载校验（如有组件）**：成品 `<style>` 必含 `RV-KIT-STYLES` 统一样式块、自定义滑块样式、`.sidebar-creative-section` 左对齐留白及 `.rv-table` 样式 | `check-quiz-logic.js` 自动检 |
| **AC12** | **扩展组件视觉统一与交互可用（如有组件）**：组件 HTML/CSS 走 `:root` 变量、无违和硬编码色值、无浏览器原生粗黑滑块、表格首列与按钮不挤压折行、全部按钮与状态联动可点 | `check-quiz-logic.js` + `test-boot.js` + 抽查 |
| **AC13** | **响应式可用**：桌面端与移动端（<768px）无横向溢出裁切，移动端按钮触控区 ≥ 40px | 视口核验 |

---

## 阶段自检与协作

- 阶段①输出 `check-report.md`、阶段②输出 `verify-report.md`，逐项列出命令结果与 PASS/FAIL；
- 任一项 FAIL 明确指出定位与根因，退回对应工位（数据 → `rv-data-builder`/`rv-content-refiner`/`rv-quiz-designer`；页面/主题/组件 CSS → `rv-builder`/`rv-polisher`）修复并重跑全量脚本直到全 PASS。
