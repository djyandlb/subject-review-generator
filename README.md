# 学科复习网页生成器 · Skill 家族

把任意学科资料（PDF / Word / PPT / Markdown / 纯文本 / 手写扫描件）转成一个**双击即开的单文件复习网页**。产物只有 `index.html`，零部署、零 CDN、零外部字体、零网络请求。

面向 Claude Code 及兼容 skill 机制的 AI 客户端，包含 **1 个主编排技能 + 11 个工位子技能 + 19 个可插拔页面模块 + 8 道机器校验关卡**。

> ### 🔗 [在线样品：病理学 · 期末复习](https://subject-review-demo.pages.dev)
>
> 725 张概念卡 / 328 张必背 / 21 章 / 六类题型，知识卡、速览增强、测验、错题本、鉴别挑战全部可交互。样品由本家族产出，未做任何手工装配。

```
资料文件夹  →  /subject-review-generator  →  单文件 index.html（含内联公式与结构式）
```

---

## 一、设计哲学：四条硬底线 + 双轨自由度

整个家族采用「**数据底座严密兜底，呈现形式自由创造**」的双轨架构，所有脚本与护栏服务于四条不可妥协的底线，同时释放 Agent 按学科特质自由设计的空间：

| 底线 | 含义 | 保障机制 |
|---|---|---|
| **单文件离线** | 产物是一个 `index.html`，断网、换机、发微信双击即开 | 公式转浏览器原生 MathML；化学结构式转内联 SVG；KaTeX 与 RDKit 打包进 `vendor/`，构建期本地调用 |
| **内容不删** | 结构化是「重组」不是「精简」，考点一个不许丢 | 概念卡数量由资料密度裁定，不设上下限；`check-extraction.js` 比对原文提取完整性 |
| **结论可复查** | 每张图、每道题、每个公式都能追到权威来源 | 结构式走 PubChem 定案 + ChEBI 复核 + RDKit 四级校验；答案经双源核对产出 `answer-audit.md` |
| **交互零报错** | 判分准确、错题本可靠、可读性达标、移动端可用 | 通用核心验收（Core-1~Core-10）全路线必过 |

### 双轨构建路线（基于模块化 `template-kit/`）

原单文件模板已拆分为 `skills/subject-review-generator/template-kit/`（6 个分层 CSS + HTML 壳体 + 9 个运行时 JS，含 `window.RV_KIT` 创意插槽引擎），由 `scripts/build-from-kit.js` 统一拼装，**保证所有路线观感高度统一、知识卡与掌握度体系完整保留**：

- **路线 A · 稳健兜底（Fallback）**：直接由 `template-kit/` + `theme.css` + `data.json` 拼装经典三栏 Soft UI 复习页，零风险保底。
- **路线 B · 原模板创意扩展（Creative Kit）**：**不从头重造网页**，而是沿用 `template-kit/` 全部 CSS Token、知识卡、掌握度三档竖线与六类题型，通过 `window.RV_KIT` 在原页面内新增学科专属互动 Tab（如动态曲线图、抑制剂对比实验台、时间轴）与详情微交互挂件，一条 `build-from-kit.js --creative` 命令编译成单文件离线 HTML。

---

## 二、柔性工作流与持续成长

主编排按**五大阶段**推进（厚教材分批稳健走，薄资料可轻量合并相邻步骤，核心校验不可省）：

```
/subject-review-generator <资料文件夹绝对路径> <学科名>
```

| 阶段 | 工位 | 核心职责 | 关卡 / 产物 |
|---|---|---|---|
| **1. 数据底座** | `rv-doc-extractor` + `rv-data-builder` | 解析清洗、提取完整性校验、通读建模、公式/化学式语义标记 | `check-extraction.js` / `check-categories.js` / `check-formulas.js` |
| **2. 学科创意** | 主编排 | 诊断学科痛点，选定路线（A 兜底 / B 创意）、视觉气质与特色交互构想 | 写入 `config` |
| **3. 深化核验** | `rv-content-refiner` + `rv-quiz-designer` + `rv-answer-verifier` + `rv-verifier`① | 考点保真重构、化学结构式权威库四级校验出图、必背全覆盖出题、双源审题 | `build-formulas.py` / `check-explanation.js` / `answer-audit.md` |
| **4. 构建打磨** | `rv-builder` + `rv-verifier`② + `rv-polisher` + `rv-module-developer` | 按路线 A/B 生成单文件网页 → 分层验收（Core-1~10；路线 A 追加模板审计）→ 体验打磨 | `index.html` / `polish-report.md` |
| **5. 成长复盘** | 主编排（双维沉淀） | 新通用坑按永久编号顺延固化进 `GUARDRAILS.md`（通用/v3 分层）与脚本；好创意沉淀进创意范式区（`P*`）或模块库 `manifest.json` | 持续进化、永不断号 |

