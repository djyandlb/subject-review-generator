# subject-review-generator

将任意学科资料（PDF / Word / PPT / Markdown / TXT）转化为**离线单文件复习网页、多学科复习总集与原生 Android APK 客户端**的 AI Agent 技能家族。

> **核心理念**：唯一刚性 14 步流水线、统一 v3 Soft UI 视觉语言、零外部 CDN/字体依赖、跨学科可复用且持续演进。

| 交付形态 | 负责技能 | 核心特点 |
| --- | --- | --- |
| **单科离线复习网页** | `subject-review-generator` + 工位子技能 | 双击即开单文件 HTML；内联 KaTeX MathML 公式、PubChem+ChEBI+RDKit 校验化学结构式、内置 Schemdraw 纯透明电路图、与知识点 1:1 对应的章节手风琴习题、Soft UI 多维刷题模式（即时解析/模拟测验）、错题本与可选 `RV_KIT` 互动组件 |
| **多学科复习总集 & 云同步** | `rv-bundle-export` | 沿用复习页 Soft UI 设计，自动读取各科真实主题色与考点/题量，支持筛选搜索、柔和续读条、`refresh.ps1` 一键刷新与打印导出；**按需可选**轻量 Go 跨设备同步后端（右上角「跨设备同步码」+ Gzip/ETag 304 省流 + `/admin` 无明文管理台） |
| **原生 Android APK** | `rv-apk-packager` | 零 Gradle、零第三方库；支持**纯离线内置网页**与**在线链接壳**双模式（3 线程并发同步、ETag 304 省流、同源 Soft UI 工具面板、齐帧涟漪日夜动效、固定总集首页与逐层返回） |

---

## 一、快速开始

### 1. 安装

兼容支持 `SKILL.md` 规范的 AI Agent（Claude Code、Antigravity、Cursor 等）：

```bash
git clone https://github.com/djyandlb/subject-review-generator.git
cd subject-review-generator

# 安装到指定技能目录（不传参数默认 ~/.claude/skills）
bash install.sh ~/.claude/skills
```

安装脚本会自动完成：
1. 建立家族锚点 `review-page-skill/`（共享 `docs/` 护栏与 `samples/` 默认模板）
2. 安装 `skills/` 下全部 **13 个核心技能** 与 `vendor/` 下 **8 个配套技能**
3. 检测 Node.js、KaTeX、Schemdraw，并使用内置离线 wheel 自动配置 RDKit（Windows x64 / Python 3.13 免联网）
4. 检测可选的 JDK（仅打包 Android APK 时需要，搭配 Android SDK）

### 2. 一句话使用

```text
# ① 生成单科复习网页
/subject-review-generator 资料在 E:\药理学资料，学科是 药理学

# ② 把多个学科整合为复习总集
/rv-bundle-export 把 E:\2026-大三上复习资料 下的学科整合成复习总集

# ③ 封装为 Android APK（纯离线内置 或 在线链接壳）
/rv-apk-packager 把 E:\复习总集 打包成在线链接壳 APK，地址 https://review.example.com/
```

**极简协作节奏**：生成单科网页时，Agent 开场直接提取建模，仅在 `data.json` 通读完成后的**第 3 步头脑风暴**向你确认一次（是否增加学科互动组件、配色风格、是否需要创建跨设备云同步后端、是否需要 APK），确认后自动跑完全部构建、验题、四道脚本质检与视觉打磨。

### 3. 单科交付产物（生成于资料目录 `<学科名>/` 下）

- `index.html`：单文件离线交互复习网页
- `theme.css`：学科主题变量覆盖文件
- `answer-audit.md`：全题库双源答案核对报告
- `polish-report.md`：最终体验打磨与回归验收报告

---

## 二、13 个核心技能一览

### 1. 主编排与内容生产
| 技能 | 职责 |
| --- | --- |
| `subject-review-generator` | **主编排**：唯一 14 步流水线控制、`template-kit/` 模板源码、`fill-template.js` / `build-from-kit.js`、公式渲染库及成长护栏 |
| `rv-doc-extractor` | **资料提取与清洗**：多格式解析（PDF/Word/PPT/MD/TXT）、无损抽图、去噪清洗与提取完整性机器校验 |
| `rv-data-builder` | **数据建模**：知识点归类、三档掌握度分级、章节拉通编号、公式与化学式标记、结构质检 |
| `rv-content-refiner` | **内容微结构化与出图**：精炼概述 + 小节短项重构、原位增强块、权威化学式 SVG（PubChem+ChEBI+RDKit）与国标电路图 SVG（Schemdraw） |

