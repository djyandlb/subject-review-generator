# 学科复习网页生成器 · Subject Review Generator

把任意学科资料（PDF / Word / PPT / Markdown / 纯文本）转化为一个**双击即开的单文件离线复习网页（`index.html`）**——零部署、零 CDN、零外链字体、断网可用。

面向 Claude Code、Antigravity、DeepSeek 等支持 Skill 机制的 AI Agent，包含 **1 个主编排技能 + 11 个工位子技能 + 模块化 `template-kit/` 模板结构件 + 19 个可插拔页面模块 + 8 道自动化校验关卡**。

> ### 🔗 [在线样品：病理学 · 期末复习](https://subject-review-demo.pages.dev)
>
> 725 张概念卡 / 328 张必背 / 21 章 / 六类题型，知识卡、速览增强、测验、错题本、鉴别挑战全部可交互。

```text
资料文件夹  →  /subject-review-generator  →  单文件 index.html（含内联 MathML 公式与矢量化学结构式）
```

---

## 一、设计哲学：四条硬底线 + 统一观感下的创意扩展

整个家族采用「**数据底座严密兜底，模板视觉高度统一，创意在插槽上自由生长**」的双轨架构：

### 四条不可妥协的硬底线

| 底线 | 含义 | 保障机制 |
|---|---|---|
| **单文件离线** | 最终产物只有单一 `index.html`，发给任何人双击即开 | 公式构建期转浏览器原生 MathML；化学结构式内联矢量 SVG；KaTeX 与 RDKit 离线打包进 `vendor/` |
| **考点不删** | 结构化是「重组」不是「精简」，绝不遗漏核心考点 | 概念卡数量由资料密度自然裁定；`check-extraction.js` 拦截提取静默截断 |
| **科学零幻觉** | 每道题、每个公式、每张化学图均可追溯权威来源 | 答案必经双源核对产出 `answer-audit.md`；化学结构式走 PubChem 定案 + ChEBI 否决 + RDKit 四级校验 |
| **交互零报错** | 判分准确、错题本可靠、对比度达标（≥4.5:1）、移动端可用 | `test-boot.js`（含创意 Tab 自动冒烟）与 `check-quiz-logic.js` 把关 |

### 双轨构建路线（基于 `template-kit/`）

不再用僵硬的规则禁锢创造力，也不放任 Agent 从零乱画把页面风格做散——**所有路线共享同一套 Soft UI 视觉基因、知识卡、掌握度三档竖线与六类题型**：

- **路线 A · 稳健兜底（Fallback）**：直接由 `template-kit/` + `theme.css` + `data.json` 拼装经典三栏 Soft UI 复习页。适合超厚教材求稳、赶时间，或作为随时回退的高下限安全网。
- **路线 B · 原模板创意扩展（Creative Kit，推荐）**：**不从头重造网页**，直接复用 `template-kit/` 的全部样式 Token、知识卡与题库引擎，仅通过原生 `window.RV_KIT` 扩展 API 在原页面内新增学科专属互动 Tab（如实时公式曲线图、抑制剂对比盲测台、历史时间轴、病例推理台）与知识卡详情微交互挂件。

---

## 二、模块化模板结构件（`template-kit/`）与一键构建

原有的单文件大模板已彻底拆分为结构清晰的 `skills/subject-review-generator/template-kit/` 目录（同时可随时一键编译回空壳 `samples/基础模板-复习页-v3.html`）：

```text
template-kit/
├── KIT-README.md                      # 给 Agent 看的结构件地图与 RV_KIT 创意接入速查
├── partials/shell.html                # 三栏壳体 + 侧栏互动实验室入口 + 创意槽位
├── styles/
│   ├── 01-tokens.css                  # Soft UI 色板 / --elev-* / --space-* / 13 个 --cmp-* Token
│   ├── 02-layout-shell.css            # 顶栏、搜索伸缩、三栏 Grid、侧栏章节树
│   ├── 03-cards-mastery.css           # 知识卡网格、掌握度三档竖线与筛选轨、详情面板
│   ├── 04-quiz-modal-responsive.css   # 六类题型、错题本、刷题弹窗、移动端断点
│   ├── 05-enhancements-formulas.css   # 对比表/树/流程/速记卡 + MathML/SVG 排版治理
│   └── 06-creative-slots.css          # 与 Soft UI 同源的创意组件样式基类（.rv-lab-card 等）
└── scripts/
    ├── 01-data-state.js               # 数据占位、学科隔离 STORAGE_* 与 state
    ├── 02-dom-data-storage.js         # DOM 缓存、收藏/错题/进度持久化
    ├── 03-search-filter.js            # 搜索、模糊匹配、掌握度筛选
    ├── 04-render-sidebar.js           # 章节树、题型列表与互动实验室 Tab 导航
    ├── 05-render-main.js              # 知识卡流、六类题型视图与创意 Tab 路由
    ├── 06-render-detail.js            # 详情面板（全六类相关题跳转 + 创意 Detail Widget 挂载）
    ├── 07-quiz-modal.js               # 六类题型刷题弹窗与判分
    ├── 08-events-boot.js              # 事件监听、全局快捷键与初始化
    └── 09-creative-kit.js             # window.RV_KIT 创意插槽运行时
```

