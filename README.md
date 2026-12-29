# subject-review-generator

把任意学科资料（PDF / Word / PPT / Markdown / TXT）转化为**单文件离线交互复习网页**的 Agent 技能家族。

**设计原则：唯一刚性流程、统一 Soft UI 视觉基因、创意克制地落在「学科扩展组件」。**

- **不分模式、不让用户选技术路线**：用户只需要做三件事——① 拖放资料文件夹 → ② 在 `data.json` 生成后的第 3 步参与一次简短头脑风暴（确认想要什么小工具与配色风格） → ③ 等待成品交付。
- **Agent 严格按 14 步流水线执行**：从读护栏、文档提取与完整性校验、建模、头脑风暴、内容三段式结构化与公式双源校验、六类题型出题与双源审题，到增强构建、四道全量质检、最终打磨与成长沉淀，每步硬性依赖、不可跳过。
- **创意只在统一模板上增添组件**：所有学科共享 `template-kit/` 编译出的统一 **v3 Soft UI** 网页骨架（三栏布局、知识卡、掌握度三档竖线、筛选轨滑块、六类题型、错题本、`🎯速览` 增强）；Agent 在第 3 步通读完资料后，自主决定是否建议通过 `window.RV_KIT` 插槽挂载 1～3 个学科专属互动组件（如实时曲线实验台、抑制对照矩阵、时间轴、病例鉴别台），且组件 100% 复用 `06-creative-slots.css` 与 `:root` 主题变量，视觉浑然一体。
- **全量离线单文件 + 零幻觉防线**：公式构建期转 KaTeX MathML，化学结构式经 **PubChem 定案 + ChEBI 复核 + RDKit 四级校验** 内联矢量 SVG，模电/数电电路图经内置零安装 **`Schemdraw`（国标 IEC 样式 + 真透明净化）** 内联矢量 SVG，题目答案经双源比对并输出 `answer-audit.md`，零外部 CDN/字体依赖。

---

## 一、快速安装

本仓库面向支持 `SKILL.md` 规范的 AI Agent（Claude Code、Antigravity、Cursor 等），按目标工具的技能根目录安装：

```bash
git clone https://github.com/djyandlb/subject-review-generator.git
cd subject-review-generator
bash install.sh ~/.claude/skills        # 示例：安装到 Claude Code 技能目录
```

脚本会复制 `skills/` 下全部 **13 个技能**、`vendor/` 第三方技能，并在目标目录内提供 `vendor/katex` 与 `vendor/wheels`。若涉及化学结构式出图，需 Python 环境已安装 `rdkit`；若需打包安卓 APK，需本机已安装 JDK 与 Android SDK。

### 一句话使用

```text
/subject-review-generator 资料在 E:\你的资料文件夹，学科是 药理学
```

- 开场直接启动提取与建模，不打扰用户问风格或路线。
- `data.json` 产出并通读后，Agent 会在 **第 3 步头脑风暴** 一次性提出「基于真实资料建议新增的互动组件（可为 0 个）+ 配色风格建议」。
- 用户确认后直通交付，最终在资料文件夹的 `<学科名>/` 子目录产出：
  - `index.html`：单文件离线复习网页（双击即开）
  - `theme.css`：学科主题变量覆盖文件
  - `answer-audit.md`：全题库双源答案审查报告
  - `polish-report.md`：最终体验打磨与回归验收报告

---

## 二、唯一 14 步刚性流水线（第 0 步 → 第 13 步）

