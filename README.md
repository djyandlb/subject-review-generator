<div align="center">

# subject-review-generator

**将任意学科资料（PDF / Word / PPT / MD / TXT）转化为离线单文件交互复习网页的 AI Agent 技能家族**

[![在线样品预览](https://img.shields.io/badge/%E5%9C%A8%E7%BA%BF%E6%A0%B7%E5%93%81%E9%A2%84%E8%A7%88-subject--review--demo.pages.dev-0F2744?style=for-the-badge&logo=cloudflarepages&logoColor=white)](https://subject-review-demo.pages.dev/)
[![核心技能](https://img.shields.io/badge/Core_Skills-13-0E7490?style=for-the-badge)](#四13-个核心技能与-14-步流水线)
[![刚性流水线](https://img.shields.io/badge/Pipeline-14_Steps-0F766E?style=for-the-badge)](#2-14-步刚性流水线)

<sub>收录 7 门真实学科成品（药理学 · 药物化学结构式 · 基因工程等）可直接试玩 · 样品站为纯静态演示，「安卓下载」与「跨设备同步码」仅作前端模拟展示</sub>

</div>

<br/>

| 交付形态 | 定位 | 负责技能 | 一句话亮点 |
| --- | :---: | --- | --- |
| **单科离线复习网页** | 核心默认 | `subject-review-generator` + 生产/质检子技能 | 双击即开单文件 HTML，覆盖知识点微结构、矢量公式/化学式/电路图、六类题型与真题置顶、已完成角标、双端刷题与独立进度记忆 |
| **多学科复习总集 & 打印导出** | 可选附加 | `rv-bundle-export` | 同源 Soft UI 总集站点，自动提取各科真实主题色、柔和续读条、`refresh.ps1` 一键刷新与错题/知识清单打印 |
| **跨设备云同步后端 & `/admin/`** | 可选附加 | `rv-bundle-export`（`sync-server/`） | 零外部依赖 Go 单二进制（~6.5 MB），同步码零明文、Gzip + 304 省流、服务端并发合并、全功能 Soft UI `/admin/` 监控控制台 |
| **原生 Android APK 客户端** | 可选附加 | `rv-apk-packager` | 零 Gradle 零第三方库 WebView 工程，纯离线内置 / 在线链接壳双模式，同源日夜涟漪换肤与软 UI 工具面板 |

---

## 一、快速开始

### 1. 安装

适用于支持 `SKILL.md` 规范的 AI Agent（Claude Code、Antigravity、Cursor、Codex 等）：

```bash
git clone https://github.com/djyandlb/subject-review-generator.git
cd subject-review-generator

# 安装到指定技能目录（省略参数默认 ~/.claude/skills）
bash install.sh ~/.claude/skills
```

`install.sh` 自动完成：
1. 建立共享锚点 `review-page-skill/`（护栏文档 `docs/` 与基础模板 `samples/`）
2. 安装 `skills/` 下全部 **13 个核心技能** 与 `vendor/` 下 **8 个配套技能**
3. 检测 Node.js、KaTeX、Schemdraw，并自动配置内置离线 RDKit（Windows x64 / Python 3.13 免联网）
4. 检测可选依赖：Go（构建跨端云同步后端时需要）、JDK + Android SDK（打包 Android APK 时需要）

### 2. 一句话触发

```text
# ① 核心：生成单科离线复习网页
/subject-review-generator 资料在 E:\药理学资料，学科是 药理学

# ② 附加：整合多学科复习总集（按需附带 Go 云同步后端）
/rv-bundle-export 把 E:\2026-大三上复习资料 下的学科整合成复习总集

# ③ 附加：打包原生 Android APK（纯离线 embedded 或 在线链接壳 remote）
/rv-apk-packager 把 E:\复习总集 打包成在线链接壳 APK，地址 https://review.example.com/
```

**极简协作节奏**：生成单科网页时，Agent 开场直接提取建模，仅在 `data.json` 通读完成后的**第 3 步头脑风暴**停下与你确认一次（学科互动组件、配色风格、以及是否启用云同步后端 / Android APK 等附加项），随后全自动跑完出图、出题、双源审题、四道脚本验收与体验打磨。

### 3. 单科交付产物（生成于 `<工作目录>/<学科名>/`）

- `index.html`：单文件离线交互复习网页
- `theme.css`：学科主题配色变量覆写文件
- `answer-audit.md`：全题库原文 + 外部双源答案审查报告
- `polish-report.md`：体验打磨与回归验收报告

---

## 二、核心能力：单科离线复习网页（v3 Soft UI）

- **结构化知识卡与专业矢量出图**
  - 大段原文自动重构为「精炼概述 + 小节短项」微结构，原位穿插对比表、表格、分类树、流程图、速记卡、结构卡与分期块。
  - **数学公式**：内联 KaTeX MathML，完全离线免加载字体。
  - **化学结构式**：PubChem + ChEBI 双源校验 + RDKit 本地渲染纯透明 SVG（含 2×2 结构式选择题选项网格与夜间反相适配）。
  - **电路图**：内置零安装 Schemdraw 输出纯透明矢量 SVG。
- **六类题型、真题置顶与刷题体验**
  - 完整覆盖**选择题 / 多选题 / 判断题 / 填空题 / 名词解释 / 简答题**，按知识点章节 1:1 对应归类到左侧 CSS Grid 丝滑手风琴目录（箭头仅控折叠不跳转）。
  - **历年真题规范**：真题细分归章，在每章每题型内自动置顶并在题号前单处标注 `【真题】`，同时保留「⭐ 历年真题」聚合入口。
  - **已做题视觉标记**：做完题目或跨端同步后，题卡右下角即时浮现 **45° 半透明银灰缎面双滚边「✓ 已完成」角标**（日夜双色适配、`overflow: clip` 零外溢、`pointer-events: none` 不挡交互）。
  - **Soft UI 刷题模式与错题本**：支持章节多选、题目范围（全部/真题/未做/错题/收藏）、题型筛选、自定义题量及「即时解析 / 模拟测验」双模式，错题自动收录并支持一键重刷。
- **独立进度记忆与顺滑渲染**
  - **三维度独立记忆**：知识卡列表（按视图键）、知识卡详情（按卡片 ID + 滚动比例）、习题列表（按章节/题型视图 + 懒加载批次数）彼此隔离保存，切换「知识点 ↔ 题目」互不清空、互不串位；打开从未看过的章节/卡片自动归零顶部，切回已读卡片精准复原。
  - **跨屏卡片优先定位**：桌面多列与手机单列高度差异巨大，恢复进度时以「目标卡片 ID（选中知识卡 / 刚作答题）」最高优先级定位并强制钳制在可视区域内，避免把桌面像素硬套给手机。
  - **流畅大题库与零抽动滚动**：知识点 > 40 张自动启用 `.concept-slot` 占位懒挂载，题库采用 25 题分批 `IntersectionObserver` 按需加载；容器启用 `overflow-anchor: none`，消除回滚跳动与抽动。

---

## 三、可选附加能力（按需启用）

> 以下三项均为**独立可选附加模块**，默认单科网页不强绑定任何服务端或客户端；需要时在第 3 步头脑风暴确认或单独调用对应技能即可启用。

### 附加 1：多学科复习总集与打印导出（`rv-bundle-export`）

将多个单科复习网页整合为统一的复习门户站点（`index.html` + `404.html` + `refresh.ps1` + `hub-meta.json` + `data/<学科>/`）：

- **同源 Soft UI 门户**：沿用复习页视觉基因，自动解析每门学科真实主色/强调色与知识点/题量统计，配套同源书本 SVG 图标 Favicon。
- **便捷学习入口**：支持学科实时检索、状态筛选、柔和「继续上次复习」续读条（精确同步跨设备最近打开学科）、以及 `refresh.ps1` / `刷新目录.bat` 一键重扫更新。
- **同步状态动效**：右上角设置按钮内置三态 60fps Retina Canvas 虹彩丝绸网状波纹提示（未绑定且未点击过 = 红色引导提醒；已绑定同步 = 极光绿柔波；未启用 = 静止零干扰）。
- **打印与导出**：支持导出各科错题本与必背知识点清单用于纸质复习。

### 附加 2：自托管跨设备云同步服务器 & `/admin/` 管理台（`sync-server/`）

> **前提条件**：此功能需要自有服务器（如轻量应用服务器 / VPS）才能够使用；若无服务器可跳过此项，单科网页与多学科总集依然完全离线可用。

位于 [`skills/rv-bundle-export/sync-server/`](skills/rv-bundle-export/sync-server/)，仅需标准库编译即可独立运行的超轻量 Go 服务端（无数据库、无第三方依赖）：

- **极简部署与安全设计**
  - 单文件 Go 二进制（`go build -trimpath -ldflags="-s -w"` 约 **6.5 MB**，常驻内存 **< 10 MB**），以 `systemd` 托管监听 `127.0.0.1:18095`，前置 Nginx 负责 HTTPS。
  - **零明文隐私**：12 位跨设备同步码（如 `RV-XXXX-XXXX-XXXX`）在服务端仅存 `SHA-256` 哈希路径，不落盘明文同步码；`/admin/` 首次访问通过弹窗自设密码，以随机盐 + 10 万次 SHA-256 存入 `0600` 权限文件，未鉴权 `/admin/api/*` 严格返回 `401`。
- **高效同步与并发合并机制**
  - **写策略（零滚动抽动）**：正在浏览的学科页**仅单向上传**（操作防抖 + `keepalive`/`sendBeacon` 离页兜底），**仅在打开或刷新页面时执行一次云端下载**，彻底避免使用中途被远端拉回旧位置或重绘闪屏。
  - **服务端并发合并（`merge_progress.go`）**：64 桶分片槽位锁（`slotLocks`）避免不同用户互相阻塞；写入前按字段级时间戳自动合并 `_progress`、`rvpos:`（上限 80 视图 LRU）、`rvposd:`（上限 120 卡片 LRU）与 `rv-last-page`，防止新设备空包清空云端进度或旧页签反杀新选中卡片。
  - **省流与热缓存（`metrics.go`）**：256 槽位内存热缓存 `SlotCache` + Gzip 传输 + `If-None-Match` `304 Not Modified` 零流量协商。
- **Soft UI `/admin/` 实时监控控制台（`web/admin.html`）**
  - 6 项核心 KPI（在线连接、同步槽位、收藏/错题/已刷总量、带宽节省率、缓存命中率、P95 延迟）+ 24 小时交互式 SVG 堆叠趋势图 + 全站学科复习热度排行。
  - 三标签管理工作区：**同步槽位管理**（搜索/排序/学科拆解明细弹窗/踢线/删槽）、**实时 SSE 活动事件流**（按类型筛选、脱敏 IP）、**系统运行与维护工具箱**（Go 运行时内存监控、一键流式导出 `.tar.gz` 数据备份且强制排除 `admin_password`、空槽位清理、手动 GC 与清空日志）。

```bash
# 本地运行 Go 单元测试
cd skills/rv-bundle-export/sync-server && go test -v ./...

# 服务器编译瘦身二进制并配合 systemd 运行
go build -trimpath -ldflags="-s -w" -o /opt/review-sync/review-sync .
```

> Nginx 反向代理需为 `/api/sync/events` 与 `/admin/api/events` 配置 `proxy_buffering off; proxy_read_timeout 3600s; add_header X-Accel-Buffering no always;`，完整配置见 [`skills/rv-bundle-export/SKILL.md`](skills/rv-bundle-export/SKILL.md)。

### 附加 3：原生 Android APK 客户端（`rv-apk-packager`）

位于 [`skills/rv-apk-packager/`](skills/rv-apk-packager/)，不依赖 Gradle 与任何第三方库，仅用 JDK + Android SDK 即可编译出约 **128 KB** 的轻量原生 WebView 客户端：

- **双运行模式**
  - **`embedded`（纯离线内置）**：将单科网页或完整多学科总集直接打入 APK `assets/`，零服务器、彻底断网可用。
  - **`remote`（在线链接壳）**：内置原生加载页、3 线程并发分文件锁缓存、ETag 304 增量同步，并支持通过 `version.json` 与 `RVApp/<ver> RVCode/<code>` UA 触发强制/可选版本更新（普通手机浏览器自动放行，不误弹 APK 更新框）。
- **原生级交互细节**
  - 彻底摒弃原生 `AlertDialog` / `Toast`，内置同源 Soft UI 底部工具面板与「轻点切日夜 · 长按开工具面板」引导胶囊。
  - **齐帧日夜换肤**：`Circular Reveal` 涟漪幕布同步切换预缓存 `night.css` 与原生沉浸式挖孔屏顶部色条，消除日夜切换时差。
  - **稳定导航栈**：冷启动固定停靠复习总集首页；物理返回键逐层关闭弹窗/详情/侧栏/搜索后精准返回总集首页，仅在总集首页触发双击退出。

---

## 四、13 个核心技能与 14 步流水线

### 1. 技能分工

| 分组 | 技能 | 核心职责 |
| --- | --- | --- |
| **主编排与基座** | `subject-review-generator` | 14 步流水线总控、`template-kit/` 源码、`build-from-kit.js` / `fill-template.js`、公式渲染器与护栏体系 |
| **内容提取与精修** | `rv-doc-extractor` | PDF / Word / PPT / MD / TXT 多格式解析、清洗与提取完整性机器校验 |
| | `rv-data-builder` | 知识点分类建模、三档掌握度、章节拉通编号、题目标签与公式扫描 |
| | `rv-content-refiner` | 正文微结构化、原位增强块、PubChem+ChEBI+RDKit 化学式与 Schemdraw 电路图出图 |
| **题库、构建与质检** | `rv-quiz-designer` | `isKey` 全覆盖六类题型出题、选项均衡、章节 1:1 对齐与解析质检 |
| | `rv-answer-verifier` | 原文 + 外部双源逐题核对，纠错并产出 `answer-audit.md` |
| | `rv-builder` | 生成学科 `theme.css`、注入模块增强、开发 `window.RV_KIT` 互动组件 |
| | `rv-verifier` | 两阶段零豁免验收（`data.json` 闭环 + `test-boot` / `check-quiz-logic` / `render-compare` / `check-theme`） |
| | `rv-polisher` | 真实学习者视角排查排版、动效、交互与边界 Bug，回归输出 `polish-report.md` |
| **可选附加与维护** | `rv-bundle-export` | 多学科总集整合、打印导出、Go 跨设备云同步后端与 `/admin/` 控制台 |
| | `rv-apk-packager` | 无 Gradle 原生 Android APK（离线/在线壳双模式）打包与升版 |
| | `rv-updater` | 资料增删后的增量更新与已生成网页二次定制 |
| | `rv-module-developer` | 公共交互模块审查入库（`manifest.json`）与学科扩展组件规范 |

### 2. 14 步刚性流水线

| 步骤 | 阶段 | 执行工位 | 关键闸门与产物 |
| :---: | --- | --- | --- |
| **0** | 准备 | 读护栏 | 通读 `GUARDRAILS.md`（`#1–#86` + `P1–P3`）明确红线 |
| **1** | 准备 | 初始化 | 建立 `data/{raw,processed,sample,temporary}` 与 `<学科名>/`，预置 v3 模板副本 |
| **2** | 建模 | `rv-doc-extractor` + `rv-data-builder` | 提取清洗 → 建模 → `check-extraction` / `check-categories` / `check-formulas` 全 PASS |
| **3** | **确认点** | **头脑风暴（必停）** | 一次性确认：互动组件、配色风格、**是否启用云同步后端 / Android APK（及模式与地址）** |
| **4** | 精修 | `rv-content-refiner` | 正文微结构化 + 原位增强块 + RDKit 化学式 / Schemdraw 电路图矢量出图 |
| **5** | 题库 | `rv-quiz-designer` | `isKey` 100% 覆盖出六类题型、归章细分、真题标记与选项分布均衡 |
| **6** | 审题 | `rv-answer-verifier` | 逐题原文 + 外部双源复核，输出 `answer-audit.md` |
| **7** | 质检 ① | `rv-verifier` | 校验 `data.json` 完整性、必背覆盖与公式闭环 |
| **8** | 构建 | `rv-builder` | 编写 `theme.css` → `patch-enhance.js` 增强 → 按需开发 `window.RV_KIT` 组件 |
| **9** | 出页 | `fill-template.js` | 展开公式与 SVG 并打包产出单文件 `<学科名>/index.html` |
| **10** | 质检 ② | `rv-verifier` | 无豁免跑通启动、判分、模板完整性与主题对比度四道验收脚本 |
| **11** | 打磨 | `rv-polisher` | 真实视角排查修复排版/交互/跨端细节，回归输出 `polish-report.md` |
| **12** | **延伸（可选）** | `rv-bundle-export` + `rv-apk-packager` | 按需整合多学科总集 / 部署云同步与 `/admin/` / 打包 Android APK / 打印导出 |
| **13** | 沉淀 | 演进记录 | 通用新坑与组件范式顺延沉淀至 `GUARDRAILS.md` / `EVOLUTION.md` |

---

## 五、开发者维护与扩展

### 1. 常用构建命令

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

### 2. `window.RV_KIT` 学科扩展组件接口

学科定制互动组件放置在 `<工作目录>/data/temporary/creative/*.js`，直接复用 `06-creative-slots.css` 统一基类（`.rv-lab-card`、`.rv-slider-row`、`.rv-chip-group`、`.rv-svg-stage`、`.rv-table` 等）与主题 `:root` 变量：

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
    render(container, kit) { /* 使用 .rv-lab-card 等统一基类渲染 */ },
    onMount(container, kit) { /* 绑定交互，可调用 kit.openConcept(id) */ }
  });
})();
```

### 3. 持续沉淀文档

- [`GUARDRAILS.md`](skills/subject-review-generator/docs/GUARDRAILS.md)：永久编号护栏清单（当前 `#1–#86` + 组件范式 `P1–P3`），只顺延追加。
- [`EVOLUTION.md`](skills/subject-review-generator/docs/EVOLUTION.md)：重大架构演进与真机踩坑复盘档案。
- [`manifest.json`](skills/subject-review-generator/modules/manifest.json)：跨学科可复用模块注册表。

---

## 六、仓库目录结构

```text
subject-review-generator/
├── README.md
├── install.sh                                  # 一键安装与环境依赖自检脚本
├── scripts/
│   └── net-probe.sh                            # 网络连通探测工具
├── skills/                                     # 13 个核心技能
│   ├── subject-review-generator/               # 主编排（template-kit / scripts / docs / modules / samples / vendor）
│   ├── rv-doc-extractor/                       # 多格式资料提取清洗
│   ├── rv-data-builder/                        # 知识点与题库数据建模
│   ├── rv-content-refiner/                     # 正文微结构化、化学式与电路图出图
│   ├── rv-quiz-designer/                       # 六类题型出题与解析质检
│   ├── rv-answer-verifier/                     # 双源答案审查
│   ├── rv-builder/                             # 主题变量与 RV_KIT 组件构建
│   ├── rv-verifier/                            # 两阶段全量质检验收
│   ├── rv-polisher/                            # 最终体验打磨与回归
│   ├── rv-module-developer/                    # 通用模块沉淀入库
│   ├── rv-bundle-export/                       # 多学科总集整合、打印导出与跨端同步后端
│   │   ├── hub-kit/                            # 总集 Soft UI 模板（index.html.tmpl / 404.html / refresh.ps1）
│   │   ├── scripts/build-hub.js                # 总集站点生成器
│   │   └── sync-server/                        # 零依赖 Go 跨设备同步服务端 + Soft UI /admin/
│   │       ├── main.go                         # 同步 API、分片槽位锁、SSE 广播与健康检查
│   │       ├── merge_progress.go               # 字段级并发快照合并与 LRU 裁剪（含 *_test.go）
│   │       ├── metrics.go                      # 256 槽位热缓存、24h 趋势与实时活动流水
│   │       ├── auth.go                         # 首次弹窗设密与无明文加盐哈希鉴权
│   │       ├── admin_web.go                    # /admin/ 管理接口、备份导出与维护工具
│   │       ├── web/admin.html                  # 同源 Soft UI 实时监控控制台
│   │       └── review-sync.service             # systemd 服务单元模板
│   ├── rv-apk-packager/                        # 原生 Android APK 打包器（含 apk-kit/、night.css、pos-memory.js）
│   └── rv-updater/                             # 增量更新与二次定制
└── vendor/                                     # 8 个配套外部技能
    ├── barry-liu-888-requirement-translator/
    ├── code-review/
    ├── doc-writer/
    ├── recheck/
    ├── research/
    ├── superpowers-systematic-debugging/
    ├── superpowers-writing-plans/
    └── ui-ux-pro-max/
```