### 创意插件示例（零侵入接入原页面）

```js
// 放到 xxx/data/temporary/creative/01-kinetics-lab.js
RV_KIT.registerTab({
  id: 'kinetics-lab',
  icon: '📈',
  label: '曲线实验室',
  badge: '互动',
  title: '米氏方程与抑制剂实时曲线实验室',
  render(container, kit) { /* 复用 .rv-lab-card / .rv-slider-row / .rv-svg-stage 样式 */ },
  onMount(container, kit) { /* 绑定滑块交互；可调 kit.openConcept(id) 在右侧滑出知识卡详情 */ }
});

RV_KIT.registerDetailWidget({
  id: 'jump-to-lab',
  match: (concept) => /米氏|抑制/.test(concept.title),
  render: () => '<button class="rv-link-btn" data-go>在曲线实验室中演练 →</button>',
  onMount: (el, _c, kit) => el.querySelector('[data-go]')?.addEventListener('click', () => kit.switchTab('kinetics-lab'))
});
```

### 统一构建命令（`scripts/build-from-kit.js`）

```bash
# 1. 路线 A（稳健兜底：经典三栏 Soft UI）
node skills/subject-review-generator/scripts/build-from-kit.js \
  --data xxx/data/processed/data.json \
  --theme xxx/<学科名>/theme.css \
  --out xxx/<学科名>/index.html

# 2. 路线 B（原模板创意扩展：保留全部知识卡/题库观感 + 注入学科创意插件）
node skills/subject-review-generator/scripts/build-from-kit.js \
  --data xxx/data/processed/data.json \
  --theme xxx/<学科名>/theme.css \
  --creative xxx/data/temporary/creative \
  --out xxx/<学科名>/index.html

# 3. 从 template-kit 重建空壳基础模板 samples/基础模板-复习页-v3.html
node skills/subject-review-generator/scripts/build-from-kit.js --out-template
```

---

## 三、五大阶段柔性工作流与技能清单

厚教材按章节分批稳健执行，薄讲义可轻量合并相邻步骤，但提取校验、公式校验与答案双源核对不可省：

| 阶段 | 工位技能 | 核心职责 | 关键产物 / 关卡 |
|---|---|---|---|
| **1. 数据底座** | `rv-doc-extractor` + `rv-data-builder` | 多格式解析清洗、提取完整性校验、通读建模、公式/化学式语义标记 | `*_clean.txt` / `data.json` / `check-extraction.js` |
| **2. 学科创意** | `subject-review-generator` | 读懂真实资料后诊断学科痛点，拍板路线（A/B）、配色气质与特色互动 Tab 构想 | `config` |
| **3. 深化核验** | `rv-content-refiner` + `rv-quiz-designer` + `rv-answer-verifier` + `rv-verifier`① | 考点保真重组、化学式权威校验出图、必背全覆盖六类出题、逐题双源审题 | `build-formulas.py` / `check-explanation.js` / `answer-audit.md` |
| **4. 构建打磨** | `rv-builder` + `rv-verifier`② + `rv-polisher` + `rv-module-developer` | `build-from-kit.js` 一步生成单文件 → 分层验收（Core-1~10）→ 体验打磨 | `index.html` / `polish-report.md` |
| **5. 双维成长** | `subject-review-generator` | 新通用坑顺延固化进护栏（`#54+`）与脚本；好创意沉淀进范式区（`P4+`）或模块库 | `GUARDRAILS.md` / `EVOLUTION.md` / `manifest.json` |

### 技能家族总览（1 主编排 + 11 工位）