| 步骤 | 工位 | 核心动作与硬性闸门 |
|---|---|---|
| **0** | 读护栏 | 完整读取 `docs/GUARDRAILS.md`（`#1–#84` + `P1–P3`），明确全部红线 |
| **1** | 初始化 | 提取路径与学科名 → 建 `data/{raw,processed,sample,temporary}` 与 `<学科名>/` → 预置 `基础模板-复习页-v3.html` 副本 |
| **2** | `rv-doc-extractor` + `rv-data-builder` | 多格式提取 → 清洗去噪 → `check-extraction.js` 防静默少提 → AI 通读建模 → `renumber-chapters.js` → `check-categories.js` → `check-formulas.js` |
| **3** | **头脑风暴（必做）** | **在 `data.json` 产出并通读后执行**：Agent 查模块库并自主判断是否建议 1～3 个 `RV_KIT` 学科互动组件，连同配色偏好一次性向用户确认并写入 `config` |
| **4** | `rv-content-refiner` | 全卡重构为标准三段式（考点 100% 保真）+ 增强标记（`check-enhance.js`）+ `build-formulas.py` 化学式出图 + `render-circuit.py` 电路图纯透明 SVG 出图 + `check-formula-coverage.js` |
| **5** | `rv-quiz-designer` | `isKey` 必背考点全覆盖 + 六类题型（`single/multi/tf/fill/terminology/essay`）+ `check-explanation.js` + `dedup-questions.js` |
| **6** | `rv-answer-verifier` | 逐题资料原文 + 联网双源校对，修正错误并输出 `answer-audit.md` |
| **7** | `rv-verifier` 阶段① | 数据质量、引用完整、增强标记、必背覆盖与公式闭环全检（PASS 才进构建） |
| **8** | `rv-builder` | 生成 `theme.css` → `patch-enhance.js`（注入速览增强 + 自动同步 `--accent-rgb`/`--header-rgb`）→（若第 3 步确认了扩展组件）在 `data/temporary/creative/` 编写 `RV_KIT` 插件 |
| **9** | 生成网页 | 统一执行 `fill-template.js <副本> <data.json> <index.html> [--creative <dir>]`（自动展开 MathML/SVG 并双保险校验 `RV-KIT-STYLES` 样式挂载） |
| **10** | `rv-verifier` 阶段② | **四道全量验收脚本无豁免全跑**：`test-boot.js` + `check-quiz-logic.js`（含组件 CSS 挂载与统一校验）+ `render-compare.js` + `check-theme.js` |
| **11** | `rv-polisher` | 真实学习者视角排查 Bug、对齐与视觉质感 → 修复 → 重跑阶段②全 PASS → `polish-report.md` |
| **12** | `rv-bundle-export` + `rv-apk-packager`（可选） | 多学科复习总集整合、错题本打印导出，以及无 Gradle 原生 Android APK 打包（支持纯离线内置网页与在线链接壳双模式） |
| **13** | 演进记录（必做） | 通用新坑按永久编号顺延写入 `GUARDRAILS.md` / `EVOLUTION.md`，可复用组件沉淀入库 |

---

## 三、模块化模板 `template-kit/` 与 `window.RV_KIT` 扩展组件

`samples/基础模板-复习页-v3.html` 由 `skills/subject-review-generator/template-kit/` 自动组装而成，确保**原模板与扩展组件共享同一套 Soft UI 视觉系统**：

```text
skills/subject-review-generator/template-kit/
├── KIT-README.md                      # 扩展组件开发规范与样式基类清单
├── partials/shell.html                # 三栏壳体 + 侧栏 #sidebarCreativeTabs 槽位
├── styles/
│   ├── 01-tokens.css                  # 设计 Token（--elev-* / --space-* / --accent-rgb / --cmp-*）
│   ├── 02-layout-shell.css            # 三栏 Grid、顶栏、搜索伸缩、侧栏章节树
│   ├── 03-cards-mastery.css           # 知识卡网格、掌握度 3/2/1 竖线、筛选轨滑块、详情面板
│   ├── 04-quiz-modal-responsive.css   # 六类题型、错题本、刷题弹窗、响应式断点
│   ├── 05-enhancements-formulas.css   # 对比表/树/流程/速记卡 + MathML/SVG 排版治理
│   └── 06-creative-slots.css          # RV-KIT-STYLES v2：侧栏对齐卡片、Soft UI 滑块、分段按钮、--cmp-* 统一表格、详情微组件
└── scripts/
    ├── 01-data-state.js ~ 08-events-boot.js   # 核心数据、检索、渲染、刷题、事件引擎
    └── 09-creative-kit.js                     # window.RV_KIT 插件运行时
```

### 扩展组件接口

在 `xxx/data/temporary/creative/*.js` 中调用 `window.RV_KIT`，DOM 直接使用 `06-creative-slots.css` 预置类（`.rv-lab-grid`、`.rv-lab-card`、`.rv-slider-row`、`.rv-chip-group`、`.rv-kpi-row`、`.rv-svg-stage`、`.rv-table-wrap`、`.rv-table`、`.rv-link-btn`、`.rv-detail-widget`）：

