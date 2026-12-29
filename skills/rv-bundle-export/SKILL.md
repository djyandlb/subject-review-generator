---
name: rv-bundle-export
description: 多学科复习总集整合与导出。把多个不同科目的单文件复习网页整合为统一 Soft UI 总集站点（index.html + 404.html + refresh.ps1 + data/<学科>/），支持本地双击打开与线上托管；同时支持错题本/知识点清单打印导出。如需打包为 Android APK，可无缝衔接 rv-apk-packager。
---
> **护栏必读**：执行前先读 `<review-page-skill>/docs/GUARDRAILS.md`（第一部分核心护栏与 `#75`–`#84`，重点守 `#80` 与 `#84`）。

# 多学科复习总集整合与导出（rv-bundle-export）

## 触发条件

- 用户说「做个合集」「把这几个科目的复习网页整合到一起」「生成复习总集」「把多学科放一起看」
- 用户说「导出错题本」「打印知识点清单」
- 由主编排 `subject-review-generator` 第 12 步按需调度

## 输入

- **模式 A · 多学科总集整合（主路径）**：多个学科复习网页目录（各自含 `index.html` 与可选 `theme.css`），或包含多个学科子目录的父目录
- **模式 B · 打印导出（次路径）**：单个或多个复习网页 `index.html` / `data.json`

## 标准总集输出结构

```text
<总集目录>/
├── index.html          # 沿用复习页 Soft UI 的多学科总集页（各科真实主题色、三道竖线、考点/题量统计、筛选搜索、柔和续读条、等高顶栏下载胶囊、仅 APK 壳触发更新弹窗，零开发者提示）
├── 404.html            # 同风格 404 兜底页
├── refresh.ps1         # 扫描 data/ 刷新 window.__HUB_SNAPSHOT__（UTF-8 BOM，兼容 PowerShell 5.1/7）
├── 刷新目录.bat        # Windows 双击一键刷新入口
├── hub-meta.json       # 自动提取的各学科标题、路径与 --color-header 主题色映射（供 rv-apk-packager 直接读取）
└── data/
    ├── <学科1>/index.html  （+ theme.css / answer-audit.md / polish-report.md）
    ├── <学科2>/index.html
    └── ...
```

> **红线**：网页端总集始终保持纯静态、**严禁在网页端注入任何预加载 / ServiceWorker / 后台静默拉取脚本**；离线同步缓存仅属于 Android APK 端（由 `rv-apk-packager` 负责）。

---

## 工作流程 A：多学科复习总集整合

### 1. 扫描学科产物
列出候选的学科目录（含 `index.html`），核对学科名与文件完整性（跳过已有 `__HUB_SNAPSHOT__` 的旧总集目录）。

### 2. 单轮精简确认（合集头脑风暴，不重复打扰）
若用户尚未明确，**一次性**确认以下 3 项后即全程自动执行：
1. **总集标题与输出目录**（如 `2026-大三上复习资料` → `<父目录>/复习总集/`）
2. **纳入的学科列表与展示顺序**
3. **是否需要同步打包为 Android APK 客户端？**
   - 默认「不需要（纯网页总集）」；
   - 若需要 → 确认 APK 形态（**内置离线网页** vs **在线链接壳**）及在线链接 URL（如 `https://review2026.1chyang.top/`），生成总集后自动移交 `rv-apk-packager`。

### 3. 一键生成标准总集
运行内置脚本：

```bash
node ./scripts/build-hub.js \
  --out "<总集输出目录>" \
  --title "<总集标题>" \
  --parent "<多学科父目录>" \
  [--no-apk-btn]
```

（若学科分散在不同盘符/目录，改用 `--sources "<目录1>,<目录2>,..."`；若随后要打包在线链接壳 APK，去掉 `--no-apk-btn` 并可传 `--apk-file "<名>.apk" --apk-ver "1.0.0"`。）

### 4. 联动 APK 打包（仅当第 2 步确认需要时）
将 `<总集输出目录>` 与刚生成的 `hub-meta.json` 直接交由 `<同级skill:rv-apk-packager>` 完成 APK 封装（继承已确认参数，不再重复提问）。

---

## 工作流程 B：错题本 / 知识点清单打印导出

1. **错题本导出**：从目标 `index.html` 源码定位 `STORAGE_WRONG` 常量名，引导或从 `localStorage` 读取错题 ID → 生成自包含可打印 HTML（内联 `@media print` 样式）。
2. **知识点清单导出**：读取 `data.json` 按章节输出 `title + summary + content` 的精简打印版单文件 HTML。
3. **引导打印**：提示用户在浏览器 `Ctrl+P` → 另存为 PDF。

---

## 阶段自检（交付前必过，FAIL 返工）

- [ ] `<总集目录>/index.html`、`404.html`、`refresh.ps1`、`刷新目录.bat`、`hub-meta.json` 齐全
- [ ] `window.__HUB_SNAPSHOT__` JSON 合法且所有 `data/<学科>/index.html` 存在非空
- [ ] `hub-meta.json` 与 `window.__HUB_SNAPSHOT__` 已为每个学科提取出真实 `headerColor` / `accentColor`（与各科内页主题一致），页面底部零开发者运维提示
- [ ] 普通手机/桌面浏览器打开不被误判为 APK 端（不弹更新锁屏），顶栏 `.apk-btn` 与 `.date-chip` 等高对齐，更新时间精确到分钟
- [ ] 各科单文件 `index.html` 保持完全独立，双击仍可单独打开；网页端零预加载脚本
- [ ] 如用户要求在线部署，提醒搭配 Nginx `gzip on` 与首页 `Cache-Control: no-cache`（详见 `rv-apk-packager/docs/DEPLOY-NGINX.md`）

## 协作

- 上游：`subject-review-generator`（生成各科独立单文件网页）
- 下游：`rv-apk-packager`（将总集站点封装为「内置离线」或「在线链接壳」Android APK）