- **主编排**：`subject-review-generator`（全流程调度 + `template-kit/` + 共享公式渲染引擎 `scripts/lib/formula-renderer.js` + 19 个模块库）
- **数据与科学工位**：`rv-doc-extractor`（多格式解析清洗）、`rv-data-builder`（建模/去重/编号/公式标记）、`rv-content-refiner`（内容重组/公式规范/PubChem+ChEBI+RDKit 校验出图）
- **题库与核验工位**：`rv-quiz-designer`（六类题型必背全覆盖）、`rv-answer-verifier`（逐题双源审题防错位）、`rv-verifier`（阶段①数据校验 + 阶段②分层页面验收）
- **构建与演进工位**：`rv-builder`（双轨主题与页面构建）、`rv-polisher`（体验与 Bug 深度打磨）、`rv-module-developer`（双轨通用模块入库 / 学科创意内联）、`rv-updater`（增量更新与二次定制）、`rv-bundle-export`（多学科合集与打印导出）

---

## 四、公式、化学结构式与自动化校验关卡

### 共享公式与化学式渲染层（`scripts/lib/formula-renderer.js`）

`build-from-kit.js`、`fill-template.js`、`assemble.js` 及任意自定义脚本共用同一套渲染引擎：
- **数学公式（MathML）**：通过内置 `vendor/katex/katex.min.js` 执行 `katex.renderToString(latex, { output: 'mathml' })` 深度展开整棵数据树（`summary`、`answer`、`fullAnswer` 自动走行内模式防撑破卡片），浏览器原生渲染、零字体依赖，全局隐藏 `<annotation>` 原始 LaTeX 并做 `nowrap` 断行治理。
- **化学结构式（权威定案 + 否决 + 四级校验）**：模型严禁手写 SMILES；建模阶段留空，由 `rv-content-refiner/scripts/build-formulas.py` 走 **PubChem 定案 + ChEBI 精确复核否决 + RDKit 四级校验**（L1 语法 / L2 化学合法 / L3 27 位 InChIKey / L4 完整标准 InChI 全串），仅从权威库返回值验证出图，离线模式退出码 `3` 不得交付。

### 自动化机器校验关卡

| 关卡脚本 | 检查范围 | 适用路线 |
|---|---|---|
| `rv-doc-extractor/scripts/check-extraction.js` | 源文档与 `*_clean.txt` 对账（自动跳过 `data/` 与输出目录），拦截二进制少提与空文件 | 全部路线 |
| `rv-data-builder/scripts/check-categories.js` | 章节名可读（兼容中英/专题章号）、`subcategory` ID 引用完整、`mastery` 分布检查 | 全部路线 |
| `rv-data-builder/scripts/check-explanation.js` | 实质解析非空转、纯文本选项（不误杀 `E. coli` 等拉丁学名）、多空答案分隔与简答结构 | 全部路线 |
| `rv-data-builder/scripts/check-formulas.js` | F1–F12 结构与指纹校验（建模阶段放行待查库 `pending`，`--require-verified` 严格把关） | 全部路线 |
| `rv-content-refiner/scripts/check-formula-coverage.js` | C1–C8 递归全字段扫描（兼容路线 B 扩展字段），确保定义 ↔ 引用闭环与 KaTeX 可解析 | 全部路线 |
| `rv-verifier/scripts/test-boot.js` | Core-1 现代 DOM/SVG/Canvas 沙箱零报错 + Core-2 零外链 + Core-3 零占位残留 + **自动遍历全部 `RV_KIT` 创意 Tab 冒烟** | 全部路线 |
| `rv-verifier/scripts/check-quiz-logic.js` | 双轨自适应：v3 模板跑 33+ 项判分/错题本/分支全检；定制页跑通用判分安全与数据审计 | 全部路线 |
| `rv-verifier/scripts/check-theme.js` & `render-compare.js` | v3 暗色主题六类浅色硬编码残留、直角光圈与模板结构完整性审计 | 路线 A 兜底模板 |

---

## 五、持续成长机制（永不断号 + 双维沉淀）

- **`docs/GUARDRAILS.md`（分层护栏与创意范式）**：
  - 保留全部原始永久编号 **`#1`–`#53`**（含 `10b`/`10c` 共 55 条，永不重排、与 `EVOLUTION.md` 追溯零断号），科学拆分为：
    1. **第一部分 · 通用核心护栏（39 条）**：所有构建路线必守；
    2. **第二部分 · v3 兜底模板专项避坑（16 条）**：仅走路线 A 或复用模板补丁时查阅；
    3. **第三部分 · 创意范式沉淀区（`P1`–`P3` 起步）**：沉淀路线 B 验证过的好交互与教学范式。
  - 新通用坑从 `#54` 顺延追加，新好创意从 `P4` 顺延追加或经 `rv-module-developer` 审查登记进 `modules/manifest.json`（现含 19 个通用模块）。