```js
;(function () {
  if (!window.RV_KIT) return;

  RV_KIT.registerTab({
    id: 'kinetics-lab',
    icon: '📈',
    label: '曲线实验室',
    badge: '互动',
    title: '米氏方程与抑制剂实时曲线实验室',
    subtitle: '拖动参数滑块观察曲线变化，点击按钮联动右侧知识卡。',
    render(container, kit) { /* 使用 .rv-lab-card / .rv-slider-row / .rv-table-wrap 等统一基类 */ },
    onMount(container, kit) { /* 绑定交互，可调用 kit.openConcept(id) */ }
  });
})();
```

### 标准构建与模板维护命令

```bash
# 1. 日常出页（唯一标准流程：patch-enhance → fill-template，有组件时追加 --creative）
node skills/rv-builder/scripts/patch-enhance.js \
  xxx/data/sample/基础模板-复习页-v3.html \
  --theme xxx/<学科名>/theme.css \
  --modules "rv-core,favorites,comparison"

node skills/subject-review-generator/scripts/fill-template.js \
  xxx/data/sample/基础模板-复习页-v3.html \
  xxx/data/processed/data.json \
  xxx/<学科名>/index.html \
  [--creative xxx/data/temporary/creative]

# 2. 上游修改 template-kit/ 后重建空壳基础模板
node skills/subject-review-generator/scripts/build-from-kit.js --out-template
```

---

## 四、12 个核心技能一览

| 技能 | 职责 |
|---|---|
| `subject-review-generator` | 主编排：14 步刚性流水线、模板结构件 `template-kit/`、`fill-template.js`、`build-from-kit.js`、公共 `lib/formula-renderer.js`、成长文档 `GUARDRAILS.md` & `EVOLUTION.md` |
| `rv-doc-extractor` | 文档提取与清洗：`extract-any.py`、`extract-media.py`（无损拆原图）、`clean-text.js`、`check-extraction.js` |
| `rv-data-builder` | 知识与习题建模：`renumber-chapters.js`、`dedup-questions.js`、`check-categories.js`、`check-explanation.js`、`check-enhance.js`、`check-formulas.js` |
| `rv-content-refiner` | 标准三段式内容结构化、权威化学式与电路图出图：`export-content.js`（带第 3 步头脑风暴硬闸门）、`build-formulas.py`、`render-circuit.py`（原图真透明去白底 + 内置 `schemdraw` 防漏/防重叠校验）、`check-formula-coverage.js`、`check-enhance-coverage.js` |
| `rv-quiz-designer` | `isKey` 必背覆盖与六类独立题型出题 |
| `rv-answer-verifier` | 逐题资料原文与联网双源答案核对，输出 `answer-audit.md` |
| `rv-builder` | 主题定制、`patch-enhance.js`（自动同步 `--accent-rgb`/`--header-rgb`）与 `RV_KIT` 扩展组件开发 |
| `rv-verifier` | 阶段①数据校验 + 阶段②四道全量无豁免脚本验收（含组件 CSS 挂载与视觉统一检查） |
| `rv-polisher` | 真实学习者视角视觉、交互与 Bug 打磨及全量回归 |
| `rv-module-developer` | 公共模块审查入库（`check-module.js` / `gen-manifest.js`）与学科扩展组件规范 |
| `rv-bundle-export` | 多学科合集导航与错题本/知识点打印导出 |
| `rv-updater` | 增量资料变更同步与二次定制重编 |

---

## 五、持续成长机制

- **`skills/subject-review-generator/docs/GUARDRAILS.md`**：持续成长的活护栏文档，保留原始永久编号 **`#1–#64`**（不重排、不删历史编号，新通用坑从 `#65` 顺延）与扩展组件范式 **`P1–P3`**（新范式从 `P4` 顺延）。
- **`skills/subject-review-generator/docs/EVOLUTION.md`**：记录重大架构演进与踩坑根因的来龙去脉。
- **`skills/subject-review-generator/modules/manifest.json`**：公共可复用交互模块注册表。

---

## 六、仓库目录结构

```text
subject-review-generator/
├── README.md
├── install.sh                                    # 一键安装脚本
├── skills/                                       # 12 个核心技能（含 template-kit/、scripts/、docs/、modules/、samples/）
│   ├── subject-review-generator/
│   └── rv-{doc-extractor,data-builder,content-refiner,quiz-designer,answer-verifier,builder,verifier,polisher,module-developer,bundle-export,updater}/
└── vendor/                                       # 8 个配套外部技能（ui-ux-pro-max / de-slop / emil-design-eng / recheck / web-animations / research / doc-writer / barry-liu-888-requirement-translator）
```
