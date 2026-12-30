---
name: rv-bundle-export
description: 多学科复习总集整合、跨设备云同步后端与打印导出。把多个不同科目的单文件复习网页整合为统一 Soft UI 总集站点（index.html + 404.html + refresh.ps1 + data/<学科>/，含右上角设置 → 跨设备同步码弹窗），并内置零外部依赖 Go 轻量云同步后端（sync-server/，Gzip 压缩 + ETag 304 + /admin 首次设密无明文管理台，需在头脑风暴阶段询问用户是否创建）；同时支持错题本/知识点清单打印导出，并可无缝衔接 rv-apk-packager。
---
> **护栏必读**：执行前先读 `<review-page-skill>/docs/GUARDRAILS.md`（第一部分核心护栏与 `#75`–`#86`，重点守 `#80`、`#84`、`#85`）。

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
若用户尚未明确，**一次性**确认以下 4 项后即全程自动执行：
1. **总集标题与输出目录**（如 `2026-大三上复习资料` → `<父目录>/复习总集/`）
2. **纳入的学科列表与展示顺序**
3. **是否需要创建跨设备云同步后端？（默认不需要，纯静态本地运行）**
   - **硬规则**：必须先询问，严禁未确认就默认建后端；
   - 选择「不需要」→ 构建总集时传 `--no-sync`，隐藏右上角同步设置按钮；
   - 选择「需要」→ 确认部署域名（如 `https://review.example.com/`），使用本 skill 内置的 `./sync-server/`（零依赖 Go 后端，Gzip 压缩 + ETag 304 + `/admin` 首次弹窗设密无明文管理台）编译部署并配置 Nginx `/api/sync/` 与 `/admin/` 反向代理。
4. **是否需要同步打包为 Android APK 客户端？**
   - 默认「不需要（纯网页总集）」；
   - 若需要 → 确认 APK 形态（**内置离线网页** vs **在线链接壳**）及在线链接 URL（如 `https://review2026.1chyang.top/`），生成总集后自动移交 `rv-apk-packager`。

### 3. 一键生成标准总集
运行内置脚本：

```bash
node ./scripts/build-hub.js \
  --out "<总集输出目录>" \
  --title "<总集标题>" \
  --parent "<多学科父目录>" \
  [--no-apk-btn] [--no-sync]
```

（若学科分散在不同盘符/目录，改用 `--sources "<目录1>,<目录2>,..."`；若随后要打包在线链接壳 APK，去掉 `--no-apk-btn` 并可传 `--apk-file "<名>.apk" --apk-ver "1.0.0"`；若未启用跨设备同步后端，传 `--no-sync`。）

### 4. 可选：部署跨设备云同步后端与 `/admin` 管理台（仅当第 2 步确认需要时）
源码位于 `./sync-server/`（`main.go`、`auth.go`、`metrics.go`、`admin_web.go`、`web/admin.html`、`go.mod`、`review-sync.service`）：
- **全自动即时同步架构（免手动点上传、免手动刷新）**：
  - **写路径（前端）**：收藏、错题、做题、进学科写 `rv-last-page`/`rv-last-page-ts`、滚动停顿写 `rvpos:*` 后，经显式操作 **180ms** / 常规 **600ms Trailing Debounce + 3s maxWait + FNV-1a 脏指纹去重** 自动压缩（`CompressionStream('gzip')`）上推；切换标签/锁屏/退出时由 `visibilitychange` + `pagehide` 通过 `fetch(keepalive)` / `navigator.sendBeacon` 强制刷盘必达。
  - **读路径（实时推送 + 热点缓存）**：后端内置 256 槽位 `SlotCache` 内存热缓存（`pull`/`meta`/`events` 零磁盘 IO 毫秒直出预压缩 gzip）与轻量 SSE 事件通道 `GET /api/sync/events?code=...`（单槽 32 连接上限 + 25s 心跳），任一设备写入新版本后毫秒级广播 `event: update` 给同码其他在线设备；接收端自动走 `If-None-Match` 304 / Gzip 拉取并按键级时间戳 `rv_key_ts` 执行 LWW 同步（增/删/清空精确镜像，含 `rv-last-page` 按时间戳取最新，总集与学科页均仅原地更新变更控件、绝不重播动画；页面切后台自动暂停 SSE 省电，切回前台秒重连并校准）。
  - **设置按钮三态光环**：未绑定同步码且未点击过设置显示**红色虹彩丝绸水波网光环**引导点击；点击设置后若绑定同步码即转为**翡翠极光虹彩丝绸水波网光环**，若未绑定则动效消失；已绑定弹窗简洁直观，无冗余手动同步按钮。
- **数据层与自洁**：同步码仅以 SHA-256 哈希分桶落盘为 `.json.gz`（Gzip Level 9）+ `.meta.json`，严禁明文保存同步码；启动自动清理 `.tmp` 孤儿文件，后台定时清理过期限流桶与过期 Session；内置单 IP 限流与 512 KB 压缩体积上限。
- **指挥控制台 `/admin`**：采用 16 字节随机盐 + 10 万次 SHA-256 迭代哈希落盘 `/opt/review-sync/admin_password`（权限 `0600`，`O_CREATE|O_EXCL` 防并发覆盖），首次访问自动弹出「设置管理员密码」卡片，严禁留存任何明文密码；未认证访问 `/admin/api/*` 严格返回 `401`。内置 6 格实时 KPI、近 24 小时同步趋势 SVG 图表、全站学科复习热度分布、支持搜索排序/分学科透视/一键踢线/删除的槽位管理表、SSE 实时活动流水，以及运行时指标与一键安全运维工具箱（流式 `.tar.gz` 离线备份导出、清理空槽位、内存 GC）。
- **Nginx 反代**：将 `location = /admin` 重定向至 `/admin/`，`location = /api/sync/events` 与 `location = /admin/api/events` 必须显式配置 `proxy_http_version 1.1`、`proxy_set_header Connection ""`、`proxy_buffering off`、`proxy_read_timeout 3600s`，`location ^~ /admin/` 与 `location ^~ /api/sync/` 反代至 `http://127.0.0.1:18095` 并透传 `X-Forwarded-Proto`。

### 5. 联动 APK 打包（仅当第 2 步确认需要时）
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
- [ ] 普通手机/桌面浏览器打开不被误判为 APK 端（不弹更新锁屏），顶栏 `.apk-btn`、`.date-chip` 与 `.settings-btn` 严格等高对齐（`38px`），更新时间精确到分钟
- [ ] 如启用跨设备同步后端：`/api/sync/healthz` 返回 `200`，Gzip 创建/拉取与 `If-None-Match` 304 正常，`/admin/` 首次打开显示设密弹窗且未登录 `/admin/api/overview` 返回 `401`；未启用时已传 `--no-sync` 隐藏设置按钮
- [ ] 各科单文件 `index.html` 保持完全独立，双击仍可单独打开；网页端零预加载脚本
- [ ] 如用户要求在线部署，提醒搭配 Nginx `gzip on` 与首页 `Cache-Control: no-cache`（详见 `rv-apk-packager/docs/DEPLOY-NGINX.md`）

## 协作

- 上游：`subject-review-generator`（生成各科独立单文件网页）
- 下游：`rv-apk-packager`（将总集站点封装为「内置离线」或「在线链接壳」Android APK）
