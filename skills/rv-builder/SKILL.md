---
name: rv-builder
description: 网页构建工位（主编排第 8–9 步）。基于统一 v3 Soft UI 模板副本生成学科主题 theme.css、执行 patch-enhance.js 增强、按第 3 步头脑风暴结果编写可选的 RV_KIT 学科扩展组件（100% 复用统一样式基类与主题变量），并经 fill-template.js 产出离线单文件复习网页。
---
> **护栏必读**：执行前必须先读 `<review-page-skill>/docs/GUARDRAILS.md` 全文。

# 网页构建（rv-builder）

> **定位**：唯一标准构建工位。**严禁从零手搓 HTML、严禁破坏 v3 Soft UI 三栏骨架与卡片语言**——所有学科共享同一套精致、统一的 Soft UI 视觉系统；创意只体现在按第 3 步头脑风暴结论，通过 `window.RV_KIT` 插槽挂载风格 100% 统一的学科扩展组件。

## 触发条件

- 主编排第 8–9 步（阶段①数据校验全 PASS 后）
- 独立调用：`/rv-builder` + 学科名 + `data.json`

## 输入与输出

- **输入**：`xxx/data/processed/data.json`（含第 3 步确认的 `config.theme`、`config.modules`、`config.creativeComponents`）+ `xxx/data/sample/基础模板-复习页-v3.html` 副本
- **输出**：
  - `xxx/<学科名>/theme.css`
  - 增强后的模板副本 `xxx/data/sample/基础模板-复习页-v3.html`
  - （若第 3 步确认增加扩展组件）`xxx/data/temporary/creative/*.js`（及可选局部 `.css`）
  - 最终单文件网页 `xxx/<学科名>/index.html`

---

## 严格按序执行（四步不可跳过）

### 第 1 步 · 生成主题 `theme.css`（直接采用第 3 步 `config.theme`，不重复问用户）

1. 按 `config.theme` 风格偏好（可调 `ui-ux-pro-max`）设计学科配色，写入 `xxx/<学科名>/theme.css`。
2. **变量约束**：
   - 只覆盖需要变更的 `:root` 颜色与字体变量（如 `--color-primary`、`--color-accent`、`--color-header`、`--bg-page`、`--bg-sidebar`、`--bg-soft`、`--bg-card`、`--text-main`、`--text-light`、`--text-muted`、`--color-border`、`--color-border-soft`），**严禁删除 `--elev-*`、`--space-*`、`--transition-*` 与 13 个 `--cmp-*` 速览 token**。
   - 若修改了 `--color-accent` / `--color-header`，建议同步给出 `--accent-rgb` / `--header-rgb`（`patch-enhance.js` 亦会自动从 hex 派生兜底）。
   - 若做**暗色主题**，必须按 `GUARDRAILS.md` 逐选择器覆写六类浅色/冷色硬编码（白描边、白玻璃底、白内高光、白文字投影、冷色焦点、白色渐隐遮罩）与浅色渐变徽章，确保正文/背景对比度 ≥ 4.5:1。

### 第 2 步 · 应用模板增强补丁 `patch-enhance.js`（🔴必做）

确认模板副本位于 `xxx/data/sample/基础模板-复习页-v3.html`（**绝不修改源 `samples/`**），执行：

```bash
node <同级skill:rv-builder>/scripts/patch-enhance.js \
  xxx/data/sample/基础模板-复习页-v3.html \
  --theme xxx/<学科名>/theme.css \
  [--modules "<config.modules>"]
```

- 核对输出：正文原位穿插增强解析（对比表/表格/树/流程/速记）、触控优化、可访问性补齐、主题覆盖均显示 ✅（顶栏默认不再注入多余的「速览」按钮）。
- 若 `--modules` 提示某已有模块在模板模式下未内置，按第 3 步以 `RV_KIT` 组件形式实现。

### 第 3 步 · 编写学科扩展组件（仅当第 3 步头脑风暴确认了 `config.creativeComponents` 时执行）

1. **先读组件样式手册**：读取 `<同级skill:subject-review-generator>/template-kit/KIT-README.md` 与 `styles/06-creative-slots.css`。
2. **在 `xxx/data/temporary/creative/` 下编写插件文件**（按序命名如 `01-kinetics-lab.js`）：
   - 新增互动 Tab：调用 `window.RV_KIT.registerTab({ id, icon, label, badge?, title, subtitle?, render(container, kit), onMount?(container, kit) })`；
   - 在知识卡详情下挂载联动微交互：调用 `window.RV_KIT.registerDetailWidget({ id, match(concept), render(concept, kit), onMount?(el, concept, kit) })`。
3. **CSS 挂载与视觉统一铁律（违反 = 验收 FAIL）**：
   - **优先直接使用 `06-creative-slots.css` 已预置的 Soft UI 统一样式类**：
     - 布局与卡片：`.rv-lab-grid`、`.rv-lab-card`、`.rv-lab-card-title`、`.rv-lab-desc`
     - 滑块与分段选项：`.rv-control-group`、`.rv-slider-row`、`.rv-slider-val`、`.rv-chip-group`、`.rv-chip-btn`
     - 数值与图形舞台：`.rv-kpi-row`、`.rv-kpi-box`、`.rv-kpi-label`、`.rv-kpi-value`、`.rv-svg-stage`
     - 表格与联动按钮：`.rv-table-wrap`、`.rv-table`、`.rv-table-mask`、`.rv-link-btn`、`.rv-detail-widget`
   - **禁止**在组件 HTML `style="..."` 或附加 `.css` 里硬编码脱离主题的 `#hex` 颜色（SVG 数据折线区分色除外，且也应优先使用 `var(--color-accent)` / `var(--color-master)` / `var(--color-correct)`）；
   - **禁止**破坏 `.sidebar-creative-section`、`.sidebar-creative-tab` 的侧栏缩进与卡片外观；
   - **禁止**让表格首列或 `.rv-link-btn` 文字被挤压折行成竖条（务必包裹在 `.rv-table-wrap` + `.rv-table` 中）。

### 第 4 步 · 统一注入数据与组件生成 `index.html`（🔴必做）

```bash
node <同级skill:subject-review-generator>/scripts/fill-template.js \
  xxx/data/sample/基础模板-复习页-v3.html \
  xxx/data/processed/data.json \
  xxx/<学科名>/index.html \
  [--creative xxx/data/temporary/creative]
```

- `fill-template.js` 会一次性完成：展开全部 `[[math:id]]`（KaTeX MathML）与 `[[chem:id]]`（矢量 SVG）、注入六类题库与知识点、隔离 `localStorage` 键名、挂载 `--creative` 目录内的扩展组件（并自动校验/兜底补挂 `06-creative-slots.css` 统一样式）。

---

## 阶段自检（交付 `rv-verifier` 阶段② 前必查）

- [ ] `patch-enhance.js` 全部关键项 ✅，`samples/` 源文件未被修改
- [ ] `fill-template.js` 退出码 0，报告显示 `[v3 Soft UI]` 且「未解析占位符: 无」
- [ ] 若包含扩展组件：报告确认「统一样式已挂载」，成品源码中含 `RV-KIT-STYLES` 且无硬编码违和内联样式
- [ ] 单文件完全离线，无 `<script src="http">` / `<link href="http">` 外链

## 协作

- 上游：`rv-verifier` 阶段① PASS
- 下游：`rv-verifier` 阶段②（全量验收）→ `rv-polisher`
- 模板源码维护（非日常出页）：修改 `template-kit/` 后用 `node <同级skill:subject-review-generator>/scripts/build-from-kit.js --out-template` 重建 `samples/基础模板-复习页-v3.html`
