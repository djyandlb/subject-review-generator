---
name: subject-review-generator
description: 学科复习网页生成器（主编排）。输入 /生成复习页 + 资料文件夹 + 学科名，按严格 14 步流水线编排子 skill 产出统一 v3 Soft UI 单文件复习网页（含章节手风琴习题、新版 Soft UI 刷题模式与静默云同步钩子）；Agent 通读资料后在第 3 步头脑风暴自主评估学科互动组件、配色风格、是否需要创建跨设备云同步后端及 /admin 管理台、以及是否需要同步封装 Android APK（纯离线内置网页或在线链接壳），第 12 步按需衔接多学科总集（rv-bundle-export）与 APK 打包（rv-apk-packager）。
---

# 学科复习网页生成器（主编排）

> **核心原则：流程写死严格按序，视觉模板高度统一，创意只体现在「是否多加学科互动组件」。**
>
> - **不分模式、不让用户选技术路线**：全程只有**唯一一条标准流水线**（第 0 步 → 第 13 步），所有网页一律基于 `基础模板-复习页-v3.html`（由 `./template-kit/` 组装，内置 Soft UI 三栏骨架、掌握度三档竖线、筛选轨滑块、六类题型、错题本、速览增强与 `window.RV_KIT` 组件插槽）。
> - **用户极简体验**：用户只需要做三件事——① 拖放资料文件夹 → ② 在第 3 步参与一次头脑风暴（聊想要的学科组件和风格偏好） → ③ 等待成品交付。**严禁**让用户操心路线、脚本、模板技术选型。
> - **创意的严格边界**：创意不是自由跳流程、不是另起炉灶重造页面，而是 **Agent 通读完真实资料后，自主判断是否需要通过 `window.RV_KIT` 多加 1～3 个学科专属互动组件**（如曲线实验台、对比矩阵、流程推演、时间轴、病例鉴别台）；且新增组件**必须 100% 挂载并复用 `./template-kit/styles/06-creative-slots.css` 与 `:root` 主题变量**，确保与原页面观感完全统一。

## 触发条件

用户说「生成复习页」「/subject-review-generator」「把资料做成复习网页」或**提供了资料文件夹路径/学科名**时启动本编排流程。**优先从用户消息提取已提供的参数**——资料路径（`C:\...`/`D:\...` 盘符路径或文件夹路径）、学科名；**用户已给的直接采用，只缺什么补问什么**。

## 输入

- 资料文件夹路径（必填）：含 PDF / Word / PPT / Markdown / 纯文本 任一或混合
- 学科名（必填，优先从用户消息或文件夹/文档名推断）

## 输出

- 最终文件生成在**资料文件夹的 `<学科名>/` 子目录**：
  - `index.html`（单文件复习网页，双击即开，零外部 CDN/字体）
  - `answer-audit.md`（答案双源审查报告）
  - `polish-report.md`（`rv-polisher` 优化报告，必做步骤产出）
  - `theme.css`（`rv-builder` 产出的主题变量覆盖文件）
- 页面内公式、化学结构式与电路图均为**构建期内联**（KaTeX MathML + 矢量 SVG），无外部资源请求

## 工作目录契约（资料文件夹 `xxx/` 内部结构）

用户拖入的资料文件夹 `xxx/` 即工作根目录，skill 自动在其中创建目录，**所有 skill 严格遵循**：

```text
xxx/
├── data/
│   ├── raw/                # 原始数据：清洗后的资料文本 (*_clean.txt)
│   ├── processed/          # 处理后数据：data.json（categories + questions + formulas + config）
│   ├── sample/             # 模板副本：第 1 步从 ./samples/ 预置的 v3 模板副本，patch/填充都在副本上做
│   └── temporary/          # 临时文件：解析报告、分批 JSON、校验报告、扩展组件 creative/*.js|*.css
├── script/                 # 预留，勿写入：本家族脚本一律留在各 skill 自带 scripts/ 目录靠 __dirname 定位
└── <学科名>/               # 最终输出目录
    ├── index.html          # 最终单文件复习网页
    ├── theme.css           # 主题覆盖 CSS
    ├── answer-audit.md     # 答案双源审查报告
    └── polish-report.md    # 最终优化报告
```