---

## 三、技能清单

### 主编排

| 技能 | 职责 |
|---|---|
| `subject-review-generator` | 全流程编排，串联全部工位，产出单文件网页；装配公式与结构式渲染层 |

### 工位子技能（11 个）

| 技能 | 职责 | 自带脚本 |
|---|---|---|
| `rv-doc-extractor` | 多格式解析 → 清洗 → 提取完整性机器校验 | `extract-any.py`、`clean-text.js`、`check-extraction.js` 等 10 个 |
| `rv-data-builder` | 通读清洗文本，知识点归类、概念卡提取、去重、章节编号、**公式标记** | `check-categories.js`、`check-formulas.js`、`scan-formulas.js`、`dedup-questions.js`、`renumber-chapters.js`、`check-enhance.js`、`check-explanation.js` |
| `rv-content-refiner` | 概念卡段落重组 + 增强标记 + **公式规则化 + 结构式四级校验出图** | `export-content.js`、`build-formulas.py`、`check-enhance-coverage.js`、`check-formula-coverage.js` |
| `rv-quiz-designer` | 六类题型出题，挂章节，必背必考 | — |
| `rv-answer-verifier` | 逐题双源核对，答案-题干匹配 | — |
| `rv-builder` | 主题构建（CSS 变量）+ 模板/母版双模式 | `patch-enhance.js` |
| `rv-verifier` | 数据校验 + 页面验收 AC1-AC15 | `test-boot.js`、`render-compare.js`、`check-theme.js`、`check-quiz-logic.js` |
| `rv-polisher` | 生成后的 UI/UX 与 bug 彻查 | — |
| `rv-bundle-export` | 多学科合集导航；错题本/知识点清单导出打印版 | — |
| `rv-module-developer` | 新模块开发，自动审查并登记进 `manifest.json` | — |
| `rv-updater` | 资料变更后增量重建；已生成网页二次定制 | — |

---

## 四、页面模块库（19 个）

模块是页面能力的最小单元，统一 `RV.modules` 接口 + 事件总线，经 `manifest.json` 登记，写一次跨学科复用。

| 模块 | 用途 | 模块 | 用途 |
|---|---|---|---|
| `rv-core` | 核心运行时 | `duel` | 鉴别挑战 |
| `navigation` | 章节导航 | `wrongbook` | 错题本 |
| `detail-panel` | 详情面板 | `flashcard` | 速记卡 |
| `card-browser` | 卡片流浏览 | `comparison` | 对比速查表 |
| `search` | 全文检索 | `tree` | 分类树 / 流程 |
| `mastery` | 掌握度分级 | `favorites` | 收藏 |
| `choice` | 单选题 | `truefalse` | 判断题 |
| `guess` | 猜词题 | `selfcheck` | 自测 |
| `quiz` | 综合测验 | `lesion-card` | 病变卡片 |
| `stage-timeline` | 分期时间轴 | — | — |

```js
RV.modules['模块名'] = { name, deps: [...], init(ctx), render(ctx) }
// ctx 提供 data / state / store / dom / event / utils
// DOM 操作一律经 ctx.dom，禁止直接 getElementById
// 模块间通信走事件总线：answer:wrong / concept:select / quiz:launch
```

---

## 五、八道机器校验关卡

静态检查看不出「判分是否真判对」「公式有没有拆成竖条」，所以每类事故都固化成一道可执行关卡，非 0 退出的问题不许带进交付。