### 2. 出题、审题、构建与验收
| 技能 | 职责 |
| --- | --- |
| `rv-quiz-designer` | **六类题型出题**：覆盖 `isKey` 必背考点，生成单选/多选/判断/填空/名解/简答，均衡选项分布并审查解析质量 |
| `rv-answer-verifier` | **答案双源审查**：逐题核对资料原文与外部权威证据，修正错题并输出 `answer-audit.md` |
| `rv-builder` | **主题与组件构建**：编写 `theme.css`、执行 `patch-enhance.js` 增强、按需开发 `window.RV_KIT` 学科扩展组件 |
| `rv-verifier` | **两阶段全量验收**：阶段①校验 `data.json` 闭环；阶段②无豁免跑通启动、判分、模板完整性与主题对比度四道脚本 |
| `rv-polisher` | **最终体验打磨**：以真实学习者视角彻查排版、对齐、微交互与边界 Bug，修复并回归验收 |

### 3. 总集整合、安卓打包与长期维护
| 技能 | 职责 |
| --- | --- |
| `rv-bundle-export` | **多学科复习总集与导出**：整合多科为统一 Soft UI 总集站点（真实学科色、`refresh.ps1`、续读条），支持错题本/知识清单打印导出 |
| `rv-apk-packager` | **原生 Android APK 打包**：无 Gradle 脚手架与构建链，支持 `embedded` 纯离线内置与 `remote` 在线链接壳双模式（`v1.0.0` 基准模板） |
| `rv-updater` | **增量更新与二次定制**：资料增删后增量重编、换主题或调整模块 |
| `rv-module-developer` | **通用模块沉淀**：公共交互模块审查入库（`manifest.json`）与扩展组件开发规范 |

---

## 三、14 步刚性流水线

> 全程单线按序执行，上一步产物 = 下一步输入；仅在**第 3 步头脑风暴**停下与你确认一次，其余全自动跑通。

| 步骤 | 所属阶段 | 负责工位 | 核心动作与硬性闸门 |
| :---: | --- | --- | --- |
| **0** | 准备 | 读护栏 | 通读 `GUARDRAILS.md`（`#1–#86` + `P1–P3`）明确红线 |
| **1** | 准备 | 初始化 | 建立 `data/{raw,processed,sample,temporary}` 与 `<学科名>/`，预置 v3 模板副本 |
| **2** | 建模 | `rv-doc-extractor` + `rv-data-builder` | 多格式提取清洗 → 知识建模 → `check-extraction` / `check-categories` / `check-formulas` 全 PASS |
| **3** | **确认点** | **头脑风暴（必停）** | 通读 `data.json` 后一次性确认：互动组件建议、配色风格、是否需要跨设备云同步后端、是否打包 Android APK 及形态/链接 |
| **4** | 精修 | `rv-content-refiner` | 正文微结构化（概述+小节短项）+ 原位增强块 + 化学式（RDKit）与电路图（Schemdraw）矢量出图 |
| **5** | 题库 | `rv-quiz-designer` | `isKey` 100% 覆盖出六类题型，均衡选项分布并校验解析质量 |
| **6** | 审题 | `rv-answer-verifier` | 逐题原文 + 联网双源核对，修正错误并产出 `answer-audit.md` |
| **7** | 质检 ① | `rv-verifier` | 校验 `data.json` 完整性、必背覆盖与公式闭环（PASS 才进入构建） |
| **8** | 构建 | `rv-builder` | 生成 `theme.css` → 执行 `patch-enhance.js` → 按需编写 `window.RV_KIT` 扩展组件 |
| **9** | 出页 | `fill-template.js` | 展开 MathML/SVG 并注入扩展组件，产出单文件 `<学科名>/index.html` |
| **10** | 质检 ② | `rv-verifier` | 无豁免全跑 `test-boot` / `check-quiz-logic` / `render-compare` / `check-theme` 四道脚本 |
| **11** | 打磨 | `rv-polisher` | 真实学习者视角排查排版、交互与边界 Bug，修复并重跑四道验收，产出 `polish-report.md` |
| **12** | 延伸（可选） | `rv-bundle-export` + `rv-apk-packager` | 按需整合多学科复习总集 / 导出错题打印清单 / 打包离线或在线壳 Android APK |
| **13** | 沉淀 | 演进记录 | 通用新坑与组件范式顺延写入 `GUARDRAILS.md` / `EVOLUTION.md` |

---

## 四、模板架构与开发者维护

