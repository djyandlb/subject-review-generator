---
name: rv-builder
description: 网页构建。支持双轨模式：路线 A 稳健兜底（v3 模板 + 主题覆盖 + patch-enhance），路线 B 创意构建（魔改模板或消费 data.json 按学科气质从零自由定制单文件网页）。
---
> **护栏必读**：执行前先读 `<review-page-skill>/docs/GUARDRAILS.md`（第一部分通用核心护栏所有路线必守；第二部分仅复用 v3 模板时按需查阅）。

# 网页构建（rv-builder）

> **定位**：把经过严密校验的 `data.json` 转化为美观、流畅、贴合学科气质的**单文件离线复习网页**。
> 现有的 v3 模板与 `patch-enhance.js` 是**高下限兜底安全网**，而不是限制架构与审美的天花板。

## 触发条件

- 主编排阶段 4（数据校验通过后）
- 独立调用：`/rv-builder` + 学科名 + 风格/路线偏好 + `data.json`

## 输入与输出

- **输入**：`xxx/data/processed/data.json`、学科名、路线与风格构想（来自阶段 2 或用户指令）
- **输出**：
  - 路线 A：`xxx/<学科名>/theme.css` + 增强后的模板副本（供 `fill-template.js` 填充）
  - 路线 B：魔改后的模板副本，或直接编译打包好的单文件 `xxx/<学科名>/index.html`（含内联 MathML 与化学 SVG）

---

## 路线 A · 稳健兜底（Fallback Template）

适合厚教材求稳、赶时间、用户指定经典三栏 Soft UI，或作为创意方案的随时回退基线。

### ① 主题设计
1. 结合学科气质与风格偏好（可调 `ui-ux-pro-max`）设计配色（主/辅/文字/背景/强调色）与系统字体栈。
2. 写入 `xxx/<学科名>/theme.css`：保留模板全部 `:root` 变量（含 `--elev-*`、`--space-*`、`--transition-*` 及 13 个 `--cmp-*` 速览 token，用 `color-mix` 派生带色底），确保正文/背景对比度 ≥ 4.5:1。
3. 若做**暗色主题**，按 `GUARDRAILS.md` 第二部分第 35 条逐选择器覆盖 v3 的六类浅色/冷色硬编码（白描边、白玻璃底、白内高光、白文字投影、冷色焦点、白色渐隐遮罩）与浅色渐变徽章，跑 `check-theme.js` 确认 0 处未覆盖。

### ② 模板增强与数据注入
1. 确认 `xxx/data/sample/基础模板-复习页-v3.html` 副本就位（**源 `samples/` 永不改动**）。
2. 运行增强脚本：
   ```bash
   node <同级skill:rv-builder>/scripts/patch-enhance.js <副本路径> --theme <theme.css> [--modules <config.modules>]
   ```
   - `patch-enhance.js` 幂等注入掌握度徽章修复、动态题型入口、对比表/树/流程/速记解析器、`stripEnhanceMarkers` 去重、速览入口与移动端触控优化。
   - 若 `--modules` 提示某模块「模板模式不支持」，按需补写局部 patch 或改用路线 B / 模块化装配（`assemble.js`）。
3. 交付 `fill-template.js` 注入 `data.json` 并统一展开 MathML/SVG 生成最终 `index.html`。

> **模块化兜底（可选）**：若无 v3 模板或偏好模块拼装，可使用 `<同级skill:subject-review-generator>/templates/frame.html` + `theme.css` + `scripts/assemble.js` 装配选中的 `modules/*.js`。

---

## 路线 B · 创意构建（Creative — 魔改模板 / 自由定制合一）

**鼓励优先采用**。根据学科特点在以下两种实现方式中自由选型或混合使用，不再受“禁止改动三栏 Grid / 禁止手搓 / 必须保留 v3 样式”的限制：

### 方式 B1 · 模板魔改（Hybrid）
- 以 `xxx/data/sample/基础模板-复习页-v3.html` 副本为工程起点，复用其成熟的 `localStorage` 进度、刷题弹窗与错题本逻辑；
- 大胆重构视觉风格（例如学术手稿风、实验室终端风、极简杂志风、暖纸古籍风）、调整页面布局（如顶栏切换多视图、宽屏沉浸对比台、可折叠知识图谱侧栏），或直接注入学科专属交互组件（如机制分步动画、可调参公式演练、病例/法条对照器、时间轴视图）。

### 方式 B2 · 从零自由定制（Bespoke）
- 直接消费经 `rv-verifier` 阶段①校验通过的 `xxx/data/processed/data.json`（含 `categories`、`questions`、`formulas` 及可选学科扩展字段）；
- 结合学科特质从零设计最契合学习直觉的整站架构、视觉系统与交互体验（可参考 `ui-ux-pro-max`、`emil-design-eng`、`web-animations`、`de-slop`）；
- **构建期单文件打包要求**：
  1. 编写构建脚本（放于 `xxx/data/temporary/build-page.mjs`）读取 `data.json`，调用 `<同级skill:subject-review-generator>/vendor/katex/katex.min.js` 的 `katex.renderToString(latex, { output: 'mathml' })` 深度展开正文、选项、答案（行内模式）与解析中的全部 `[[math:id]]`，并内联已校验的 `[[chem:id]]` 矢量 SVG；
  2. 所有 CSS、JS、展开后的数据打包进单一 `xxx/<学科名>/index.html`，零外部 CDN/字体请求，双击即开；
  3. 保证完整的核心复习体验：清晰的章节与知识点浏览/搜索、掌握度标记与进度持久化（`localStorage` 键带学科标识防串）、全部已启用题型的作答/判分/解析查看、以及全题型错题本收录与移除；
  4. 遵循 `GUARDRAILS.md` 第一部分（判分同类型归一化、无障碍对比度 ≥ 4.5:1、MathML `annotation` 隐藏与 `nowrap`、移动端响应式可用）。

---

## 质量自检（构建结束前）

- **单文件与零残留**：`index.html` 可离线独立打开；源码中无 `{{`、`[[math:`、`[[chem:` 占位符残留；无外部 `<script src="http...">` / `<link href="http...">`。
- **语法与启动**：JS 语法检查通过，打开无控制台报错。
- **视觉与可读**：配色层次清晰、无 AI 味廉价堆砌（避免无意义紫蓝霓虹渐变与 Emoji 泛滥）、正反对比度 ≥ 4.5:1。
- **源模板洁净**：`samples/` 源目录未被修改。

## 协作

- 视觉与交互打磨：按需联动 `ui-ux-pro-max`、`emil-design-eng`、`web-animations`、`de-slop`
- 路线 A 注入脚本：`<同级skill:subject-review-generator>/scripts/fill-template.js` / `assemble.js`
- 下游验收：交付 `rv-verifier` 阶段②（按所选路线 A/B 对应验收）