> **产物兜底铁律（运行全程）**：本 skill 家族产生的任何中间文件、报告、扩展组件脚本、最终网页都必须落在 `xxx/` 对应子目录内，禁止散落到 `xxx/` 根目录或工作目录外；源 `./samples/` 永不修改。

## 路径解析约定

| 写法 | 含义 | 示例 |
|------|------|------|
| `./xxx` | 当前 skill 目录自带资源 | `./scripts/fill-template.js`、`./docs/GUARDRAILS.md`、`./template-kit/` |
| `<同级skill:名称>/xxx` | 与当前 skill 同目录的兄弟 skill | `<同级skill:rv-data-builder>/scripts/renumber-chapters.js` |
| `<review-page-skill>/xxx` | 家族根（向上逐级查找 `review-page-skill`） | `docs/GUARDRAILS.md`、`samples/` |
| `xxx/data/sample/` | 当前学科工作目录内的模板副本 | `xxx/data/sample/基础模板-复习页-v3.html` |

---

## 工作流程（唯一单线，严格按序，每步必做 + 验收）

> **铁律 1 · 触发即执行（防「贴说明不干活」）**：收到触发指令后**直接进入第 0 步**——**禁止向用户复述/展示本 skill 手册**；从用户消息提取资料路径与学科名，能提取到就直接开工建目录、预置模板、启动提取。
>
> **铁律 2 · 开场零提问 + 第 3 步强制停下头脑风暴（唯一打扰节点）**：
> - 从触发到 **第 3 步之前**，禁止向用户提任何风格/配色/组件/路线问题（唯一例外：学科名无法从文件夹/资料推断时补问一句）；
> - **到达第 3 步（`data.json` 产出并通读后）必须停下来向用户发起头脑风暴并等待回复**——严禁把「开场零提问」曲解为「全程不问用户」，严禁自己替用户默认确认直接冲进第 4 步；
> - 用户在第 3 步确认后，第 4～13 步全程零打扰直通交付。
>
> **铁律 3 · 死流程防跳过**：上一步产物 = 下一步输入；**严禁以「资料薄」「创意发挥」为由跳过或合并必做步骤**；每步验收不过必须返工。
>
> **铁律 4 · 阶段自检（防带错交付）**：每个子 skill 流程末尾按其文末「阶段自检」逐项核验（脚本看退出码），**全 PASS 才进入下一步**；任一项 FAIL 立即返工。

### 第 0 步 · 读护栏（🔴必做）
**命令**：完整读取 `./docs/GUARDRAILS.md`（全部护栏，无例外跳过）｜**依赖**：—
**验收**：明确核心红线（三档分级 / 跨学科正文微结构化与精炼概述 / 按需原位穿插增强块 / 模板统一骨架 / 扩展组件 CSS 统一与挂载 / 化学式双源权威校验 / 卡片密度）｜**铁律**：不读护栏 = 重蹈历史错误。

### 第 1 步 · 确定路径与学科名 + 初始化 + 预置 v3 模板副本（🔴必做）
**命令**：提取资料路径与学科名（能推断就直接用，不问风格/组件）→ 创建 `xxx/data/{raw,processed,sample,temporary}` 与 `xxx/<学科名>/` → 复制 `cp ./samples/基础模板-复习页-v3.html xxx/data/sample/`｜**产物**：`xxx/data/sample/基础模板-复习页-v3.html`｜**依赖**：第 0 步
**验收**：`xxx/data/sample/基础模板-复习页-v3.html` 存在且含 `RV-TEMPLATE`、`--elev-card`、`RV-KIT-STYLES` 与六键 `QUESTION_BANK`｜**铁律**：开场不打断；所有项目必须预置 v3 模板副本，禁止从零手搓 HTML。

