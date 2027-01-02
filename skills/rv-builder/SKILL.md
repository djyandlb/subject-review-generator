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

1. 按 `config.theme` 风格偏好设计学科配色，写入 `xxx/<学科名>/theme.css`。优先选用克制低饱和 Soft UI 学科色板（正文/背景对比度 ≥ 4.5:1），常见参考：
   | 学科域 | `--color-header` | `--color-primary` | `--color-accent` | 视觉气质 |
   | --- | --- | --- | --- | --- |
   | 临床医学 / 药理学 | `#0F2744` | `#1D4E89` | `#2E7D9E` | 冷静严谨 · 医疗藏青 |
   | 药学 / 中药 / 药物化学 | `#12372A` | `#1F6F54` | `#2F8F6B` | 草本松绿 · 清爽克制 |
   | 生命科学 / 基因工程 | `#0F353A` | `#146C78` | `#238F9B` | 分子青碧 · 现代科研 |
   | 化学 / 材料科学 | `#1E2A4A` | `#3B5284` | `#5571A8` | 钴蓝灰调 · 清晰理性 |
   | 工学 / 模电数电 / 物理 | `#1E293B` | `#334155` | `#0F766E` | 精密石板 · 仪表蓝绿 |
   | 计算机 / 人工智能 | `#182235` | `#2B4C7E` | `#3D70B2` | 深海科技 · 简洁无霓虹 |
   | 人文 / 历史 / 法学 | `#3B2322` | `#7A3B36` | `#A2574F` | 典籍绛褐 · 温润沉稳 |
   | 经管 / 社科 / 综合 | `#1F2D3D` | `#2F5D8A` | `#C07A28` | 商务蓝金 · 层级分明 |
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

### 第 3 步 · 编写学科专属扩展组件（仅当第 3 步头脑风暴由用户明确确认了 `config.creativeComponents` 时执行；若未启用则直接跳过）

1. **先读组件样式手册**：读取 `<同级skill:subject-review-generator>/template-kit/KIT-README.md` 与 `styles/06-creative-slots.css`（`RV-KIT-STYLES: v3`）。
2. **在 `xxx/data/temporary/creative/` 下编写插件文件**（按序命名如 `01-xxx.js`）：
   - 新增互动 Tab（唯一页面入口）：调用 `window.RV_KIT.registerTab({ id, icon, label, badge?, title, subtitle?, render(container, kit), onMount?(container, kit) })`，**所有实验室/互动台统一从左侧栏进入**；
   - 在知识卡详情下挂载联动微交互：调用 `window.RV_KIT.registerDetailWidget({ id, match(concept), render(concept, kit), onMount?(el, concept, kit) })`；
   - **顶栏禁令**：右上角 `.header-actions` 固定只保留「收藏」与「刷题」两个按钮，**严禁向顶栏新增任何按钮或调用 `registerHeaderAction`**。
3. **学科原生创意与反拉胯硬红线（违反 = 验收 FAIL）**：
   - **形态完全按学科自主设计，拒绝套固定模板**：根据本学科核心机理设计真正能帮助理解或自测的原生交互，严禁敷衍做成「点按钮切几行静态文字或高亮静态数字表」的伪互动；
   - **视觉化优先，告别纯文本算式墙**：涉及结构、拓扑、树分裂、网络传递、波形曲线或数值比例对比的实验室，**必须配备对应的动态 SVG 图形或直观横向对比条（`.rv-bar-list`）**，严禁把密密麻麻的纯文本算式（如 `α1=0.2×1+...; α2=...`）整段塞进表格单元格；
   - **布局紧凑零大白洞**：优先使用顶部紧凑控制条（`.rv-toolbar` + `.rv-stepper` / `.rv-chip-group`）+ 中央宽阔主舞台（`.rv-svg-stage`）+ 底部单条聚焦结论（`.rv-insight`），或使用 `align-items: start` 的主从双栏 `.rv-lab-split`；**严禁出现左短右长、短卡下方空出半页大白洞的失衡布局**；
   - **100% 复用 `06-creative-slots.css`（`v3`）通用积木与 `:root` 主题变量**：
     - 布局：`.rv-toolbar`、`.rv-lab-split`、`.rv-lab-grid`、`.rv-lab-card`、`.rv-lab-card-title`、`.rv-lab-desc`
     - 控件：`.rv-chip-group`（独立圆角药丸流，支持优雅换行）、`.rv-chip-btn`、`.rv-stepper` / `.rv-step-btn`、`.rv-control-group` / `.rv-slider-row` / `.rv-slider-val`
     - 展示：`.rv-svg-stage`、`.rv-bar-list` / `.rv-bar-row` / `.rv-bar-track` / `.rv-bar-fill`、`.rv-kpi-row` / `.rv-kpi-box`、`.rv-insight`、`.rv-table-wrap` / `.rv-table`（高亮行用 `.is-active`，自动跟随主题色）、`.rv-link-btn`、`.rv-detail-widget`
   - **禁止**在组件 HTML `style="..."` 或附加 `.css` 里硬编码脱离主题的 `#hex` 颜色（SVG 多系列区分色亦优先使用 `var(--color-accent)` / `var(--color-primary)` / `var(--color-correct)` / `var(--color-familiar)` / `var(--color-master)`）；
   - **禁止**破坏 `.sidebar-creative-section`、`.sidebar-creative-tab` 的侧栏缩进，**禁止**让表格首列或按钮文字被挤压折行。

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
