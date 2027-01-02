<div align="center">

# subject-review-generator

**将任意学科资料（PDF / Word / PPT / MD / TXT）转化为强约束校验、高准确度交互式复习网站的 AI Agent 技能家族**

<sub>以 14 步刚性流水线、86 条工程护栏与 16 道机器闸门强约束产出质量，杜绝漏考点、幻觉公式与劣质排版<br/>生成即可本地直开或发布至 Cloudflare Pages 等静态托管，并可按需扩展多学科总集、自托管跨端同步与原生 Android APK</sub>

<br/>

[![在线样品预览](https://img.shields.io/badge/%E5%9C%A8%E7%BA%BF%E6%A0%B7%E5%93%81%E9%A2%84%E8%A7%88-subject--review--demo.pages.dev-0F2744?style=for-the-badge&logo=cloudflarepages&logoColor=white)](https://subject-review-demo.pages.dev/)
[![核心技能](https://img.shields.io/badge/Core_Skills-13_%E9%9B%B6%E5%A4%96%E9%83%A8%E4%BE%9D%E8%B5%96-0E7490?style=for-the-badge)](#六架构与维护)
[![工程护栏](https://img.shields.io/badge/Guardrails-86_%E6%9D%A1-0F766E?style=for-the-badge)](#一核心优势强约束与高准确度)

<sub>样品站收录 7 门真实学科成品可直接体验；站点为纯静态演示，「安卓下载」与「跨设备同步码」仅作前端交互与模拟数据展示</sub>

</div>

---

## 一、核心优势：强约束与高准确度

用普通提示词让 AI 直接生成复习网页，通常会遇到五个通病：**资料漏抽、公式/化学式胡编、题目答案错位、大段文字墙、界面风格失控**。本技能家族将整个生产链路固化为 **14 步刚性流水线 + 86 条永久工程护栏（`GUARDRAILS.md` `#1–#86`）+ 16 道无豁免机器校验闸门**，把「靠模型自觉」变成「过不了脚本就不准进入下一步」：

| 常见翻车点 | 本项目的强约束机制 | 对应代码实证（真实脚本） |
| --- | --- | --- |
| **源资料漏抽 / 残缺** | 逐文档多格式解析（PDF / DOCX / DOC / PPTX / MD / TXT），强制与源文件字符量对账，不达标打回换引擎重抽 | `rv-doc-extractor/scripts/check-extraction.js`、`extract-*.py` |
| **考点删减 / 大段文字墙** | 重组不删考点；机器拦截 240 字以上实心段落、空行标签、裸变量与非法增强标记 | `check-categories.js`、`check-prose-structure.js`、`check-enhance.js`、`check-enhance-coverage.js` |
| **数学公式 / 化学式 / 电路图幻觉** | 公式由构建期 KaTeX 离线转原生 MathML；化学式经 **PubChem（定案）+ ChEBI（否决）+ RDKit InChIKey 27 位全等** 四级校验，任意一级不过即退出码 `2` 阻断出图；电路图由内置零安装 `schemdraw` 输出纯透明矢量 SVG；占位符全量闭环扫描 | `build-formulas.py`、`render-circuit.py`、`check-formulas.js`、`check-formula-coverage.js` |
| **题库缺漏 / 答案错位 / 扎堆 A** | 必背考点（`isKey`）100% 覆盖出题、全量归章对齐、机器去重与选项分布均衡；逐题经资料原文 + 外部权威双源复核并落盘 `answer-audit.md` | `dedup-questions.js`、`balance-options.js`、`check-explanation.js` + `rv-answer-verifier` |
| **页面崩溃 / 样式破损 / 对比度不达标** | 产出的网页必须无条件跑通 4 道无豁免脚本验收（DOM 启动与扩展 Tab 冒烟、六类判分与 CSS 挂载、v3 Soft UI 骨架比对、主题变量与对比度审计），FAIL 一律打回 | `rv-verifier/scripts/test-boot.js`、`check-quiz-logic.js`、`render-compare.js`、`check-theme.js` |

---

## 二、交付形态总览

所有核心与附加形态均严格对应仓库内真实代码实现，无概念性占位功能：

| 交付形态 | 定位 | 负责技能 | 真实落地能力 |
| --- | :---: | --- | --- |
| **单科交互复习网站** | **核心默认** | `subject-review-generator` + 生产/质检子技能 | 统一 v3 Soft UI 单文件 HTML + `theme.css` + 审题/打磨报告；本地双击或直接托管至 Cloudflare Pages / Nginx 均可秒开 |
| **多学科复习总集** | 可选附加 | `rv-bundle-export` | 统一 Soft UI 门户站点，自动提取各科真实主题色与考点/题量、实时检索筛选、柔和续读条与 `refresh.ps1` 一键刷新 |
| **自托管跨设备云同步 & `/admin/`** | 可选附加 | `rv-bundle-export`（`sync-server/`） | **需自有服务器才可使用**；零外部依赖 Go 单二进制，同步码无明文存储、304 + Gzip 省流、服务端并发合并与 Soft UI `/admin/` 实时控制台 |
| **原生 Android APK 客户端** | 可选附加 | `rv-apk-packager` | 零 Gradle 零第三方库 WebView 工程，支持纯离线内置（`embedded`）与在线链接壳（`remote` + ETag 304 离线缓存）双模式 |

---

## 三、单科复习网站真实能力（v3 Soft UI）

以下功能全部固化于 [`skills/subject-review-generator/template-kit/`](skills/subject-review-generator/template-kit/)：

- **高可读知识卡与专业矢量渲染**
  - **掌握度三档分级**：严格统一 `掌握 / 熟悉 / 了解`，支持关键词实时高亮检索、章节筛选与收藏夹管理。
  - **7 类原位增强块**：在正文对应位置自动解析渲染 `【对比表】`、`【表格】`、`【树】`、`【流程】`、`【速记】`、`【结构卡】`、`【分期】`。
  - **专业学科图示**：KaTeX 构建期转原生 MathML（免字体文件与外链）、PubChem + ChEBI + RDKit 本地渲染纯透明矢量化学结构式（选择题支持 2×2 结构式选项网格 `.chem-options`）、内置零安装 `schemdraw` 输出纯透明矢量电路图。
- **六类题型、真题置顶与刷题系统**
  - **六类独立题型**：完整覆盖 `single`（单选）、`multi`（多选）、`tf`（判断）、`fill`（填空）、`terminology`（名词解释）、`essay`（简答），与知识点章节 1:1 对应挂载进左侧 CSS Grid 丝滑手风琴目录（折叠箭头仅控展开/收起，不误跳转）。
  - **历年真题规范**：真题细分归入对应章节，在各章各题型内置顶排序并在题号前单处标注 `【真题】`，同时保留独立聚合入口。
  - **已做题视觉标记**：作答或跨端同步后，题卡右下角即时浮现 45° 半透明银灰「✓ 已完成」缎面角标（日夜双色适配、`overflow: clip` 无溢出、`pointer-events: none` 不遮挡点击）。
  - **Soft UI 刷题弹窗与错题本**：按章节多选、范围（全部/真题/未做/错题/收藏）、题型与题量自由组卷，支持「即时解析 / 模拟测验」双模式，错题自动沉淀并支持一键重刷。
- **双端独立进度记忆与大题库性能优化**
  - **三路隔离进度记忆**：知识卡列表（`rvpos:`）、知识卡详情（`rvposd:`）与习题视图彼此独立保存，切换「知识点 ↔ 题目」不串位、不清空；未浏览过的章节或卡片默认从顶部打开，已读卡片精准复原位置。
  - **跨设备卡片优先定位**：恢复进度时优先锚定目标卡片 ID（当前知识卡或最近作答题）并钳制在可视区域内，避免把桌面多列滚动像素硬套给手机单列。
  - **零抽动懒渲染**：大体积知识列表启用 `.concept-slot` 占位懒挂载，题库采用分批 `IntersectionObserver` 渐进渲染，滚动容器配置 `overflow-anchor: none` 消除回拉抽动。
- **学科专属互动实验室（`window.RV_KIT`）**
  - 支持通过 `RV_KIT.registerTab(...)` 在左侧栏挂载学科定制互动实验台，或通过 `RV_KIT.registerDetailWidget(...)` 在知识卡详情下挂载联动微交互，统一复用 `06-creative-slots.css` 基类与 `:root` 主题变量。

---

## 四、可选附加能力（按需启用）

> 以下三项均为独立可选附加项，默认单科网页不绑定任何服务端或客户端。使用单科流水线时仅在第 3 步头脑风暴询问一次，按需启用或单独调用对应技能即可。

### 1. 多学科复习总集（`rv-bundle-export`）

将多个单科复习网页整合为统一门户站点（`index.html` + `404.html` + `refresh.ps1` + `刷新目录.bat` + `hub-meta.json` + `data/<学科>/`）：

- 自动扫描提取每门学科的真实主色/强调色、考点数量与题量，配套同源书本 SVG 图标 Favicon。
- 内置学科搜索、状态筛选与柔和「继续上次复习」续读条（支持同步跨设备最近阅读学科）。
- 开启跨设备同步时，顶栏设置按钮呈现三态 Canvas 虹彩丝绸网状波纹提示（未绑定且未点击过 = 红色引导提醒；已绑定同步 = 极光绿柔波；未启用 = 静止零干扰）；纯静态托管时可传 `--no-sync` 隐藏同步入口。

### 2. 自托管跨设备云同步后端 & `/admin/` 管理台（`sync-server/`）

> **前提条件**：此功能需要自有服务器（如轻量应用服务器 / VPS）才能够使用；若无服务器可跳过此项，单科网页与多学科总集在本地或 Cloudflare Pages 等静态平台均可完整运行。

位于 [`skills/rv-bundle-export/sync-server/`](skills/rv-bundle-export/sync-server/)，纯 Go 标准库实现、零第三方依赖、无需数据库：

- **轻量部署与无明文安全**
  - `go build -trimpath -ldflags="-s -w"` 编译为单个 ~6.5 MB 二进制，配合 `review-sync.service` 监听 `127.0.0.1:18095` 并由 Nginx 提供 HTTPS 反代。
  - 同步码（`RV-XXXX-XXXX-XXXX`）在服务端仅以 `SHA-256` 哈希落盘，不存明文同步码；`/admin/` 首次打开弹窗自设密码，以随机盐 + 10 万次 SHA-256 存入 `0600` 权限文件，未鉴权 `/admin/api/*` 严格返回 `401`。
- **零滚动抽动同步与服务端并发合并**
  - **浏览期零打扰**：当前活跃页面仅在操作后防抖上传（含 `keepalive` / `sendBeacon` 离页兜底），**仅在打开或刷新页面时从云端拉取一次**，杜绝滚动或阅读中途被远端回拉抽动。
  - **并发安全合并（`merge_progress.go`）**：64 桶分片槽位锁（`slotLocks`）隔离不同同步码并发写；字段级时间戳合并 `_progress`、`rvpos:`（80 视图 LRU）、`rvposd:`（120 卡片 LRU）与 `rv-last-page`，防止空设备误清空云端记录（附带 `merge_progress_test.go` 单元测试）。
  - **热缓存与省流（`metrics.go`）**：256 槽位内存热缓存 `SlotCache` + Gzip 传输 + `If-None-Match` `304 Not Modified`。
- **Soft UI `/admin/` 监控控制台（`web/admin.html`）**
  - 实时展示 6 项核心 KPI、24 小时 SVG 堆叠趋势图与全站学科复习热度排行。
  - 内置三标签运维区：**同步槽位管理**（搜索/排序/学科拆解明细弹窗/踢线/删槽）、**实时 SSE 事件流**（类型筛选与脱敏 IP）、**系统维护工具箱**（Go 运行时内存监控、流式 `.tar.gz` 数据备份导出并强制排除密码文件、清理空槽位与手动 GC）。

```bash
# 运行 Go 合并逻辑单元测试
cd skills/rv-bundle-export/sync-server && go test -v ./...

# 编译瘦身二进制用于服务器部署
go build -trimpath -ldflags="-s -w" -o /opt/review-sync/review-sync .
```

### 3. 原生 Android APK 客户端（`rv-apk-packager`）

位于 [`skills/rv-apk-packager/`](skills/rv-apk-packager/)，不依赖 Gradle 与任何第三方库，仅需 JDK + Android SDK 即可编译出约 128 KB 的轻量原生 WebView 客户端：

- **`embedded`（纯离线内置模式）**：将单科网页或完整多学科总集直接打包进 `assets/`，零服务器、断网即用。
- **`remote`（在线链接壳模式）**：内置原生加载页、分文件锁并发离线缓存引擎、ETag 304 增量校验，并通过 `RVApp/<ver> RVCode/<code>` UA 配合 `version.json` 触发客户端更新（普通手机浏览器访问时自动放行，不误弹更新框）。
- **原生级细节**：内置同源 Soft UI 底部工具面板与「轻点切日夜 · 长按开工具面板」引导胶囊、`Circular Reveal` 涟漪幕布配合预缓存 `night.css` 齐帧切换日夜模式、沉浸挖孔屏色条，以及逐层收起弹窗/侧栏并精准回退总集首页的稳定返回栈。

---

## 五、快速上手

### 1. 安装（零第三方技能依赖）

适用于支持 `SKILL.md` 规范的 AI Agent（Claude Code、Antigravity、Cursor、Codex 等）：

```bash
git clone https://github.com/djyandlb/subject-review-generator.git
cd subject-review-generator

# 安装到目标技能目录（省略参数默认 ~/.claude/skills）
bash install.sh ~/.claude/skills
```

`install.sh` 自动完成：
1. 建立共享锚点 `review-page-skill/`（86 条护栏文档 `docs/` 与空壳模板 `samples/`）
2. 安装 `skills/` 下全部 **13 个核心技能**（全部自包含，**无任何第三方外部技能依赖**）
3. 自检 Node.js、内置 KaTeX、内置零安装 Schemdraw，并为 Windows x64 / Python 3.13 离线安装内置 RDKit wheel（其余平台执行 `pip install rdkit` 即可）；按需提示可选的 Go / JDK 环境

### 2. 一句话触发

```text
# ① 核心：生成高准确度单科复习网站
/subject-review-generator 资料在 E:\药理学资料，学科是 药理学

# ② 可选附加：整合多学科复习总集（按需附带自托管 Go 云同步后端）
/rv-bundle-export 把 E:\2026-大三上复习资料 下的学科整合成复习总集

# ③ 可选附加：打包原生 Android APK（embedded 纯离线 或 remote 在线壳）
/rv-apk-packager 把 E:\复习总集 打包成在线链接壳 APK，地址 https://review.example.com/
```

**极简协作节奏**：生成单科网页时，Agent 开场直接提取并校验建模，仅在通读 `data.json` 后的**第 3 步头脑风暴**停下与你确认一次（互动组件、配色风格，以及是否附加云同步后端 / Android APK），确认后全程自动跑完精修、出图、出题、双源审题、四道脚本验收与体验打磨。

### 3. 单科标准交付产物（`<工作目录>/<学科名>/`）

- `index.html`：单文件交互式复习网页（可直接本地打开，也可直接上传 Cloudflare Pages / Nginx）
- `theme.css`：学科专属配色变量覆写表
- `answer-audit.md`：全题库原文 + 外部双源答案核对明细与统计报告
- `polish-report.md`：真实学习视角体验打磨与回归验收报告

---

## 六、架构与维护

### 1. 13 个核心技能分工

| 分组 | 技能 | 核心职责 |
| --- | --- | --- |
| **主编排与基座** | `subject-review-generator` | 14 步流水线总控、`template-kit/` 源码、`build-from-kit.js` / `fill-template.js`、护栏体系与内置渲染运行时 |
| **提取与建模** | `rv-doc-extractor` | PDF / Word / PPT / MD / TXT 多格式提取、清洗与 `check-extraction.js` 完整性机器校验 |
| | `rv-data-builder` | 知识点分类建模、三档掌握度、章节编号、题目标签与公式候选扫描 |
| | `rv-content-refiner` | 正文微结构化、7 类原位增强块、PubChem+ChEBI+RDKit 化学式与 Schemdraw 电路图出图 |
| **题库、构建与验收** | `rv-quiz-designer` | `isKey` 100% 覆盖六类题型出题、去重、选项均衡、章节对齐与解析质检 |
| | `rv-answer-verifier` | 逐题原文 + 外部双源核对纠错，输出 `answer-audit.md` |
| | `rv-builder` | 编写学科 `theme.css`、执行 `patch-enhance.js` 增强、开发 `window.RV_KIT` 互动组件 |
| | `rv-verifier` | 两阶段无豁免机器验收（阶段①数据闭环 + 阶段②四道脚本全量验证） |
| | `rv-polisher` | 真实学习者视角排查排版、动效、移动端边界与 Bug，回归输出 `polish-report.md` |
| **可选附加与维护** | `rv-bundle-export` | 多学科总集整合（`build-hub.js`）与自托管 Go 跨设备云同步后端 + `/admin/` |
| | `rv-apk-packager` | 无 Gradle 原生 Android APK（离线内置 / 在线链接壳双模式）构建与升版 |
| | `rv-updater` | 源资料增删后的增量更新与已生成网页二次定制 |
| | `rv-module-developer` | 公共交互模块审查入库（`check-module.js` / `manifest.json`）与扩展组件规范 |

### 2. 14 步刚性流水线

| 步骤 | 执行工位 | 核心产物与闸门 |
| :---: | --- | --- |
| **0–1** | 读护栏 + 初始化 | 通读 `GUARDRAILS.md`（`#1–#86`），建目录并预置 v3 空壳模板副本 |
| **2** | `rv-doc-extractor` + `rv-data-builder` | 提取清洗 → 建模 → `check-extraction` / `check-categories` / `check-formulas` 全 PASS |
| **3** | **头脑风暴（唯一停顿点）** | 一次确认：互动组件、学科配色、是否启用自托管云同步后端 / Android APK |
| **4** | `rv-content-refiner` | 正文微结构化 + 7 类增强块 + PubChem/ChEBI/RDKit 化学式 & Schemdraw 电路图 |
| **5** | `rv-quiz-designer` | `isKey` 全覆盖六类题型、归章、真题打标 + `dedup` / `balance-options` / `check-explanation` |
| **6** | `rv-answer-verifier` | 全题库双源答案复核 → `answer-audit.md`（0 漏网） |
| **7** | `rv-verifier` 阶段① | 数据契约、增强标记与公式/图示占位符闭环验收 |
| **8–9** | `rv-builder` + `fill-template.js` | 生成 `theme.css` → `patch-enhance.js` → 可选 `RV_KIT` 组件 → 打包 `<学科名>/index.html` |
| **10** | `rv-verifier` 阶段② | 无豁免跑通 `test-boot`、`check-quiz-logic`、`render-compare`、`check-theme` |
| **11** | `rv-polisher` | 真实视角打磨排版/交互/移动端边界 + 回归全 PASS → `polish-report.md` |
| **12** | `rv-bundle-export` / `rv-apk-packager` | （可选）整合多学科总集 / 部署云同步与 `/admin/` / 打包 Android APK |
| **13** | 演进沉淀 | 通用新坑顺延记入 `GUARDRAILS.md` 与 `EVOLUTION.md` |

### 3. 常用开发维护命令

```bash
# 修改 template-kit/ 后重建基础空壳模板
node skills/subject-review-generator/scripts/build-from-kit.js --out-template

# 给模板副本注入主题与模块增强
node skills/rv-builder/scripts/patch-enhance.js \
  <工作目录>/data/sample/基础模板-复习页-v3.html \
  --theme <工作目录>/<学科名>/theme.css \
  --modules "rv-core,favorites,comparison"

# 填充数据产出单文件复习网页（有扩展组件时加 --creative）
node skills/subject-review-generator/scripts/fill-template.js \
  <工作目录>/data/sample/基础模板-复习页-v3.html \
  <工作目录>/data/processed/data.json \
  <工作目录>/<学科名>/index.html \
  [--creative <工作目录>/data/temporary/creative]

# 整合多学科复习总集（不需要云同步弹窗时加 --no-sync）
node skills/rv-bundle-export/scripts/build-hub.js \
  --out <总集目录> --title "<标题>" --parent <父目录>

# 生成原生 Android APK 工程（--mode embedded | remote）
node skills/rv-apk-packager/scripts/scaffold-apk.js \
  --mode remote --source <总集目录> --out <apkbuild> \
  --app-name "<应用名>" --package "<包名>" \
  --version "1.0.0" --code 1 --home-url "https://review.example.com/"
```

### 4. 仓库目录结构

```text
subject-review-generator/
├── LICENSE                                     # MIT 开源许可证
├── README.md
├── install.sh                                  # 一键安装与运行时自检脚本（零外部技能依赖）
├── scripts/
│   └── net-probe.sh                            # 网络连通探测脚本
└── skills/                                     # 13 个自包含核心技能
    ├── subject-review-generator/               # 主编排（template-kit / scripts / docs / modules / samples / vendor）
    ├── rv-doc-extractor/                       # 多格式资料提取清洗与完整性校验
    ├── rv-data-builder/                        # 知识点与题库建模及多项数据闸门
    ├── rv-content-refiner/                     # 正文微结构化、RDKit 化学式与 Schemdraw 电路图
    ├── rv-quiz-designer/                       # 六类题型出题、去重与选项均衡
    ├── rv-answer-verifier/                     # 双源答案审查
    ├── rv-builder/                             # 主题配色、增强补丁与 RV_KIT 组件开发
    ├── rv-verifier/                            # 两阶段无豁免机器验收脚本
    ├── rv-polisher/                            # 体验打磨与回归验收
    ├── rv-module-developer/                    # 通用模块审查入库（manifest.json）
    ├── rv-bundle-export/                       # 多学科总集整合（hub-kit）+ Go 云同步后端（sync-server/）
    ├── rv-apk-packager/                        # 原生 Android APK 打包器（apk-kit / night.css / pos-memory.js）
    └── rv-updater/                             # 增量更新与二次定制
```

### 5. 延伸文档

- [`GUARDRAILS.md`](skills/subject-review-generator/docs/GUARDRAILS.md)：86 条永久编号工程护栏（`#1–#86`）与扩展组件范式
- [`EVOLUTION.md`](skills/subject-review-generator/docs/EVOLUTION.md)：架构演进与实战踩坑记录
- [`DEPENDENCIES.md`](skills/subject-review-generator/docs/DEPENDENCIES.md)：内置运行时依赖（KaTeX / RDKit / Schemdraw）清单与自检说明
- [`DISCLAIMER.md`](skills/subject-review-generator/docs/DISCLAIMER.md)：法律责任、高风险领域、版权、自托管同步与 APK 使用边界声明
- [`LICENSE`](LICENSE)：MIT 开源许可证（第三方内置依赖许可详见 `DEPENDENCIES.md` 与 `DISCLAIMER.md`）