### 第 2 步 · rv-doc-extractor + rv-data-builder（提取清洗 → 建模，🔴必做）
**命令**：
1. **`rv-doc-extractor`**：`extract-any.py` 逐份提取（字符量低/异常补跑备选）→ `clean-text.js` 清洗为 `*_clean.txt`（成功后删未清洗原提取文件）→ 检残留页码/水印 = 0 → **`check-extraction.js` 退出码 0**。
2. **`rv-data-builder`**：核对 `parse-report.md` 完整 → 通读全部 `*_clean.txt` 归类 → 概念卡提取（三档掌握度 + `formulas` 标记，chem 的 `smiles` 留空）→ 去重 → `renumber-chapters.js` → `check-categories.js` → `check-formulas.js` → 卡数对照文本量自查。
**产物**：`data/raw/*_clean.txt` + `data/temporary/parse-report.md` + `data/processed/data.json`｜**依赖**：第 1 步
**验收**：`check-extraction.js` 与 `check-categories.js` 均退出码 0；卡数与文本量匹配，无静默漏提｜**铁律**：第 2 步完成 `data.json` 后**严禁直接进入第 4 步 `rv-content-refiner`**，必须立刻进入第 3 步头脑风暴并停下来等待用户回复！

### 第 3 步 · 🛑 头脑风暴：组件评估 + 风格偏好（🔴必做，强制暂停等用户回复）
**命令**：
1. **先通读第 2 步产出的 `data.json` 与 `*_clean.txt`**（禁止未读资料凭空提议）；
2. 运行 `node ./scripts/list-modules.js` 查看已有模块库；
3. **Agent 自主审视学科内容并决定是否建议扩展组件（非必选，绝不套固定模板）**：
   - **先做「必要性一票否决」**：判断本学科是否存在「静态文字与静态图表确实讲不清、必须通过动手操作/动态模拟/因果试错才能顿悟」的真实核心痛点；
   - **宁缺毋滥（默认 0 个完全正常）**：若微结构化正文、原位表格与六类题库已经足以覆盖全部学习需求，**必须明确建议「本学科保持简洁，不额外加互动实验室」**，严禁为了显得有创意而硬凑可有可无的玩具；
   - **学科原生自主设计（严禁千篇一律套固定三件套）**：若确有高价值教学增益，完全顺着**本学科自身的思维方式**自由构思 **1～2 个专属互动组件**（经 `window.RV_KIT` 挂载）——不限形态（如交互式结构/树/网络动态图、参数波形/曲线可视化、症状/案情要件勾选推演、分子基团/反应路径模拟等），但**严禁做成「点按钮切换静态文字/塞满纯文本算式的死表格」这类伪互动**；每项提案必须写清「对应哪一章/哪个难点 + 静态正文为何替代不了 + 具体的可视化/动手交互形态」；
   - **同时提出贴合学科气质的配色/风格建议**（浅色或暗色、主色调方向）；
   - **同时必须询问是否需要创建跨设备云同步后端（默认不需要，纯本地 `localStorage` 运行）**：
     - 严禁未经询问私自创建或部署同步后端；
     - 若用户需要跨设备同步，当场顺带确认部署域名/主机（如 `https://review.example.com/`）：后端采用 `rv-bundle-export/sync-server/` 轻量零依赖 Go 服务（Gzip 压缩存储 + ETag `If-None-Match` 304 零流量比对），总集右上角提供「设置 → 跨设备同步码」弹窗，并提供 `/admin` 管理台（首次访问弹窗自设密码，严禁明文落盘）；
   - **同时询问是否需要打包 Android APK 客户端（默认不需要，仅网页）**：
     - 若用户需要 APK，当场顺带确认：① **封装形态**——「纯离线内置网页（零服务器，安装即用）」或「在线链接壳（托管到服务器/云端，支持离线同步缓存与后续强制/可选更新）」；② 若选在线链接壳，确认**线上访问链接**（如 `https://review.example.com/`）、应用名称与是否启用更新检测（不追问包名/签名等底层参数，给合理默认值即可）。
