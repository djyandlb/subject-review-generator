---
name: rv-apk-packager
description: Android APK 打包与升版专职技能。将单科复习网页或多学科复习总集封装为无 Gradle、零第三方依赖的轻量原生 WebView APK，支持「内置离线网页（零服务器）」与「在线链接壳（分文件锁缓存 + 原生加载页 + ETag 304 + 强制/可选更新）」双模式；内置 v1.0.0 基准完整工程模板、同风格 Soft UI 底部工具面板与夜间按钮长按引导提示胶囊、沉浸挖孔平滑色条、夜间模式与阅读位置记忆。
---
> **护栏必读**：执行前先读 `<review-page-skill>/docs/GUARDRAILS.md`（重点守 `#75`–`#84`）。

# Android APK 客户端打包器（rv-apk-packager）

## 触发条件

- 用户说「把这个复习网页/复习总集打包成 APK」「做一个安卓客户端」「给复习总集 APK 升版/优化」
- 由 `subject-review-generator` 第 12 步或 `rv-bundle-export` 在用户确认需要 APK 后自动调度

## 支持的两种封装模式

| 模式 | `--mode` | 适用场景 | 核心能力 |
| --- | --- | --- | --- |
| **纯离线内置网页** | `embedded` | 零服务器、单科或固定合集，安装即用 | 网页与资源直接打入 `assets/www/`，经虚拟域名 `https://appassets.local/` 零网络秒开（零联网权限）；内置固定首页与逐层返回键协议、齐帧涟漪日夜动效、沉浸挖孔平滑色条、夜间按钮引导胶囊与同源 Soft UI 底部工具面板 |
| **在线链接壳** | `remote` | 已托管到 Nginx / 云端站点，需后续热更内容与强更客户端 | 仅 ~128 KB 轻量壳；首页优先 + 3 线程并发离线同步、分文件细粒度锁与前台让路、`ETag 304` 省流、Gzip 字节级进度、三层原生加载 UI（圆角图标同步页 + 单页遮罩 + 顶部进度条）、夜间按钮首次引导胶囊 + 同源 Soft UI 工具面板（零原生 `AlertDialog`/系统 `Toast`）、齐帧涟漪日夜切换、固定总集根首页与逐层返回键协议、`RVCode`+`RVApp` 双轨版本更新 |

> **铁律**：网页端绝不添加预加载/ServiceWorker；所有离线同步与加载页均由 APK 原生层承接。

---

## 环境前置

- JDK（`javac` + `keytool`，支持 `-source 8 -target 8`）
- Android SDK（`ANDROID_HOME` 或 `%LOCALAPPDATA%\Android\Sdk`，含 `build-tools` 与 `platforms`）
- Windows PowerShell 5.1 或 PowerShell 7

---

## 工作流程

### 第 1 步 · 确认构建参数（上游已确认则直接继承，不重复打扰）
若独立触发，**一次性**向用户问清以下参数（提供合理默认值）：
1. **源目录**：单科复习页目录（含 `index.html`）或多学科复习总集目录（含 `index.html` + `data/<学科>/index.html`）
2. **打包模式**：`embedded`（内置离线网页）或 `remote`（在线链接壳）
3. **在线链接地址**（仅 `remote` 模式必填）：如 `https://review2026.1chyang.top/`，以及是否强制更新（默认 `true`）与更新说明
4. **应用元数据**：App 显示名、包名（如 `top.review.<slug>`）、版本号 `versionName` 与整数 `versionCode`（升版覆盖安装时必须 `versionCode + 1` 并复用既有 `keystore`）

### 第 2 步 · 生成参数化工程（禁止直接污染 Skill 的 `apk-kit/`）
运行内置脚手架脚本生成工程到用户项目目录 `apkbuild/`：

```bash
node ./scripts/scaffold-apk.js \
  --mode <remote|embedded> \
  --source "<单科或总集目录>" \
  --out "<项目工作目录>/apkbuild" \
  --app-name "<应用名>" \
  --package "<包名>" \
  --version "<如 1.0.0>" \
  --code <整数如 1> \
  [--home-url "https://..."] \
  [--force-update true] \
  [--update-note "<更新说明>"] \
  [--keystore "<已有keystore路径>"] \
  [--inject-pos-memory]
```

> `scaffold-apk.js` 会自动按学科名长度降序写入 `SUBJECT_KEYS` / `SUBJECT_COLORS`（天然防止子串误匹配），按体积降序排列预取顺序；`remote` 模式会自动在 `--source` 写出 `version.json`。

### 第 3 步 · 编译、对齐、签名与验包
在生成的 `apkbuild/` 目录执行：

```powershell
powershell -ExecutionPolicy Bypass -File "<apkbuild目录>\build.ps1" -KeystoreFile "app.keystore" -OutApk "build\signed.apk"
```

确认输出满足全部 4 项：
1. `aapt2 ok`、`javac ok`、`d8 ok`、`dex injected`、`zipalign ok`、`signed ok`
2. `apksigner verify --verbose` 返回 `Verifies` 且 `v2`、`v3` 均为 `true`
3. `aapt2 dump badging` 核对 `package`、`versionCode`、`versionName`、`application-label`、`uses-permission` 全部准确
4. 将 `build\signed.apk` 复制到交付目录（在线模式同步放进站点根目录供下载）并输出 SHA-256

### 第 4 步 · 在线模式部署核查（仅 `remote` 模式）
按 `./docs/DEPLOY-NGINX.md` 核查服务端配置：
- 开启 `gzip on`（`gzip_comp_level 6`）压缩大单页 HTML；
- `/`、`/index.html`、`/version.json` 与 `.apk` 必须返回 `Cache-Control: no-cache`；
- 严禁出现 `1970-01-01` 零时间戳，部署后用 `HEAD` 核对 `Last-Modified`、`Cache-Control` 与 `Content-Encoding: gzip`。

---

## 阶段自检（交付前必过，FAIL 返工）

- [ ] `apk-kit/` 源模板未被修改，工程生成在项目目录 `apkbuild/` 下
- [ ] `apksigner verify --verbose` 退出码 0（`v2` + `v3` 通过）
- [ ] `aapt2 dump badging` 版本名、版本号、包名、权限与模式一致（`embedded` 模式无多余联网权限）
- [ ] 同包名升版确认复用了既有 `keystore` 且同步递增 `versionCode` / `PAGE_CACHE_APK` / `RVCode/<code>` / `version.json`（标杆基准版默认 `1.0.0`）
- [ ] 全程零安卓原生 `AlertDialog` 与系统 `Toast`，工具面板/轻提示均为同源 Soft UI；冷启动固定落在总集根首页，学科页按返回键逐层关闭浮层后稳定回首页
- [ ] 在线模式实测线上 `index.html`、`version.json`、`.apk` 返回 `200` 且 SHA-256 与本地一致