| 关卡 | 命令 | 检查内容 | 拦下的事故 |
|---|---|---|---|
| 提取完整性 | `check-extraction.js` | 原文段落覆盖率、乱码率、重复率 | 解析漏页、乱码、内容缩水 |
| 数据契约 | `check-categories.js` | `subcategory` 必须是 id 非 name、引用完整性 | 引用悬空、章节错位 |
| 增强标记格式 | `check-enhance.js` | 对比表标题只能「甲 vs 乙」、列数守恒、树/流程/速记语法 | 表头错列、速览渲染成空 |
| 增强覆盖率 | `check-enhance-coverage.js <data.json> --require-all` | 含标记卡数 = 概念总数 | 「0 标记 = 0 违规」假通过 |
| 公式结构 | `check-formulas.js` | **F1-F12**：id 全局唯一、`$` 包裹禁入、非占位必须 `verified` + `inchi` + `source`、禁残留 OCR 字段 | 公式 id 撞名、半成品出图 |
| 公式闭环 | `check-formula-coverage.js <data.json>` | **C1-C8**：引用必有定义、定义必有引用、`math` 能被 KaTeX 解析、`chem` 带 L4 指纹与来源 | 「文档里有图但读者看不见」、白算一遍 |
| 判分与渲染 | `check-quiz-logic.js <index.html>` | **31 项**：判断题归一化、六题型在三处视图都有分支、错题本三入口、`labels` 作用域 | 判断题选什么都判错、多选无解析、错题本徽章 1 而列表 0 题 |
| 主题硬编码 | `check-theme.js <index.html>` | 白色描边/白底/白内高光/白文字投影/冷色焦点/白色渐隐起点六类残留 + 直角光圈 | 深色主题下徽章糊成亮块、1.48:1 对比度 |

```bash
# 交付前的标准动作（后两项在暗色主题下必跑）
node skills/rv-data-builder/scripts/check-formulas.js            data/processed/data.json
node skills/rv-content-refiner/scripts/check-formula-coverage.js data/processed/data.json
node skills/rv-verifier/scripts/check-theme.js                   <学科名>/index.html
node skills/rv-verifier/scripts/check-quiz-logic.js              <学科名>/index.html
```

实测基线（结构动力学：253 条公式 / 20 张对比表）：`check-formulas` F1-F12 全 PASS、`check-formula-coverage` 定义 253 = 引用 253、`check-quiz-logic` 31 项 0 失败、全站 `scrollWidth > clientWidth` 的滚动容器计数为 0。

---

## 六、公式与化学结构式

### 占位符契约

正文不写 LaTeX，只写占位符；构建期统一展开。数据层、渲染层、校验层因此能各自独立演进。

```
content      : "受迫振动方程 [[math:f3a91c72e05d]] 中，ζ 决定共振峰高度"
formulas.math: { "id": "f3a91c72e05d", "latex": "\\ddot u+2\\zeta\\omega_n\\dot u+\\omega_n^2u=F_0\\sin\\theta t", "note": "单自由度受迫振动" }
```

| 环节 | 规则 |
|---|---|
| id 生成 | slug 由 LaTeX 的 md5 派生（`"f" + md5(latex)[:11]`）——两人写同一个公式自然同 id，手写 slug 会撞名 |
| 展开范围 | **整棵数据树深度展开**：`stem` / `options` / `explanation` / `answer` / `fullAnswer` 全覆盖；`answer` 走行内模式，避免块级 `figure` 把卡片撑开；跳过 `formulas` 子树与 `id`/`type`/`chapter` 等标识字段 |
| 渲染 | `katex.renderToString(latex, { output: 'mathml' })` —— 浏览器用系统数学字体原生渲染，不需要 woff2，不需要 CDN |
| 失败降级 | 解析失败输出 `<code class="formula-raw">` 并告警，不让整页崩 |
| 排版 | `math` 及后代 `white-space:nowrap`；`annotation` 里的原始 LaTeX 恒 `display:none`；含公式表格 `table-layout:auto;width:100%`，宽度贴容器，只有 nowrap 公式的 `min-content` 真装不下时才由 `.cmp-scroll` 承担滚动 |
| 下标约定 | 标签性下标（`I`/`D`/`s`/`P`/`eff`/`max`）用 `\mathrm{}` 正体，变量性下标（`n`/`i`/`j`/`x`/`y`）保持斜体 |
| 主题换色 | 速览面板的 13 个 `--cmp-*` token 由 `theme.css` 的 `:root` 覆盖，模板规则只写 `var(--cmp-*)`；带色底一律 `color-mix` 派生 —— 换主色或换深浅主题整体跟随，不必改模板 |