4. **🛑 强制暂停交权（Hard Stop）**：一次性向用户清晰输出头脑风暴菜单（① 已提取的章节/概念概览 ② 建议增加的互动组件清单或「保持简洁不加」③ 推荐配色风格 ④ 是否需要跨设备云同步后端（含 `/admin` 管理台） ⑤ 是否需要 Android APK 端及形态/链接；**严禁出现路线 A/B、脚本名、技术名词**），**然后立即停止本轮全部工具调用，把对话交还给用户等待回复！**
5. **收到用户回复确认后**：将结果写入 `data.json` 的 `config`：
   ```json
   "config": {
     "brainstormConfirmed": true,
     "modules": ["rv-core", "favorites", "comparison"],
     "creativeComponents": ["..."],
     "theme": "用户确认的配色与风格描述",
     "syncBackend": {
       "enabled": false,
       "domain": "",
       "adminPath": "/admin"
     },
     "apk": {
       "enabled": false,
       "mode": "embedded",
       "homeUrl": "",
       "appName": "",
       "forceUpdate": true
     }
   }
   ```
   随后才允许进入第 4 步（`export-content.js` 会机器校验 `config.brainstormConfirmed === true` 与 `config.theme`，未确认直接拦截退出码 2）。
**产物**：`data.json` 中写入用户已确认的 `config.brainstormConfirmed: true` + `config.modules` + `config.creativeComponents` + `config.theme`｜**依赖**：第 2 步 `data.json`
**验收**：确实向用户发起了头脑风暴并收到回复（除非用户首条消息白纸黑字写明「跳过头脑风暴/你全权决定」）；`config.brainstormConfirmed === true` 且 `config.theme` 非空｜**铁律**：**第 3 步是全流程唯一且必须停下来等用户的节点，绝对不可跳过、绝对不可自顾自默认确认、绝对不可提前到 `data.json` 之前！**

### 第 4 步 · rv-content-refiner（跨学科正文微结构化 + 按需原位穿插增强块 + 公式/结构式/电路图出图，🔴必做）
**命令**：`export-content.js` 导出全部卡片 → 按章分批重构为**跨学科正文微结构**（「必有精炼 `<p class="detail-lead"><strong>概述：</strong>...</p>`（≤2 句，作为简洁准确的记忆点）+ 模块化 `<h4>` 小节 + `<ul><li><strong>领起词</strong>：1～2 行严谨短句</li></ul>`（支持二级嵌套）+ 可选 `.detail-warn` 易错警示」，禁止重复概念名大标题与 `<p>（空行）</p>`、禁止 5 行以上实心文字墙、禁止口语化，考点 100% 保真）→ 讲究顺序性与恰当性，仅在能显著提升清晰度时**按自然阅读顺序在正文对应位置原位穿插** `【对比表】/【表格】/【树】/【流程】/【速记】`（需要就加、绝不强制硬凑，0 块亦正常）→ `check-enhance.js` 语法校验 → `--import` 写回 → `check-prose-structure.js`（防文字墙、检精炼概述与裸变量）+ `check-enhance-coverage.js`（分布统计与防堆砌审计）→ 含化学式时必跑 `build-formulas.py <data.json> --write`（PubChem 定案 + ChEBI 复核 + RDKit 四级校验出 SVG）→ 含模电/数电电路图时必跑 `render-circuit.py <data.json> --write`（优先无损透明提取原图，重绘必过缺件/重叠/1:1 并排三关）→ `check-formula-coverage.js`｜**产物**：`data.json` 全部 `content` 与 `formulas` 完成微结构化与矢量出图｜**依赖**：第 3 步
**验收**：N 卡 → N 份重构无遗漏；`check-prose-structure.js`、`check-enhance.js`、`check-enhance-coverage.js`、`build-formulas.py`、`check-formula-coverage.js` 均退出码 0｜**铁律**：必须在出题之前完成；每张卡必有精炼 `概述：`；绝不允许大段实心文字墙，绝不允许凭记忆手写 SMILES，绝不允许对裸数学公式漏标。