### 1. 模块化模板与常用命令

`samples/基础模板-复习页-v3.html` 由 `skills/subject-review-generator/template-kit/` 组装，内置 Soft UI Token、响应式布局、双端左侧展开搜索动画、等高渐隐卡片与 `window.RV_KIT` 插槽：

```bash
# 1. 给模板副本注入主题与模块增强
node skills/rv-builder/scripts/patch-enhance.js \
  <工作目录>/data/sample/基础模板-复习页-v3.html \
  --theme <工作目录>/<学科名>/theme.css \
  --modules "rv-core,favorites,comparison"

# 2. 填充数据生成单文件网页（有扩展组件时追加 --creative）
node skills/subject-review-generator/scripts/fill-template.js \
  <工作目录>/data/sample/基础模板-复习页-v3.html \
  <工作目录>/data/processed/data.json \
  <工作目录>/<学科名>/index.html \
  [--creative <工作目录>/data/temporary/creative]

# 3. 修改 template-kit/ 后重建基础空壳模板
node skills/subject-review-generator/scripts/build-from-kit.js --out-template

# 4. 构建多学科复习总集 / 生成 APK 工程
node skills/rv-bundle-export/scripts/build-hub.js --out <总集目录> --title "<标题>" --parent <父目录>
node skills/rv-apk-packager/scripts/scaffold-apk.js --mode remote --source <总集目录> --out <apkbuild> --app-name "<名>" --package "<包名>" --version "1.0.0" --code 1 --home-url "https://..."
```

### 2. `window.RV_KIT` 扩展组件接口

扩展组件写在 `<工作目录>/data/temporary/creative/*.js`，100% 复用 `06-creative-slots.css` 预置类（`.rv-lab-card`、`.rv-slider-row`、`.rv-chip-group`、`.rv-svg-stage`、`.rv-table` 等）与 `:root` 变量：

```js
;(function () {
  if (!window.RV_KIT) return;
  RV_KIT.registerTab({
    id: 'kinetics-lab',
    icon: '📈',
    label: '曲线实验室',
    badge: '互动',
    title: '米氏方程与抑制剂曲线实验台',
    subtitle: '拖动参数观察曲线变化，点击联动右侧知识卡。',
    render(container, kit) { /* 使用 .rv-lab-card 等统一基类 */ },
    onMount(container, kit) { /* 绑定交互，可调用 kit.openConcept(id) */ }
  });
})();
```

### 3. 持续成长文档

- [`GUARDRAILS.md`](skills/subject-review-generator/docs/GUARDRAILS.md)：永久编号护栏清单（当前 **`#1–#86`** 与组件范式 **`P1–P3`**），只顺延追加、不删改历史编号。
- [`EVOLUTION.md`](skills/subject-review-generator/docs/EVOLUTION.md)：重大架构演进与真机踩坑复盘档案。
- [`manifest.json`](skills/subject-review-generator/modules/manifest.json)：跨学科可复用模块注册表。

---

## 五、仓库目录结构

```text
subject-review-generator/
├── README.md
├── install.sh                                # 一键安装与依赖自检脚本（支持传入目标目录）
├── scripts/
│   └── net-probe.sh                          # 网络连通探测工具
├── skills/                                   # 13 个核心技能
│   ├── subject-review-generator/             # 主编排（template-kit / scripts / docs / modules / samples / vendor）
│   ├── rv-doc-extractor/                     # 文档提取清洗
│   ├── rv-data-builder/                      # 数据建模
│   ├── rv-content-refiner/                   # 微结构化与公式/化学式/电路图出图
│   ├── rv-quiz-designer/                     # 六类题型出题
│   ├── rv-answer-verifier/                   # 答案双源审查
│   ├── rv-builder/                           # 主题与扩展组件构建
│   ├── rv-verifier/                          # 两阶段质检验收
│   ├── rv-polisher/                          # 体验打磨与回归
│   ├── rv-module-developer/                  # 通用模块入库
│   ├── rv-bundle-export/                     # 多学科复习总集整合与打印导出（含 hub-kit/）
│   ├── rv-apk-packager/                      # 双模式 Android APK 打包器（含 apk-kit/）
│   └── rv-updater/                           # 增量更新与二次定制
└── vendor/                                   # 8 个配套外部技能
    ├── barry-liu-888-requirement-translator/
    ├── code-review/
    ├── doc-writer/
    ├── recheck/
    ├── research/
    ├── superpowers-systematic-debugging/
    ├── superpowers-writing-plans/
    └── ui-ux-pro-max/
```