### 化学结构式：一个定案源 + 一个否决源

结构身份是事实问题，不是意见问题。**PubChem 定案**（NLM/NIH，1.24 亿结构，InChI 由结构现场计算）；**ChEBI 否决**（EMBL-EBI 手工精校，`stars=3` 为人工审核，覆盖窄但质量最高）。ChEBI 有该条目而 InChI 与主源不符 → `E_AUTHORITY_CONFLICT`，拒绝出图交人工裁决。CAS Registry 虽最权威（2.9 亿物质），但收费闭源、开放子集仅约 50 万条，不并入判定。不做众包投票——投票会把众包源的错误一起投进来，且小众化合物永远凑不够票。

出图前必过四级：

| 级 | 判据 | 失败码 |
|:--:|---|---|
| L1 | RDKit 可解析 | `E_SANITIZE` |
| L2 | 化学合法：`SanitizeMol` / 价键 / 片段数 | `E_FORMULA` |
| L3 | InChIKey 27 位全等 | `E_INCHI_MISMATCH` |
| L4 | 完整 InChI 全串相等 | `E_INCHI_MISMATCH` |

只比 InChIKey 不够：2025 年一次覆盖 PubChem + ChEMBL + eMolecules 共 1.76 亿条的大规模整合**实测到 InChIKey 碰撞**，之后改用完整 InChI 重建流水线。

**出图结构只从权威库取**：`data.json` 里的 `smiles` 只作待验证主张、不参与渲染；渲染候选从 PubChem 返回的 `IsomericSMILES` 里挑，逐个验 Key 与 InChI。原因是踩过坑——InChI 对互变异构做归一化，次黄嘌呤的酮式与羟基式 Key 完全一样，一旦允许外部喂结构，模型想象出来的画法会被校验全放过；ChEBI 自己返回的 `default_structure.smiles` 也可能与它的 InChI 不是同一个分子（`CHEBI:17368` 少两个氢）。库返回值同样要验。

其余错误码：`E_PUBCHEM_MISS` / `E_PLACEHOLDER` / `E_RENDER` / `E_OFFLINE`。`--offline` 只核对已存指纹自洽性，退出码 3，`verified` 不置 true、不出图——离线判定不得用于最终交付。

---

## 七、目录结构

```
subject-review-generator/
├── README.md                        # 本文件
├── install.sh                       # 一键安装（含 vendor 与离线 wheel）
├── scripts/net-probe.sh             # 网络通道探测：本机代理 → 直连 → 请人介入
├── .gitignore  .gitattributes
├── skills/                          # 12 个技能本体
│   ├── subject-review-generator/    # 主编排
│   │   ├── SKILL.md                 #   13 步流程与验收口径
│   │   ├── modules/                 #   19 个模块 + manifest.json
│   │   ├── scripts/                 #   assemble / fill-template / check-module / gen-manifest / list-modules
│   │   ├── templates/               #   母版 frame.html + theme.css
│   │   ├── docs/                    #   家族根数据源：GUARDRAILS(53) / EVOLUTION / DEPENDENCIES / DISCLAIMER / plans / specs
│   │   ├── samples/                 #   家族根数据源：v3 模板 + 模板契约 + 示例数据
│   │   └── vendor/                  #   katex/katex.min.js + wheels/（rdkit·numpy·pillow 离线包）
│   ├── rv-doc-extractor/            #   10 个解析脚本
│   ├── rv-data-builder/             #   7 个校验/处理脚本
│   ├── rv-content-refiner/          #   4 个脚本（含 build-formulas.py）
│   ├── rv-builder/                  #   patch-enhance.js
│   ├── rv-verifier/                 #   4 个验收脚本
│   └── rv-quiz-designer/ rv-answer-verifier/ rv-polisher/ \
│       rv-bundle-export/ rv-module-developer/ rv-updater/
└── vendor/                          # 10 个第三方依赖技能
```

`docs/` 与 `samples/` 在仓库内只保留一份，位于主编排目录下；安装时由 `install.sh` 复制为 `~/.claude/skills/review-page-skill/`。

---

## 八、依赖

### 第三方依赖技能（`vendor/`，随仓库打包）