### 第 5 步 · rv-quiz-designer（出题，🔴必做）
**命令**：AI 按章分批为概念出题（覆盖六类题型 `single/multi/tf/fill/terminology/essay` 按学科合理配比，确保每个 `isKey: true` 概念 ≥1 题；单选题答案主动分散到 A/B/C/D 严禁扎堆 A；全部六类题型按 `rv-quiz-designer` 规范以**准确规范的专业书面语**写出**整体连贯、重点 `**加粗**`**的解析，拒绝格式死板机械拆分与口语化表述）→ 依次跑 `dedup-questions.js` → `balance-options.js` → `check-explanation.js`｜**产物**：`data.json` 完整 `questions[]`｜**依赖**：第 4 步
**验收**：`isKey` 覆盖率 100%，`dedup-questions.js`、`balance-options.js`、`check-explanation.js` 全部退出码 0（单选答案 A/B/C/D 分布均衡、解析严谨清晰无敷衍、无重复题）｜**铁律**：解析须严谨书面表达，禁止口语化、「答案：X」空转、「其余选项均错」敷衍或机械逐项罗列；禁止单选答案扎堆 A。

### 第 6 步 · rv-answer-verifier（答案双源审查，🔴必做）
**命令**：逐题对照资料原文（联网可用时追加检索）做双源核验 + 题干-答案匹配校验，错误当场修正 `data.json`｜**产物**：修正后的 `data.json` + `<学科名>/answer-audit.md`｜**依赖**：第 5 步
**验收**：N 题 → N 条审查记录，每题标注证据来源，零错位｜**铁律**：全部题目零漏网。

### 第 7 步 · rv-verifier 阶段①（数据校验，🔴必做）
**命令**：运行全部数据校验脚本（`check-categories.js` / `check-explanation.js` / `check-enhance.js` / `check-formulas.js` / `check-formula-coverage.js`）并核查 `isKey` 覆盖率与章节引用｜**产物**：`data/temporary/check-report.md`｜**依赖**：第 6 步
**验收**：全部检查项 PASS 才进入构建；任一项 FAIL 退回第 2/4/5 步返工｜**铁律**：FAIL 禁止放行。

### 第 8 步 · rv-builder（主题定制 + 模板增强 + 可选扩展组件编写，🔴必做）
**命令**：
1. 直接采用第 3 步确认的 `config.theme`（不再重复问用户），编写 `xxx/<学科名>/theme.css`（保留 `--elev-*` / `--space-*` / `--cmp-*`，暗色主题按护栏逐选择器覆写浅色硬编码）。
2. 运行增强补丁：
   ```bash
   node <同级skill:rv-builder>/scripts/patch-enhance.js xxx/data/sample/基础模板-复习页-v3.html --theme xxx/<学科名>/theme.css --modules "<config.modules>"
   ```
   确认全部补丁项 ✅（含自动同步 `--accent-rgb` / `--header-rgb`、对比表/表格/树/流程/速记正文原位穿插解析、触控与无障碍补齐；顶栏默认不注入「速览」按钮）。
3. **如第 3 步确认了学科扩展组件**（`config.creativeComponents` 非空）：
   - 先读 `./template-kit/KIT-README.md` 与 `./template-kit/styles/06-creative-slots.css`；
   - 在 `xxx/data/temporary/creative/` 下编写 `.js` 插件（调用 `window.RV_KIT.registerTab()` / `window.RV_KIT.registerDetailWidget()`）；
   - **样式统一硬约束**：DOM 结构直接复用 `06-creative-slots.css` 预置类（`.rv-lab-grid` / `.rv-lab-card` / `.rv-slider-row` / `.rv-chip-group` / `.rv-kpi-row` / `.rv-svg-stage` / `.rv-table-wrap` / `.rv-table` / `.rv-link-btn` / `.rv-detail-widget`）；若确需额外 `.css`，100% 使用 `01-tokens.css` 的 CSS 变量，**禁止硬编码脱离主题的色值、禁止手写丑陋原生控件或破坏侧栏/卡片对齐**。