- **`docs/EVOLUTION.md`**：完整历史事故与架构演进档案。

---

## 六、安装、目录结构与依赖

### 一键安装

```bash
# Windows 请在 Git Bash 中运行
bash install.sh

# 指定安装目录（例如 Antigravity / 其他兼容客户端）
SKILL_DIR=~/.gemini/config/skills bash install.sh
```

`install.sh` 自动完成：① 家族根 `review-page-skill/`（`docs/` + `samples/`）；② 12 个技能本体（含 `template-kit/`）；③ `vendor/` 第三方技能；④ 本地离线 wheel 安装 RDKit（Windows x64 + CPython 3.13，其他平台运行 `pip install rdkit` 即可）并执行 KaTeX / RDKit 自检。

### 仓库目录结构

```text
subject-review-generator/
├── README.md                              # 项目文档
├── install.sh                             # 一键离线安装器
├── scripts/net-probe.sh                   # 网络通道探测（环境变量代理 → 直连 → 停下问人）
├── skills/                                # 12 个技能本体
│   ├── subject-review-generator/          # 主编排
│   │   ├── SKILL.md                       #   双轨工作流与五阶段编排
│   │   ├── template-kit/                  #   模块化模板结构件（6 CSS + shell.html + 9 JS 含 RV_KIT）
│   │   ├── scripts/                       #   build-from-kit / fill-template / assemble / lib/formula-renderer 等
│   │   ├── modules/                       #   19 个可插拔模块 + manifest.json
│   │   ├── samples/                       #   由 template-kit 编译生成的空壳 v3 模板 + test-template.js
│   │   ├── templates/                     #   模块化母版 frame.html + theme.css
│   │   ├── docs/                          #   GUARDRAILS / EVOLUTION / DEPENDENCIES / DISCLAIMER
│   │   └── vendor/                        #   katex.min.js + rdkit/numpy/pillow 离线 wheel
│   ├── rv-doc-extractor/                  #   多格式解析、清洗与提取完整性校验
│   ├── rv-data-builder/                   #   建模校验、章节编号、题库去重与解析检查
│   ├── rv-content-refiner/                #   内容导出/导入与 build-formulas.py 化学四级校验
│   ├── rv-builder/                        #   双轨构建与 patch-enhance.js
│   ├── rv-verifier/                       #   test-boot / check-quiz-logic / check-theme / render-compare
│   └── rv-quiz-designer/ rv-answer-verifier/ rv-polisher/ \
│       rv-module-developer/ rv-updater/ rv-bundle-export/
└── vendor/                                # 8 个配套第三方技能（ui-ux-pro-max / recheck / research 等）
```

### 运行环境与第三方依赖

- **系统依赖**：Node.js ≥ 14（全部 JS 脚本零 npm 依赖）；Python ≥ 3.9（解析与化学校验，可选安装 `pymupdf`、`python-docx`、`python-pptx`、`rdkit`）。
- **内置运行时**：KaTeX `0.19.1`（267 KB）+ RDKit `2026.9.2` / NumPy / Pillow 离线 wheel（详见 [`docs/DEPENDENCIES.md`](skills/subject-review-generator/docs/DEPENDENCIES.md)）。
- **配套技能（`vendor/`，8 个）**：`ui-ux-pro-max`、`recheck`、`research`、`code-review`、`doc-writer`、`barry-liu-888-requirement-translator`、`superpowers-systematic-debugging`、`superpowers-writing-plans`。

---

## 七、快速使用与边界

```text
/subject-review-generator E:\某学科资料文件夹 学科名
```

交付物默认生成在资料文件夹内的 `<学科名>/` 子目录中：
- `index.html`：单文件离线复习网页（双击即开）
- `answer-audit.md`：逐题双源答案核对报告
- `polish-report.md`：体验打磨与回归报告
- `theme.css`：学科主题变量覆盖文件

### 使用边界（详见 [`docs/DISCLAIMER.md`](skills/subject-review-generator/docs/DISCLAIMER.md)）

- 产出物为学习辅助工具，不替代教材与课堂教学；争议题目均在 `answer-audit.md` 如实标注。
- 化学结构式身份严格以权威库与完整 InChI 为准，画法与课件互变异构不一致时并列出图，不做静默替换。
- 推送 Git 时遵循环境变量代理优先、直连次之的纪律，不写死本地失效代理端口（`scripts/net-probe.sh`）。