| 技能 | 用途 | 使用方 |
|---|---|---|
| `ui-ux-pro-max` | 配色与字体方案生成 | `rv-builder`（必调） |
| `recheck` | 网页 UI/UX/Bug 深度彻查 | `rv-polisher`（必调） |
| `frontend-design` | 视觉细节复核 | `rv-builder`、`rv-polisher` |
| `research` | 领域概念辅助理解 | 多个工位（可选） |
| `barry-liu-888-requirement-translator` | 需求规格化转译 | `rv-data-builder`、`rv-doc-extractor`、主编排 |
| `superpowers-systematic-debugging` | Bug 系统化定位 | `rv-module-developer`、`rv-polisher` |
| `superpowers-writing-plans` | 实现计划编写 | 主编排 |
| `slides` / `doc-writer` | 排版辅助 | `rv-bundle-export` |
| `code-review` | 代码审查 | `rv-module-developer`、`rv-polisher` |

### 内置运行时（`skills/subject-review-generator/vendor/`）

| 组件 | 版本 | 用途 | 体积 |
|---|---|---|---|
| KaTeX | 0.19.1 | LaTeX → MathML | 267 KB |
| RDKit | 2026.9.2 | SMILES → SVG、InChIKey / InChI 计算 | 25 MB |
| NumPy | 2.5.5 | RDKit 硬依赖 | 12 MB |
| Pillow | 13.0.0 | RDKit 出 PNG 时着色 | 7 MB |

内置 wheel 为 Windows x64 + CPython 3.13；其他平台执行 `pip install rdkit`，脚本无需改动。明细见 [`docs/DEPENDENCIES.md`](skills/subject-review-generator/docs/DEPENDENCIES.md)，使用边界见 [`docs/DISCLAIMER.md`](skills/subject-review-generator/docs/DISCLAIMER.md)。

### 系统依赖

| 依赖 | 版本 | 用途 | 检查 |
|---|---|---|---|
| Node.js | ≥ 14 | 全部 JS 脚本（零 npm 依赖） | `node -v` |
| Python | ≥ 3.9 | 资料解析与结构式校验 | `python --version` |
| pymupdf | 较新 | PDF 主解析 | `pip show pymupdf` |
| python-docx / python-pptx | 任意 | Word / PPT 解析 | `pip show python-docx` |
| pdftotext / antiword | 任意 | PDF 备选 / 老式 `.doc` | `pdftotext -v` |

---

## 九、安装

```bash
# Windows 请在 Git Bash 中运行
bash install.sh

# 覆盖安装目标
SKILL_DIR=/path/to/skills bash install.sh
```

脚本四步：① 家族根 → `~/.claude/skills/review-page-skill/`；② 12 个技能 → 顶层；③ 10 个依赖技能 → 顶层；④ 检测 RDKit，缺则用 `vendor/wheels/` 离线装（不联网），最后打印 KaTeX / RDKit 自检结果。**装完不需要再 pip install、不需要 npm install、不需要配 CDN。**

**家族根目录名必须为 `review-page-skill`**：各子技能通过逐级向上查找该名称定位护栏与模板。

卸载：删除 `~/.claude/skills/` 下的 `review-page-skill/`、12 个技能目录与 10 个依赖目录。

### 网络与推送

`git config` 里固定的代理端口不做数——那串数字是上一次开代理软件留下的残留，软件一关就全线报 `Failed to connect to github.com:443 over proxy`。当前机器实际注入的 `HTTP_PROXY` / `HTTPS_PROXY` 才是有效通道，所以仓库不在 `git config` 里钉代理，让它继承环境变量。

```bash
scripts/net-probe.sh                                # 只探测，打印选中通道（本机代理 / 直连）
scripts/net-probe.sh push origin main               # 探测后带该通道执行
scripts/net-probe.sh -- ls-remote --heads origin    # 任意 git 子命令
```

探测顺序固定「环境变量代理 → 直连」。两条都不通时退出码为 `3`，脚本会把已试的通道、探测目标、超时设置一并打出来，然后停下等人确认——不自行枚举端口盲撞。

---

## 十、使用与产物

```
/subject-review-generator D:\结构动力学资料 结构动力学
```