**产物**：`<学科名>/theme.css` + 增强后的 `xxx/data/sample/基础模板-复习页-v3.html` + （如有）`xxx/data/temporary/creative/*`｜**依赖**：第 1 步副本 + 第 3 步确认 + 第 7 步 PASS
**验收**：`patch-enhance.js` 关键项全 ✅；若写了扩展组件，代码严格走 `RV_KIT` 与统一 CSS 类｜**铁律**：禁止手搓整页 HTML、禁止跳过 `patch-enhance.js`、禁止破坏 v3 骨架与视觉统一。

### 第 9 步 · 生成单文件网页（🔴必做）
**命令**：统一运行 `fill-template.js`（有扩展组件时追加 `--creative xxx/data/temporary/creative`）：
```bash
node ./scripts/fill-template.js \
  xxx/data/sample/基础模板-复习页-v3.html \
  xxx/data/processed/data.json \
  xxx/<学科名>/index.html \
  [--creative xxx/data/temporary/creative]
```
**产物**：`<学科名>/index.html`｜**依赖**：第 7 步 + 第 8 步
**验收**：填充报告显示 `[v3 Soft UI]`、「未解析占位符: 无」；有扩展组件时确认显示「统一样式已挂载」；页面无 `{{`、`[[math:`、`[[chem:` 残留，公式已转 MathML、化学式已内联 SVG｜**铁律**：`fill-template.js` 为唯一标准出页入口（`build-from-kit.js` 仅用于上游维护重建 `samples/基础模板-复习页-v3.html`）。

### 第 10 步 · rv-verifier 阶段②（全量页面与 CSS 统一验收，🔴必做）
**命令**：全部四道脚本**无条件全跑**：
1. `node <同级skill:rv-verifier>/scripts/test-boot.js xxx/<学科名>/index.html`（启动 + DOM 交互 + 全部 `RV_KIT` 扩展 Tab 切换冒烟）
2. `node <同级skill:rv-verifier>/scripts/check-quiz-logic.js xxx/<学科名>/index.html`（六类题型判分 + 错题本 + 占位符 + **扩展组件 CSS 挂载与统一校验**）
3. `node <同级skill:rv-verifier>/scripts/render-compare.js xxx/<学科名>/index.html ./samples/基础模板-复习页-v3.html`（v3 骨架与关键样式完整性对比）
4. `node <同级skill:rv-verifier>/scripts/check-theme.js xxx/<学科名>/index.html`（主题变量覆盖、浅色硬编码与直角光圈审计）
**产物**：`data/temporary/verify-report.md`｜**依赖**：第 9 步
**验收**：上述全部脚本退出码 0、全项 PASS；扩展组件若存在，确认样式已挂载、侧栏/卡片/表格/滑块视觉统一、无对比度缺陷｜**铁律**：**禁止任何跳过或豁免**；FAIL 立即退回第 8 步或交第 11 步修复后复验。

### 第 11 步 · rv-polisher（最终打磨与回归，🔴必做）
**命令**：站在真实学习者视角彻查视觉观感、组件对齐、表格排版、微交互与边界 bug（可调 `recheck` / `de-slop` / `emil-design-eng`）→ 修复（必须走 CSS 变量，不破坏骨架）→ 重跑第 10 步全部验收脚本全 PASS｜**产物**：优化后的 `index.html` + `<学科名>/polish-report.md`｜**依赖**：第 10 步
**验收**：`polish-report.md` 完整且回归全 PASS｜**铁律**：打磨非推倒重来，不改三栏 Soft UI 骨架。

### 第 12 步 · 多学科总集、跨设备同步后端与 Android APK 封装（⚪可选，按第 3 步确认触发）
**命令**：
1. **多学科总集 / 打印导出（`rv-bundle-export`）**：需把多门学科整合为「复习总集」静态站点（`index.html` + `404.html` + `refresh.ps1` + `data/<学科>/`）或导出错题本/知识点打印清单时，调度 `<同级skill:rv-bundle-export>`（未启用同步后端时传 `--no-sync`）。
2. **跨设备云同步后端与 `/admin` 管理台**：仅当第 3 步确认 `config.syncBackend.enabled === true` 时，按 `<同级skill:rv-bundle-export>/sync-server/` 轻量 Go 模板编译部署，并挂载 Nginx `/api/sync/` 与 `/admin/` 反向代理（`/admin` 首次打开弹窗自设密码，严禁预置明文密码）。
3. **Android APK 客户端打包（`rv-apk-packager`）**：若第 3 步确认 `config.apk.enabled === true`，将单科目录（或刚生成的多学科总集目录）及 `config.apk` 直接移交 `<同级skill:rv-apk-packager>`，按已选的 `embedded`（纯离线内置网页）或 `remote`（在线链接壳）模式构建签名 APK（不再重复向用户提问）。
4. 交付末尾提醒后续资料更新可走 `rv-updater`｜**依赖**：第 11 步

### 第 13 步 · 演进记录（🔴必做，成长闭环）
**命令**：回顾本轮踩到的通用问题或新组件范式，分层固化到脚本自检 / `./docs/GUARDRAILS.md`（从现有最大编号顺延，永不改写旧编号） / `./docs/EVOLUTION.md`；如本轮无新增通用问题，诚实记一句无新增，不注水｜**依赖**：全程

---

## 数据契约速览

- **核心字段**：`{ subject, categories: [{ id, name, icon, subcategories: [{ id, name }], concepts: [{ id, title, subcategory, mastery("掌握"|"熟悉"|"了解"), summary, content, tags, isKey, formulas? }] }], questions: [{ id, chapter, type("single"|"multi"|"tf"|"fill"|"terminology"|"essay"), stem, options, answer, explanation }], config: { modules, creativeComponents, theme } }`
- **公式与图示占位符**：`[[math:id]]`（KaTeX MathML）、`[[chem:id]]`（权威校验化学 SVG）、`[[circuit:id]]`（内置 `schemdraw` 国标纯透明电路 SVG）在第 9 步由 `fill-template.js` 统一展开内联。
- **扩展组件接口**：仅使用 `window.RV_KIT.registerTab(...)`（统一从左侧栏「互动实验室」进入）与 `window.RV_KIT.registerDetailWidget(...)`（详情栏底部联动）；**右上角顶栏固定仅保留「收藏」与「刷题」两个按钮，严禁新增任何顶栏按钮**，详见 `./template-kit/KIT-README.md`。

## 阶段自检（交付前最终闸门）

- [ ] 第 0–11 步 + 第 13 步全部按序完成，无跳过
- [ ] 第 3 步头脑风暴在 `data.json` 产出并通读后执行，且仅此一轮打扰用户
- [ ] `test-boot.js`、`check-quiz-logic.js`、`render-compare.js`、`check-theme.js` 全部退出码 0
- [ ] 如含扩展组件：已确认 `RV-KIT-STYLES` 样式块挂载且组件外观与原模板完全统一
- [ ] `<学科名>/index.html`、`theme.css`、`answer-audit.md`、`polish-report.md` 齐全且无占位残留

## 协作子技能

- 必调：`rv-doc-extractor`、`rv-data-builder`、`rv-content-refiner`、`rv-quiz-designer`、`rv-answer-verifier`、`rv-builder`、`rv-verifier`、`rv-polisher`
- 按需：`rv-module-developer`（沉淀跨学科通用模块入库）、`rv-bundle-export`（多学科复习总集整合与打印导出）、`rv-apk-packager`（Android APK 双模式打包与升版）、`rv-updater`、`ui-ux-pro-max`、`emil-design-eng`、`de-slop`、`recheck`