```
D:\结构动力学资料\
├── data/                          # 中间数据：raw / processed / sample / temporary
└── 结构动力学\
    ├── index.html                 # 成品：双击即开
    ├── answer-audit.md            # 答案审查报告
    ├── polish-report.md           # 优化报告
    └── 公式标准化说明.md          # 公式清单与渲染口径（含公式时产出）
```

---

## 十一、数据模型

```json
{
  "subject": "学科名",
  "categories": [{
    "id": "c1", "name": "第一章",
    "subcategories": [{ "id": "s1", "name": "小节" }],
    "concepts": [{
      "id": "k1", "title": "知识点", "mastery": "掌握|熟悉|了解",
      "summary": "一句话摘要",
      "content": "结构化 HTML，含 [[math:f3a91c72e05d]] / [[chem:f7g8h9i0j1k2]] 占位符",
      "isKey": true,
      "formulas": {
        "math": [{ "id": "f3a91c72e05d", "latex": "\\omega_n=\\sqrt{k/m}", "note": "自振频率" }],
        "chem": [{ "id": "f7g8h9i0j1k2", "name": "苯", "nameEn": "benzene",
                   "smiles": "c1ccccc1", "inchikey": "UHOVQNZJYSORNB-UHFFFAOYSA-N",
                   "inchi": "InChI=1S/C6H6/...", "verified": true,
                   "chebi": "CHEBI:16716", "chebi_stars": 3,
                   "source": "PubChem CID 241 + CHEBI:16716",
                   "svg": "<svg …>", "style": "blue" }]
      }
    }]
  }],
  "questions": [{
    "id": "q1", "type": "choice|multi|fill|tf|terminology|essay",
    "stem": "题干", "options": [], "answer": 0,
    "explanation": "精炼解析", "fullAnswer": "完整答案"
  }],
  "config": { "modules": ["rv-core", "duel", "wrongbook"] }
}
```

`answer` 与 `explanation` 是两个字段，不得互相覆盖：前者放完整答案（名词解释/简答），后者放精炼解析；渲染层不叠加数据里已有的前缀。

---

## 十二、成长机制

- **`docs/GUARDRAILS.md`**：当前生效的 **53 条**必守规则，执行前必读。按主题分段——模板契约（1-8）、流程纪律（9-14）、数据建模（15-17）、前端渲染（18-27）、题型判分与错题本（28-33）、公式标记与化学结构式（34-46）、公式排版（47-52）、工程纪律与网络通道（53）。
- **`docs/EVOLUTION.md`**：演进档案。每次事故按分层策略沉淀——能机器校验的固化进脚本，能提炼的更新护栏，其余归档；最新条目在最前。
- **分层原则**：脚本能查的绝不写进人脑；写进护栏的必须是「看一眼能执行」的规则；学科特有的只写该学科 `polish-report.md`。

---

## 十三、文件索引

| 路径 | 内容 |
|---|---|
| `skills/subject-review-generator/SKILL.md` | 主编排技能定义（13 步 + 验收口径） |
| `skills/subject-review-generator/docs/GUARDRAILS.md` | 护栏清单（53 条） |
| `skills/subject-review-generator/docs/EVOLUTION.md` | 演进档案 |
| `skills/subject-review-generator/docs/DEPENDENCIES.md` | 依赖明细（版本 / 体积 / 许可证 / 自检） |
| `skills/subject-review-generator/docs/DISCLAIMER.md` | 使用边界与准确性声明 |
| `skills/subject-review-generator/docs/specs/2026-07-31-subject-review-generator-design.md` | 设计规格 |
| `skills/subject-review-generator/docs/plans/2026-07-31-subject-review-generator-implementation.md` | 实现计划 |
| `skills/subject-review-generator/samples/TEMPLATE-v3.md` | v3 模板契约 |
| `skills/subject-review-generator/samples/基础模板-复习页-v3.html` | 空壳骨架（永不放学科内容） |

---

## 十四、边界

- 产出物是**学习辅助材料**，不替代教材与课堂；答案经双源核对，仍可能存在争议，争议项在 `answer-audit.md` 标注。
- 公式与结构式的正确性由「权威库 + 四级校验」保证；**画法**与具体课件不一致时并列出图，不做静默替换。
- 资料解析支持 PDF / DOCX / PPTX / Markdown / TXT；手写扫描件走视觉逐页转写，不交 OCR。
