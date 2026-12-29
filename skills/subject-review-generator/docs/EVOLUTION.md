# 演进日志（EVOLUTION）

> **本文件是 skill 家族的「历史档案」**——追溯每次变更，**不每次全读**。
>
> **Smart Skill 机制（防 token 膨胀）**：
> - **每次执行前读 `docs/GUARDRAILS.md`**（护栏清单，≤12 条精炼必守规则），不读本文件
> - **记录分层**：
>   - 能机器校验的错误 → 固化进脚本自检/校验器
>   - 能提为必守规则的错误 → 更新 `docs/GUARDRAILS.md`
>   - 其余通用经验 → 追加到本文件（历史档案）
>   - 学科特有 → 只写该学科 `polish-report.md`
> - 目的：让 skill 越来越聪明（错误固化成机制/护栏），而非靠每次重读历史

---

## 2026-12-29 · v1.0.0 标杆定型、总集真色回归、双端卡片/搜索精修与浏览器防误判

### 💥 暴露的真机问题

1. **普通手机浏览器被误判为 APK 端**：总集页 `checkUpdate()` 的 `else` 分支对所有移动 UA 弹出 `force: true` 更新锁屏，导致浏览器端彻底无法正常使用。
2. **APK 重开回不到复习总集首页**：旧版冷启动走 `?resume=1` 自动重定向且用 `location.replace` / `goBack()`，导致重开后把上次学科页当成首页、按返回键直接触发「再按一次退出」。
3. **总集样式与单科卡片细节偏差**：旧总集暴露开发者运维页脚、用假色轮导致学科色错乱、顶栏下载按钮与日期胶囊高度不齐、三道竖线中间条偏黑；移动端搜索框展开撞右侧按钮且外环呈直角方形；Android WebView Font Boosting 叠加 `-webkit-box` 导致知识卡摘要第 3 行被腰斩或压住底栏。
4. **APK 原生交互割裂**：系统原生 `AlertDialog`/`Toast` 与 Soft UI 风格冲突，长按夜间钮无首次引导，同步页图标呈直角方形，日夜切换时顶条与 WebView 异步变色。

### ✅ 系统修复与沉淀

- **复习总集回归同源 Soft UI（`rv-bundle-export`）**：保留原版卡片造型、三道竖线与 `refresh.ps1` 目录改名用法；彻底清除用户端开发者提示；自动读取各科真实 `--color-header` / `--color-accent` 与考点/题量；顶栏胶囊统一 `38px` 等高、更新时间精确到分钟；仅 UA 带 `RVApp/` 或 `RVCode/` 时触发更新弹窗；新增位于搜索栏下方的柔和「继续上次复习」入口条。
- **双端搜索动画与等高渐隐卡片（`template-kit`）**：搜索框锚定左侧原位，`10px` 三层统一圆角，像素级 Spring 展开 + 零延迟 `focus()`；在 `html` 声明 `text-size-adjust: 100%` 关闭 Font Boosting，双端统一紧凑等高（`168px` / `162px`）并用 `mask-image` 给长摘要底部加 18px 透明渐隐。
- **APK 正式标杆 `v1.0.0`（`rv-apk-packager`）**：冷启动固定落在复习总集根首页，学科页按返回键经 `rv-back://` 协议逐层关闭弹窗/详情/侧栏/搜索后直接 `loadUrl(HOME_URL)` 并 `clearHistory()`；彻底淘汰系统 `AlertDialog`/`Toast`，换装同源 Soft UI 底部工具面板、首次引导胶囊与轻浮层提示；同步页图标 `dp(15)` 圆角裁剪 + 3 线程并发拉取；日夜切换采用 `Circular Reveal` 涟漪幕布齐帧换肤；护栏顺延追加至 `#84`。

---

## 2026-12-28 · v2.0 APK 全量优化与双子 Skill 沉淀（多学科总集 + 双模式 APK 打包）

### 💥 事故与痛点

1. **v1.9 APK 打开无提示且点不开页面**：后台预取线程持有全局大锁 `pageCacheLock` 下载 7.09 MB 学科页，导致用户前台点击任意页面在 `shouldInterceptRequest -> servePage()` 抢同一把锁被卡死数十秒且零进度提示。
2. **线上未开 Gzip + 增量 tar 漏填 `mtime`**：7.09 MB 单页裸传耗时 13 秒；更致命的是 `TarInfo` 默认 `mtime=0`（`1970-01-01`）配合 Nginx 未给 `/` 设 `Cache-Control: no-cache`，触发 Android WebView 5.6 年启发式强缓存，导致旧版 App 根本不请求新首页、强制更新弹窗失效。
3. **总集与 APK 制作链路散落在临时会话目录**：原 `rv-bundle-export` 仅有 51 行空壳，APK 工程留在私有目录，无法跨项目复用。

### ✏️ 处置与体系升级

- **v2.0 APK 重构与服务端调优**：废除全局缓存锁改用按文件名细粒度锁 + 前台让路；新增 `ETag 304` 省流校验与 Gzip 字节级实时进度；构建三层原生加载 UI（首次全屏同步页 + 单页下载遮罩 + 顶部 3dp 进度条，仅 APK 端生效，网页端零预加载）；补齐平滑挖孔色条（`ArgbEvaluator`）、夜间按钮按压缩放与长按呼出原生缓存工具箱；Nginx 开启 `gzip_comp_level 6`（7.09 MB → `997 KB`，`1.09s`）并强制 `/`, `/index.html`, `/version.json`, `.apk` 返回 `no-cache`。
- **双子 Skill 正交拆分**：
  - 升级 `rv-bundle-export`：沉淀 `hub-kit/`（`index.html.tmpl` / `404.html` / UTF-8 BOM `refresh.ps1` / `刷新目录.bat`）与 `scripts/build-hub.js`，专职多学科总集站点整合与错题/清单导出。
  - 新建 `rv-apk-packager`：沉淀 `apk-kit/`（支持 `remote` 在线链接壳与 `embedded` 纯离线内置网页双模式、`assets/www` 虚拟域名 `https://appassets.local/` 零权限加载、`build.ps1` 兼容 PowerShell 5.1/7）与 `scripts/scaffold-apk.js`（自动按长度降序生成 `SUBJECT_KEYS`）。
  - 联动 `subject-review-generator`：第 3 步头脑风暴新增第 ④ 项 APK 客户端决策，第 12 步按需衔接两大子 Skill；护栏顺延追加 `#75`–`#78`。

---

## 2026-11-27 · 公式标准化只到客观题 / 速览 token 断链（结构动力学二轮）

### 💥 事故

1. **主观题的公式没被标准化**：填空题有公式，名词解释 16 题与简答 14 题的答案区仍是原文占位符 `[[math:c2-9-m1]]`，页面上直接露出。
2. **不需要滚的地方出现了横向滚动条**：对比表比容器宽 65px，可那些文字本来就能折行。
3. **摘要里飘出可见的 `/span>` 和裸 LaTeX**：`f_{\mathrm{I}}=-m\ddot u` 与一段未闭合标签同时出现在卡片摘要。
4. **交付后发现 token 断链**：`patch-enhance.js` 已把速览面板改成 `--cmp-*` token 驱动，但 v3 模板自带旧版样式，脚本按「样式已就绪」跳过注入；`templates/theme.css` 里一个 token 也没有。两头都断，深色主题下对比表标题栏仍是 1.48:1 的风险。
5. **推送被一个死端口挡住**：`git config --global http.proxy` 写着 `127.0.0.1:7897`（上次开 Clash 留下的），Clash 一关就全线 `Failed to connect to github.com:443 over proxy`；而本机实际注入的有效通道是环境变量里的 `127.0.0.1:7762`。查了半天还以为凭据失效。

### 🎯 根因

- 事故 1：**三处都漏 `answer` 字段**——规则替换层（`build-math.py`）只扫 `stem`/`explanation`、渲染展开层（`fill-template.js`）只认固定几个字段、覆盖率校验（`check-formula-coverage.js`）的引用扫描不看 `answer`。三层各自都对，串起来是漏的。
- 事故 2：先试 `width:max-content` 炸出 65px，再试写死 `min-width:92px` 炸出 23px。两次都是「用固定宽度解决自适应问题」。
- 事故 3：非贪婪正则 `/<span class="formula-inline">[\s\S]*?<\/span>/` 去寄存公式段，而一条公式是三层嵌套 span，第一个 `</span>` 就收工；KaTeX 的 `<annotation>` 又带着原始 LaTeX。
- 事故 4：**「就绪」判据看错了对象**。判定写 `out.includes('.enh-cmp,.cmp-wrap{')`，v3 模板本来就有这行，于是永远跳过；token 只存在于脚本字符串里，从未落进产物，theme.css 也就无从覆盖。
- 事故 5：**代理被钉死在旧端口上**。`git config` 的优先级高于环境变量，写死的 `7897` 把本机注入的 `7762` 顶掉了；端口一关就是连接拒绝，报错只说 `over proxy`，不说是哪个代理不通。

### ✏️ 处置

| 处置 | 内容 |
|---|---|
| 补字段 | `build-math.py` 增 22 条答案专用规则并覆盖 `answer`；`fill-template.js` 改为**整棵数据树深度展开**（`answer`/`fullAnswer` 走 plain 行内模式，跳过 `formulas` 子树与标识字段）；coverage 脚本引用扫描补 `answer` |
| 改宽度策略 | 表格 `table-layout:auto;width:100%`；首列 `.cmp-key{min-width:0;white-space:nowrap}`；含公式表格左右 padding 14→8px，实测 20 张表全部贴合 |
| 修正则 | `<span`/`</span>` 计数做深度配平，归零才截断；`math annotation{display:none!important}` 钉死 |
| 补 token 闭环 | v3 模板 `:root` 定义 13 个 `--cmp-*`，9 处规则改用 token；`templates/theme.css` 的 `:root` 给出 `color-mix` 派生值（深浅主题皆安全）；`patch-enhance.js` 判据改为「token 在不在」，缺则注入 |
| slug 改派生 | 公式 id 由 LaTeX 的 md5 派生（`"f"+md5(latex)[:11]`），不再手写——手写时 `2π/ωn` 与 `2π/√(ωn²-n²)` 撞名，选项语义被串 |
| 代理不再钉死 | 解绑 `git config --global http.proxy/https.proxy`，让 git 继承环境变量；新增 `scripts/net-probe.sh`，顺序为「本机注入的代理 → 直连」，两路皆不通则退出码 `3` 并打印已试通道，停下等人确认，不自行枚举端口盲试 |

### 📌 沉淀的三条通用经验

1. **同一语义散落多层时，必须逐层点名覆盖**。公式展开涉及「规则替换 → 渲染展开 → 覆盖率校验」三处，任何一处漏字段，症状都是「页面上露出占位符原文」。补的时候三层一起补，只补一层等于没补。
2. **自适应问题不要用固定宽度收场**。`max-content` 与 `min-width:92px` 都在和「内容能折行」这个事实对抗。正解是让布局自己算：`auto` + `nowrap` + 收 padding，用实测 `scrollWidth > clientWidth` 为 0 收尾。
3. **「已就绪」的判据要盯住你真正依赖的那个东西**。样式在不在 ≠ token 在不在。依赖 token 就得检测 token，否则跳过逻辑会把新能力永久锁死，而且日志还写着「已就绪」，看起来一切正常。
4. **环境里写死的连接参数是会过期的**。代理端口、镜像地址、数据库主机这类东西跟着本机环境变，钉进全局配置就等于把当时的网络环境焊死。用环境变量当前值、探测一次再决定，两条路都不通就停下来问人——比枚举端口盲撞省时间，也不会把「网络不通」误判成「凭据失效」。

### ✅ 验收口径

- 公式：`check-formulas.js` 253 条 PASS、`check-formula-coverage.js` 定义 253 = 引用 253、答案区 `[[` 出现 0 次
- 版面：遍历全部详情面板，`overflow-x:auto` 容器里 `scrollWidth > clientWidth` 的计数为 0
- 摘要：97 条 `innerText` 不含 `\frac|\sqrt|\mathrm|\ddot`，`innerHTML` 不含 `&lt;/span&gt;`
- 判分：`check-quiz-logic.js` 31 项 0 失败
- token：模板 `:root` 有 `--cmp-head-bg`，patch 报「速览 token 已就绪」，theme.css 覆盖后深色主题对比表标题 ≥4.5:1

---

## 2026-11-26 · 判断题全错 / 多选无解析 / 名词解释双前缀（三连事故）

### 💥 事故

用户实测反馈三条，全部是「代码写了但口径错」，静态检查与主题审计都查不出来：

1. **判断题选什么都判错**。`q.answer` 是 `'对'` / `'错'`，判分写 `const chosen = parseInt(opt) === 0`（布尔），再 `val === q.answer`。`true === '对'` 恒假、`chosen !== '对'` 恒真，于是点哪个都标红。刷题弹窗里反而写对了（`q.answer === '对' ? 0 : 1`），同一个语义两套写法。
2. **多选题没有解析**。reveal 只拼了答案字符串，漏掉 `<br>📖 ' + q.explanation`；同时多选答错不写错题本。
3. **名词解释两个「答案：」+ 一大段**。`fill-template.js` 的 `explanation: q.answer` 把完整答案塞进解析字段（与 `fullAnswer` 完全相同），渲染层再加一个 `<strong>答案：</strong>`，而 `fullAnswer` 自带「答案：」前缀。

### 🎯 根因

**没有一个关卡是「行为级」的。** 已有的校验都在看静态文本：主题硬编码有没有覆盖、增强标记格式对不对、占位符有没有残留。判分是否真的判对、每个题型在三处视图里是否都有分支、答案前缀叠了几层——这些只有跑起来点一下才知道。

更麻烦的是同一语义存在多套写法：判断题在列表判分、详情渲染、刷题判分三处各写一遍 `'对'` 比较，改一处漏两处。

### ✏️ 处置

| 处置 | 内容 |
|---|---|
| 归一化函数 | 新增 `tfAnswerIsTrue(v)`，兼容六种答案写法；列表判分 / 列表渲染 / 详情面板 / 刷题判分四处统一调用 |
| 补分支 | 刷题弹窗补 `multi`、`fill`、`essay` 三个分支 + 多选提交逻辑（判定、标色、结果提示、写错题本、给解析） |
| 修归属 | `fill`/`essay` 的「显示答案」按钮带 `quiz-opt` 类，原来掉进判分分支，现统一并入自评分支 |
| 拆字段 | `fill-template.js` 改为 `explanation: q.explanation`、`fullAnswer: q.answer`，不再互相覆盖 |
| 重排版 | 新增 `formatTermAnswer()`：循环剥前缀 → 按「答题要点：」切段 → 要点拆 `<ol>`；标签独立成行 |
| 机器关卡 | 新增 `rv-verifier/scripts/check-quiz-logic.js`，26 项检查；对修复前模板报 12 项失败，对修复后产物 0 失败 |

### 📌 沉淀的三条通用经验

1. **判分比较必须同类型**。数据层写 `'对'`、判分写布尔，是最容易被忽略的错。凡是「数据是字符串、交互产出布尔」的地方，一律先过归一化函数，禁止裸 `===`。
2. **每个题型要在三处视图都有分支**：列表（`renderQuestionItem`）、详情（`renderDetailPanel`）、刷题（`showQuizQuestion`）。新增题型时三处同步补，缺一处就是整类题不可用。校验用正则数分支个数，比人眼可靠。
3. **答案与解析是两个字段**。`explanation` 放精炼解析、`fullAnswer` 放完整答案，映射层禁止 `explanation: q.answer` 这种偷懒写法；渲染层不得再叠加数据里已有的前缀，前缀剥离交给格式化函数统一做。

### ✅ 验收口径

- 判断题：11 道 × 2 种点击 = 22 次判定，异常 0（答对时该按钮 `selected-correct` 且无 `selected-wrong`；答错时所点按钮 `selected-wrong`、正确按钮 `selected-correct`）
- 多选题：13/13 有解析、13/13 有答案、提交后有结果提示、答错进错题本
- 名词解释：16/16 无重复前缀、16/16 有 `.term-block` 分块、16/16 要点拆条
- 浏览器实测：`file://` 加载 + 自动点击 + dump DOM 取 class，不靠静态推断

---

## 2026-11-26 · 主色不许当填充色：速览面板 token 化（结构动力学实战）

### 💥 事故

深色主题下对比表标题栏是「亮青底 + 近白字」，对比度 1.48:1，整条糊掉。根因是模板把 `--color-primary` 直接当背景填充：浅色主题下它是深蓝 `#1e3a5f` 配白字没问题，深色主题下它变成亮青 `#7dd3fc`，语义从「深色文字」翻成「亮色高光」，配色关系立刻反转。同类写法还有表头行、斑马纹、首列、流程胶囊、速记答案、答题解析选项（内联 `#eafaf1/#fafbfc`）。

### 💡 经验

1. **`--color-primary` 是前景色，不是填充色**
   - 一律禁止 `background: var(--color-primary)` 这类把语义色当底色的写法；
   - 需要带色底时用 `color-mix(in srgb, var(--color-accent) N%, transparent)` 派生，换主色自动跟随，不必在每个主题里重复配 token。

2. **深浅主题切换要验「变量语义是否反转」**
   - `check-theme.js` 的六条规则只扫白描边/白底/白内高光/白文字投影/冷色焦点/白色渐隐起点，扫不到「亮色底 + 浅色字」这种同色系互撞；
   - 新增人工关口：任何 `background: var(--color-*)` 都要问一句「这个变量在深色主题下是什么亮度」，并复算 WCAG。

3. **主题注入不能整体替换 `:root`**
   - `patch-enhance.js` 原来 `out.replace(tplRoot, themeRoot)`，主题未声明的变量在产物里凭空消失，使用处变 `var(<未定义>)` → 背景透明；
   - 改为逐条 upsert（同名覆盖 / 新增追加 / 模板独有键保留）；解析时先剥 `/* */` 再按 `;` 切分，否则「注释 + 紧随其后的声明」会整条丢失。

4. **渲染端类名与 CSS 选择器必须成对**
   - 渲染输出 `cmp-scroll`、`cmp-table`，CSS 只写了 `enh-cmp-scroll`、`enh-cmp-table` → 三列表格在 340px 面板里被 `overflow:hidden` 裁掉右侧；
   - 树/流程/速记整块用内联 style，导致 `.enh-tree-row.lvl-*` 全是死代码，换主题只能改 JS；
   - 处置：渲染端输出语义类，样式交给 token；仅保留交互依赖的内联属性（`fc-a` 的 `display` 靠 `style.display` 翻转，抽走会让首次点击失效）。

5. **浅色回归必须跑一次**
   - 改完 token 后用原模板（不注入 theme）生成一份对照页，确认 `--cmp-*` 回到原值、表头仍是深蓝配白字；否则容易把「深色修好了、浅色改坏了」当成修复。

---


### 💡 经验

1. **纯图片 PDF 的提取备选链要按机器现状走**
   - `workbuddy-pdf --format md-plain` 在无 PaddleOCR/Tesseract 的机器上直接报 `--ocr needs PaddleOCR or Tesseract on PATH`，不能当默认方案；
   - 现成可用解：`pip install rapidocr-onnxruntime`（纯 ONNX，无系统引擎依赖），PyMuPDF 渲染 dpi=170 + 逐页识别，96 页 A4 扫描约 12 分钟，产出 4 万有效字符；
   - 关键：装完先 `python -c "from rapidocr_onnxruntime import RapidOCR"` 验证再跑批量，避免白等。

2. **带手写标注 / 手机截图的 PDF 不要交给 OCR**
   - 试卷（手写答案）与「考点整理」截图（红笔下划线、粉色圆点、绿色三角）的层级信息 OCR 会全部丢失；
   - 正确做法：PyMuPDF 渲 130~140 dpi 整页 + 关键区域 300 dpi 裁剪，逐页视觉转写；计算题数值单独放大读数（本次刚架周期题 k1=6×10⁵、k2=1.171875×10⁶、T≈0.15 s 均靠放大核对）。

3. **建模阶段就按 `check-explanation.js` 的契约写题，别留给返工**
   - 填空题空位一律 4 个半角下划线 `____`（全角「＿＿＿」必被打回）；
   - 名词解释答案写成「答案：一句话定义 + 换行 + 答题要点：①②③」；
   - 简答超过 100 字必须 ①②③ 或（1）（2）分点；
   - 本次建模直接用全角占位、平铺式名解，一次性被判 42 处不规范，批量返工才通过——写作时按契约落笔可省一整轮。

4. **教材章节号与「重点提纲」对得上时，用教材目录反查书名**
   - 讲义里的 1.1.1 / 1.2.3 / 2.2.1 / 3.5.1 与扫描教材逐节对齐，据此检索确认为《结构动力学简明教程》（宋郁民，同济大学出版社 2023），章节命名、覆盖范围（第 1~3 章）一次定准，不必逐页猜。

---

## 2026-11-26 · 增强标记漏做 = 速览整页空白（第 4 步不可跳）

### 💥 事故

交付时自检「AC1–AC15 全 PASS、占位零残留、check-theme 零残留」，但用户点开「速览」看到的是「当前资料暂无增强内容」——97 张卡一张都没有。

### 🧐 根因链

1. **第 4 步 rv-content-refiner 只做了三段结构，第 2 步「识别增强标记」整步跳过**：内容写成了「概念名 + 概述 + 分点」，读起来完整，所以肉眼看不出缺什么。
2. **速览视图的数据源就是 content 里的字面标记**：`renderMainEnhance` 逐卡 `txt.indexOf('【对比表')` 等 6 个字符串，命中数为 0 → `tagged.length = 0` → 直接走空态分支。它不读 categories、不读 questions，只认标记。
3. **自检给了假通过**：`check-enhance.js` 的职责是「校验已存在标记的格式」，0 处标记 = 0 处违规 = 退出码 0。**没有标记时它比有标记时更容易通过**。

### ✅ 修复动作

- 逐卡判断结构特征后追加标记，97 / 97 覆盖：对比表 20 / 树 17 / 流程 17 / 速记 43；
- 走规范通道而不手改 data.json：`export-content.js --out` → 按章写 `refine-part-N.json` → `--import` ×4；
- 标记块统一追加在 content **最末尾**，块内真换行、无空行（解析器和 `stripEnhanceMarkers` 都以 `\n\s*\n` 为块结束锚点）；
- 写完后抽 `parseContentEnhancements` 函数体在 node 里实跑 97 卡，确认渲染非空 97 / 97、无「对象N」列名兜底。

### 🎯 固化

- 新增 `rv-content-refiner/scripts/check-enhance-coverage.js`：统计含标记卡数 / 概念总数，零标记直接退出码 2 并提示回第 2 步；`--require-all` 要求逐卡覆盖；已用「剥离标记后的副本」反向验证能拦住。
- 进 GUARDRAILS 第 23 条。

### 附带两个坑

- **对比表数据行里不能出现成对的竖线符号**：写 `|β| 趋于无穷` 时，`|` 被当列分隔符，`check-enhance` 报「标题 3 段、数据 6 列」。数学绝对值符号改文字表述（「β 绝对值趋于无穷」）。
- **`config.modules` 不能塞题型名**：`multi`/`fill`/`terminology`/`essay` 是 `QUESTION_BANK` 的六键，不是模块，传 `--modules` 会报 4 项「未知模块」。题型入口本就由题库动态生成。

---

## 2026-11-26 · 深色主题下「浅色渐变胶囊」不在机器审计范围内

### 症状

详情面板右上角的「掌握」徽章是粉白渐变底 + 亮玫红字，深色底上像贴了张纸条，字几乎糊住。但 `check-theme.js --strict-rings` 报「未覆盖 0 处 / PASS」。

### 根因

模板原文：

```css
.app-detail-content .badge-master{
  background:linear-gradient(180deg,#fff5f5 0%,var(--color-master-bg) 100%);
  color:var(--color-master);border-color:rgba(185,28,28,0.18);
}
```

`#fff5f5` 是近白色**渐变起点**。`check-theme.js` 的六类规则覆盖「白描边 / 白玻璃底 / 白内高光 / 白文字投影 / 冷色焦点 / 白色渐隐起点」，但 `#fff5f5`、`#fffbeb`、`#eff6ff` 这类「带色调的近白」不在规则集里，扫不到。实测对比度 **2.52:1**（WCAG AA 要 4.5:1）。

### 处理

三档徽章整条重写为「本色低透明度渐变 + 提亮文字」：

```css
.app-detail-content .badge-master{
  background:linear-gradient(180deg,rgba(251,113,133,0.26) 0%,rgba(251,113,133,0.10) 100%);
  color:#fecdd3;border-color:rgba(251,113,133,0.46);
}
```

复算对比度：掌握 7.87:1、熟悉 7.43:1、了解 7.87:1，全部过 AA。同时把列表侧掌握度竖线的深红/深棕/深蓝（`185,28,28` / `180,83,9` / `37,99,235`）换成亮色梯度，否则竖线在深钢蓝底上沉没。

### 固化

- GUARDRAILS 第 24 条：深色主题必须人工 grep 近白色 hex（`#fff5f5`/`#fffbeb`/`#eff6ff`/`#f8fafc`），检查所有 `.badge-*`/`.pill`/`.tag` 的 `background:linear-gradient(...)`，改完算一次 WCAG。
- 经验：**「机器 PASS」只等于「它检查过的项 PASS」**。徽章、胶囊、标签这类小容器最容易漏，交付前除了跑脚本，还要把详情面板、答题弹窗、速览三处各截一张图看。

---

## 2026-09-29 · 默认骨架升级为 RV-TEMPLATE v3 Soft UI

### 💡 经验

1. **默认模板从 v1 扁平壳升级为 v3 Soft UI**
   - 教训：旧 `基础模板-微生物学.html` 筛选圆药丸/卡片闪屏（整栏 innerHTML + opacity 入场）与掌握度圆点语言不一致，打磨成本高
   - 正解：主模板改为 `samples/基础模板-复习页-v3.html`；契约文档 `TEMPLATE-v3.md`；主编排第 1/8/9 步默认走 v3；`fill-template.js` 增加 `STORAGE_PROGRESS` 学科隔离与 v3 识别报告
   - 固化交互：筛选轨 + pill 滑块；掌握度 3/2/1 竖线；章节/筛选列表先渐隐再 25ms 错峰淡入；章节默认折叠 + 进度持久化；收藏局部更新

2. **主题覆盖必须保留 elev/space**
   - 教训：只换主色却丢掉 `--elev-card` / `--space-*` → Soft UI 塌成扁平、过渡失效
   - 固化：GUARDRAILS §8 + TEMPLATE-v3.md + rv-builder 主题步骤

3. **增强对比表类名脱节（速览裸表格）**
   - 教训：模板 CSS 只有 `.enh-cmp*`，`patch-enhance` 的 `parseContentEnhancements` 输出 `.cmp-wrap/.cmp-table` → 样式未挂载，对比表成一坨
   - 正解：模板双挂载选择器；`patch-enhance.ensureCmpCss` 兜底；病理学成品已补 CSS
   - 固化：TEMPLATE-v3.md §9 + GUARDRAILS §1 + patch-enhance.js

---

## 2026-08-01 · content-refiner 全覆盖 + 先优化后标记（标记是优化副产物）

### 💡 经验

1. **content-refiner 优先级重排：统筹全部概念卡逐一优化，增强标记是优化过程的副产物**
   - 教训：原流程「结构化」与「增强标记」割裂（标记作独立附加步骤），执行时易「先贴标记再优化内容」、只挑复杂卡抽样 → 卡内容粒度粗、标记与内容脱节、速览空
   - 正解：**头等任务 = 统筹 rv-data-extractor 上一步产出的每一张概念卡**（一张不漏，内容已清晰的卡也过概述格式化）；顺序铁律「**先优化内容 → 再基于整理出的段落结构判断该加哪种标记**（对比表/树/流程/速记）」，禁止先标后优化、禁止无特征强凑；统一输出格式 **`[概念名] 概述：[原文]`**（先总述后分述）
   - 固化：rv-content-refiner 工作流程（0 统筹清单 → 1 逐卡优化 → 2 优化中识别标记 → 3 契约校对 → 4 写回）+ 子 agent 提示词（先优化后标记双动作）+ 主编排第 4 步口径对齐

2. **提取粒度以「考点可拆分为准」，不以字数硬卡**
   - 教训：曾拟「content 超 300 字必须拆卡」——误伤「一个考点本身内容就多」的合理大卡（完整机制/完整疾病描述 400 字是正常体积）
   - 正解：是否拆卡看「能否再分出可独立设问/独立记忆的子考点」（多个黑体要点/分类条目/机制环节各自能单独成问）→ 拆；讲一个连贯整体 → 合理大卡不拆；字数 300 只作体检信号，非强制
   - 固化：rv-data-extractor「概念卡最小粒度标准 / content 粒度（可拆分为准，字数为辅）」

---

## 2026-08-01 · 增强标记格式规范（与模板解析器严格对齐）

### 🐛 Bug 修复

1. **content-refiner 生成的增强标记格式与解析器不兼容 → 速览不渲染**
   - 教训：树用箭头式（`- 一级 → 二级`，解析器要连字符层级）、速记用单句（要分行问答）、流程标题后无换行（要 `】\n`）、对比表行用 `<br>`（被剥标签压成单行）——生成方与解析方 `parseContentEnhancements` 脱节
   - 正解：**格式规范双向锁定**——树禁箭头用连字符层级、速记分行问答、流程标题后换行、标记块内分隔用真换行 `\n` 禁 `<br>`
   - 固化：rv-content-refiner「增强标记格式规范」+ rv-builder「硬性规范」（生成方/解析方同规范）

---

## 2026-08-01 · 结构化 = 条理清晰有思路，非简单分段

### 💡 经验

1. **content-refiner 结构化升级：逐一重构复杂正文**
   - 教训：结构化只做到「分点/加粗」，复杂正文仍「一大坨」；用户给出高标准样例（分节/分类/要点拆解/口诀）
   - 正解：**子 agent 必用提示词**——「优化段落结构，使其更加有条理更清晰更便于阅读，优化层级结构、分类逻辑和排版格式」，**逐一**重构每个复杂糅合的知识点正文（不许抽查/漏）
   - 质量标准：层级结构（小节+分点）/ 分类逻辑（并列归组）/ 排版格式（长句拆短、逻辑链拆步）；表格、口诀**可选**增强非必需
   - 反例：一大坨、只加 `<br>` 不重组、散点无分类
   - 固化：rv-content-refiner「结构化质量标准 + 子 agent 提示词」+ 主编排第 4 步

---

## 2026-08-01 · 模块联动必须同步更新（禁「只改一方」）

### 🐛 Bug 修复

1. **duel 模块改数据格式但错题本没同步更新 → 错题本无法正常使用**
   - 教训：duel 的「鉴别题」进错题本后，错题本识别/渲染逻辑若没同步改，就会不识别（格式对不上）——「只改了模块 JS，没同步改消费方」
   - 正解：**联动同步更新铁律**——①模块产生共享数据 → 消费方（错题本等）同轮更新 ②改样式 → 渲染逻辑同步改（UI 走主题变量禁硬编码色）③模块化版 + 模板版两套实现同步改
   - 固化：rv-module-developer「联动同步更新铁律」+「UI/UX 统一规范」

---

## 2026-08-01 · 概念分级只用三档，isKey 非第四种标签

### 💡 经验

1. **概念分级只有 掌握/熟悉/了解 三档，禁止新立第四种标签**
   - 教训：数据层引入 `isKey`（必背）字段并在界面显示「必背」标签，用户质疑「怎么会有个必背，何时来的」——分级被搞成了四档观感
   - 正解：**isKey 仅作内部出题覆盖字段**（保证必背考点有题），不是分级、界面不显示第四种标签；凡「必背/必考」标注的考点**统一裁为「掌握」档**
   - 固化：GUARDRAILS 第 6 条 + rv-data-extractor isKey 判定（内部字段定位 + 必背归掌握）

---

## 2026-08-01 · 习题解析必须 AI 生成实质解析（禁「答案：X」空转）

### 🐛 Bug 修复

1. **题库大量题无解析或只有「答案：X」**
   - 教训：从资料提取的题 explanation 多为「答案：正确/错误」式空转，判断题尤其严重；用户要求「AI 生成解析」
   - 正解：**出题时每道题必须带 AI 编写的实质解析**——说明答案依据/对错原因/核心考点；资料原题无解析的也须 AI 补写（源自资料，不编造）
   - 固化：rv-quiz-designer「解析生成规范（硬性）」+ 质量要求抽查

---

## 2026-08-01 · content-refiner 必须出题前做（不可跳过后补）

### 🐛 Bug 修复

1. **详情页大段未结构化 + 事后补重构**
   - 教训：病理学流程跳过了 content-refiner 深度重构（只判定「已结构化」达标），导致详情页出现大段未理清结构的文本，用户明确要求「结构重构应当在生成卡片数据之后就要进行，在创建题之前」
   - 正解：**content-refiner 是必做工位，不可跳过**——data.json 生成后立即重构（<br>分点 + <b>加粗 + 分层），再进入出题；出题后再补会造成 data/题库双改、返工
   - 同一时机**顺带补增强标记**（【对比表】【树】【流程】【速记】），否则速览聚合视图无内容
   - 固化：主编排第 4 步（content-refiner 必做）严格按序，出题前必须完成

---

## 2026-08-01 · 模块化模块在模板填充模式不可用（需模板版适配）

### 🐛 Bug 修复

1. **新开发模块（RV.modules+ctx）在模板模式无入口**
   - 教训：duel 模块按模块化架构（`RV.modules` + buildCtx 的 ctx）开发并入库，但模板填充模式（fill-template）的模板没有 buildCtx 上下文 → 模块 JS 注册了但 init/render 永不执行，无按钮无渲染
   - 根因：**模板模式走模板自带架构，模块化模式走 RV.modules+buildCtx**，两者是两套运行时；模块入库 ≠ 模板里可用
   - 正解：模板模式集成新能力时，需在**模板副本**上按模板架构补「模板版」实现（header 按钮 + 全局渲染函数 + 事件绑定，复用模板的 dom/state/错题本 API），而非只注入模块 JS
   - 验证：注入后 test-boot 确认渲染函数与按钮可用
   - 固化：主编排第 8 步模板模式集成增强时，检查新模块是否有模板版实现

---

## 2026-08-01 · 临时文件一律存 data/temporary（全员知晓契约）

### 🐛 Bug 修复

1. **子代理/脚本把临时文件写错位置**
   - 教训：补题子代理把生成的 JSON 写到了项目 script/ 目录；我也把大量中间数据（quiz-*.json、agent-ch*.json）塞进 script/
   - 契约真相：`xxx/data/temporary/` 才是临时文件的家（解析中间产物、子代理输出 JSON、校验报告、一次性脚本输出）；`xxx/script/` 仅放需复制的辅助脚本，**禁放数据/临时文件**
   - 正解：**所有 skill 和子代理都必须知晓**——派子代理提取/生成中间数据时，指令里明确「写入 `xxx/data/temporary/`」
   - 固化：主编排 SKILL.md 工作目录契约 + 派子代理时显式指定输出路径

---

## 2026-08-01 · 头脑风暴须 AI 主动提候选模块（用户只确认）

### 🐛 Bug 修复

1. **头脑风暴把思考负担全推给用户**
   - 教训：主编排第 3 步写成「逐问用户是否需要某能力」，实际执行时直接问「需要新模块吗」，用户反问「应当由你提出可能需要什么 js 的情况，并非全让用户自己想」
   - 正解：**AI 先主动分析资料特性**（高频重复结构 / 现有模块部分覆盖但资料突出的增强点 / 学科特有交互），**提出具体候选模块清单**（资料哪块内容 + 为什么现有不够 + 做成什么样），用户只做勾选/否决
   - 固化：主编排 SKILL.md 第 3 步——「AI 主动审视资料特性并提候选，用户只做确认/否决」

---

## 2026-08-01 · 概念卡数量从资料裁定（不设上下限）

### 🐛 Bug 修复

1. **代理 prompt 限制卡片数导致厚教材考点丢失**
   - 教训：病理学教材（19 章）初次只提了 140 张卡，用户质疑「这么厚的书怎么才这么点」。
   - 根因①：给子代理的 prompt 写「每章 4-10 张卡，宁缺毋滥」→ 厚教材核心章节（心血管/呼吸/消化各只有 4-6 卡）被硬砍，风湿病、肺癌、胃癌等高频考点全丢
   - 根因②：讲义覆盖的章节只抓主干，没让代理通读教材对应章节挖细节
   - 根因③：重点.txt 明确标注的「肿瘤代谢特点」被并入「对机体的影响」，该单独成卡
   - 正解：**卡片数量 = 教材实际考点密度**。不设上下限、不注水，有多少考点提多少卡。厚教材 200+ 卡正常，薄讲义 20 卡也合理
   - 固化：GUARDRAILS 第 12 条 + rv-data-extractor 步骤 3「概念卡数量铁律」

---

## 2026-08-01 · 知识点去重（AI 判断，非脚本）

### ⚡ 决策

1. **知识点去重要 AI 人工判断，不用脚本**
   - 教训：先写了 `dedup-concepts.js`（词频+相似度），但脚本会**误伤**——「抗原」vs「抗体」内容相似但完全是两个知识点，脚本可能误合并
   - 正解：**AI 通读资料后人工判断**「真正是同一个知识点」才合并（同名/异名/跨章节/内容重叠），宁多勿误合
   - 与习题去重的区别：习题题干去重可靠（精确/近似判断稳），可脚本；**知识点去重必须 AI**（语义判断，脚本不靠谱）
   - 固化：rv-data-extractor 步骤 4（AI 人工去重）+ 护栏 10c；`dedup-concepts.js` 已删除

---

## 2026-08-01 · 习题去重功能

### ⚡ 新功能

1. **资料重复习题统一整合**
   - 需求：资料里同一道题可能多次出现（练习题/试卷/课件重复收录），应合并成一道，不放两份
   - 实现：`rv-data-extractor/scripts/dedup-questions.js`——精确重复（题干去空白/标点后相同）+ 近似重复（只改数字/语序/标点）都合并，保留信息最全版本，跨章节去重
   - 接入：rv-data-extractor 步骤 6（解析后去重）+ rv-quiz-designer 质量要求（出题后去重复核）
   - 护栏清单第 10b 条

---

## 2026-08-01 · 全面项目审查

### 🐛 修复（文档层断裂）

1. **子 skill 步骤编号全部错位**——主编排重排（加 content-refiner）后，9 个子 skill 的「第 X 步」引用普遍小 1。修复：以主编排 0-13 为准批量对齐。
2. **rv-builder 增强清单与脚本脱节**——清单列「⑥排序系统」但脚本已删；改与 patch-enhance.js 实际 6 项对应。
3. **事件契约缺 `fav:change`**——实际在用但契约漏列；补入 check-module.js + rv-module-developer。`mastery:change` 保留（card-browser 在监听，属预留事件）。
4. **主编排缺 content-refiner 必调 + config 字段**——协作列表补 content-refiner，数据模型补 `config.modules`。
5. **工作目录契约 `script/` 自相矛盾**——「复制脚本」vs「勿复制」；改为「缓存目录，勿放脚本」。
6. **护栏条数引用不一致**——「10 条」实 11 条；统一「≤12 条」。
7. **test-template.js 无路径**——补 samples/ 路径说明。
8. **extract-keywords.js 死脚本**——被 rv-content-refiner 取代，删除。

### 已验证
- 所有 JS/Python 语法 OK、模块 16/16 审查过、manifest 一致、产物最新、renumber 幂等。

---

## 2026-08-01 · 内容结构化工位（rv-content-refiner）

### 💡 经验

1. **详情页内容要结构化，不是精简**
   - 教训：详情页 content 是一大段杂乱文字，用户难读；纯脚本选关键词质量差
   - 正解：**AI 阅读 + 整合结构**（定义/分类/特点/意义），术语加粗，分点分层——「概括 ≠ 精简」，**不丢考点**
   - 固化：新增 `rv-content-refiner` 子 skill + `scripts/export-content.js`（导出→重构→import 写回）
   - 接入：主编排第 4 步（rv-data-extractor 之后、出题之前），rv-data-extractor 协作更新
   - 铁律：**通用性**——不依赖学科词表，AI 靠文本结构信号判断；任何学科适用

---

## 2026-08-01 · 速记块残留 + 章节分板块标题

### 🐛 Bug 修复

1. **速记/对比/树仍残留纯文本（strip 未删干净）**
   - 根因①：旧 strip 第一行 replace 把「引导行+标记头」替换成单个 `【`，破坏了标记结构，后续正则无法再匹配 → 残留半个标记
   - 根因②：Windows CRLF（`\r\n`）导致 patch 里 LF 字符串匹配失败
   - 修复：strip 改为**单次正则整块剥离**（可选引导行 + 【标记】+ 内容到下一标签）；patch 分组用正则容忍 `\r?\n`
   - 验证：9/9 增强概念剥离干净，正文完整保留

### ⚡ 优化

2. **章节分板块标题（绪论/微生物学/免疫学）**
   - 用户要求：光按章号排，观感「第1章细菌」后「第1章抗原」仍突兀 → 要分板块 + 分组标题
   - 实现：`sidebarGroupName()` 从 cat.name 判定板块 → renderKnowledgeSidebar 组间插 `sidebar-group-title`（📖绪论/📚微生物学/🛡️免疫学）
   - 固化：patch-enhance.js patchSort 含分组 + 排序；分组替换正则容忍 CRLF

---

## 2026-08-01 · 增强块重复显示 + 排序未固化

### 🐛 Bug 修复

1. **增强块重复显示（速记/对比/树显示两次）**
   - 根因：详情页 `html += concept.content` 完整输出（含【速记】纯文本标记），又追加 `parseContentEnhancements` 渲染的排版增强卡 → 同一内容显示两遍
   - 修复：新增 `stripEnhanceMarkers(content)` 从正文剥离【对比表/树/流程/速记】标记块，只留正文；增强卡单独渲染一次
   - 固化：`patch-enhance.js` 注入 strip 函数 + renderDetailPanel content 输出用 strip

### ⚡ 易用性

2. **章节排序系统要写入对应文件**
   - 教训：排序功能写进了 patch-enhance.js 代码，但 rv-builder SKILL.md 的增强清单漏列 → 文档与实现脱节
   - 修复：rv-builder SKILL.md 增强清单补「章节排序系统」+「增强标记剥离」两项

---

## 2026-08-01 · 章节排序系统

### 💡 经验

1. **侧边栏章节必须排序，不能照数据顺序**
   - 教训：data.json 里 categories 顺序由解析决定，可能杂乱（如微生物「第4章真菌学」后接免疫「第1章抗原」，章号跳变）；前端渲染直接 for 数据数组 → 侧边栏杂乱
   - 正解：**通用排序函数** `sortCategoriesByOrder` —— 从 `cat.name` 提取「板块权重（概论0/微生物10/免疫20/其他30）×100 + 章号」，任何学科适用，不依赖数据字段
   - 固化：`patch-enhance.js` 新增 `patchSort()` 增强（自动注入函数 + renderKnowledgeSidebar 接入）
   - 验证：概论→微生物按章→免疫按章，章号不再跳变

2. **patch-enhance.js 的定位 bug（两个）**
   - 动态题型 tabs 数组结束定位：`depth` 须从 1 起（arrStart 已在外层 `[` 内），否则内层 `(bank.choice||[])` 的 `[ ]` 误判数组结束 → 新旧代码叠加
   - renderMain 替换：不能用非贪婪 `[\s\S]*?\}`（会停在内部 `}`），须用**大括号配平**定位整个函数
   - 教训：改 patch 脚本后用 vm.Script 验证副本语法，别直接信「应用成功」

---

## 2026-08-01 · 微生物学与免疫学（首次全流程）

### 🐛 Bug 修复

1. **熟悉标签无黄色底（模板自带 bug）**
   - `.badge-familiar{background:var(--color-on-header)8e8;...}` —— `var(--color-on-header)` 后多 `8e8`，值 `#ffffff8e8` 非法 → 背景静默失效
   - 修复：改用 `var(--color-familiar-bg)`（#fffbeb 黄色底），与掌握(红)/了解(蓝)对齐
   - 固化：`rv-builder/scripts/patch-enhance.js` 自动修复

2. **增强能力无进入入口**
   - 对比表/树/速记卡数据都在，但 header 只有「收藏/刷题」，无触发入口
   - 修复：header「收藏」和「刷题」间加「🎯 速览」按钮 → `renderMainEnhance()` 聚合视图
   - 固化：patch-enhance.js 自动添加

3. **render-compare 变量检测缺陷**
   - 正则 `:root\{([^}]*)\}` 无法匹配多行/带空格/含注释的 `:root` → 全部变量误报「未定义」
   - 修复：`[\s\S]*?` 跨行 + 支持空格 + 剥注释
   - 固化：`rv-verifier/scripts/render-compare.js`

4. **主题覆盖导致变量静默缺失**
   - `theme.css` 覆盖 `:root` 时漏了 `--transition-*`，模板其他 CSS 用到 → 过渡动画失效（render-compare 抓住）
   - 修复：补全 3 个 transition 变量
   - 铁律：**覆盖 `:root` 必须保留模板全部变量**，覆盖前核对原始变量清单

### ⚡ 优化

5. **题型入口固定 0 题也显示**
   - 原模板硬编码 choice/truefalse/terminology 三个 tab，0 题也显示占位
   - 优化：按题库实际题型动态渲染，0 题自动隐藏；当前题型无题自动回退
   - 固化：patch-enhance.js + 前端动态

6. **名词解释生成规则**
   - 正确逻辑：**用户给了名词清单（老师固定考点）→ 只用清单补答案，不生成新题；没给 → 才 AI 挑考点生成**
   - 固化：`rv-quiz-designer/SKILL.md` 名词解释专项

### 🏗️ 架构铁律

7. **总体模板永不改动（防臃肿）**
   - 教训：把增强全塞进总体模板源 → 模板越滚越臃肿，其他学科被迫背全部历史 JS
   - 铁律：**增强只在学科副本 `xxx/data/sample/` 做**，总体模板 `samples/` 保持干净骨架
   - 固化：`rv-builder/SKILL.md` + 主编排 SKILL.md + `patch-enhance.js`

8. **模块库「决策→复用」**
   - 教训：头脑风暴选了模块就重新写，浪费
   - 铁律：先查 `manifest.json` 注册表，有就用、无才建；建一次永远在
   - 固化：`rv-module-developer/SKILL.md` + `list-modules.js` + `check-module.js` + `gen-manifest.js`

9. **mastery 分级从资料裁定，非按比例**
   - 教训：派子代理时塞「掌握~50%/isKey 40-60%」导致硬凑定级
   - 铁律：通读资料按「标注+考点+权重」逐条裁决，**禁止用比例反推**
   - 固化：`rv-data-extractor/SKILL.md` 第 4 步

### 🔧 易用性（流程层面）

10. **bash heredoc 转义坑**
    - 教训：含 `\s`/中文/`\f` 的 JS 用 bash heredoc 传 → 反斜杠被吞、正则损坏
    - 铁律：**复杂 JS/正则用 Write 写文件再执行，不经 bash heredoc**

---

## 📌 最近更新索引（最新在前）

> 完整条目在**文件开头**（插入式存储，最新在上）。本索引便于从末尾快速确认更新痕迹。

- 2026-11-27 · 公式标准化贯通主观题：build-math / fill-template / coverage 三处一起认 answer
- 2026-11-27 · 速览 token 闭环：模板 :root 定义 13 个 --cmp-*、theme.css 给 color-mix 派生值、patch 判据改看 token
- 2026-11-27 · 横向滚动条两轮返工：max-content 与写死 92px 都不如 auto + nowrap + 8px padding
- 2026-11-26 · 纯图片教材用 rapidocr-onnxruntime（workbuddy-pdf 缺 OCR 引擎时的可用备选）
- 2026-11-26 · 撤销图片 OCR 参与结构校验：改为只用两个权威库交叉确认，结构对就行，不再引入 OCR 误差源
- 2026-11-26 · 事故记录：模型把次黄嘌呤「想象」成羟基式并写成 ocrSmiles，InChI 归一化互变异构后四级校验全放过，出图与教材不符（应为酮式）
- 2026-11-26 · 出图结构一律取自 PubChem 的 IsomericSMILES/SMILES，逐个验 InChIKey 与完整 InChI；data.json 的 smiles 只作待验证主张
- 2026-11-26 · 发现 ChEBI 的 default_structure.smiles 可能与其自身 InChI 不自洽（CHEBI:17368 少两个氢），库返回的 SMILES 也不可信
- 2026-11-26 · 禁掉 ChEBI 名称模糊匹配：aspirin 被匹到 aspirin-triggered resolvin D4，制造假冲突；改为只认精确同名 + InChIKey 反查
- 2026-11-26 · 错误码定稿：E_PUBCHEM_MISS / E_AUTHORITY_CONFLICT / E_LOCAL_MISMATCH / E_INCHI_MISMATCH / E_SANITIZE / E_RENDER / E_FORMULA / E_PLACEHOLDER / E_OFFLINE
- 2026-11-26 · check-formulas.js F1-F12（+inchi 必填、+source 必填、+禁止残留 OCR 字段）；check-formula-coverage.js C1-C8 同步
- 2026-11-26 · 权威源定型：PubChem（NLM/NIH，1.24 亿结构，InChI 现场计算）定案 + ChEBI（EBI 手工精校，stars=3）否决；CAS Registry 虽最权威但收费闭源、开放子集覆盖不足，不并入判定
- 2026-11-26 · 放弃多源投票方案：投票会把众包源错误一起投进来，且小众化合物永远凑不够票；改为「一个定案源 + 一个否决源」
- 2026-11-26 · 校验升级为四级：L1 RDKit 语法 / L2 化学（Sanitize/价键/片段） / L3 InChIKey / L4 完整 InChI 全串；2025 年 1.76 亿条整合实测到 InChIKey 碰撞，只比 Key 不够
- 2026-11-26 · 离线判定降级：--offline 只核对已存 inchikey 自洽性，退出码 3，verified 不置 true 不出图
- 2026-11-26 · 新增「公式与化学式」全链路：建模标记 → 联网 InChIKey 校验 → 矢量出图 → 构建期内联
- 2026-11-26 · rv-data-builder 第 5.5 步：AI 通读时顺手标 formulas + 正文占位符，占位必须写清待补线索
- 2026-11-26 · scan-formulas.js 降级为可选自查：首版正则把 → · m² 当公式信号，97 卡报出 173 个候选，等于没报
- 2026-11-26 · rv-content-refiner 第 2.5 步：build-formulas.py 以 PubChem 为定案源、ChEBI 为否决源，InChIKey 27 位 + 完整 InChI 全串双判，差一位或差一个字符都拒收
- 2026-11-26 · 互变异构体单独告警：InChI 归一化会让酮式/羟基式同 Key，画法仍需人工核对朝向
- 2026-11-26 · fill-template 引入公式渲染层：chem 内联 SVG、math 出 KaTeX MathML（零字体、零 CDN）
- 2026-11-26 · 修 .formula-figure 的 overflow 组合致图注被裁（overflow-x:auto + overflow-y:hidden）
- 2026-11-26 · 内置 KaTeX（273 KB）与 RDKit 离线 wheel（44 MB）到 vendor/，install.sh 免配置安装
- 2026-11-26 · 新增 docs/DEPENDENCIES.md（依赖明细与体积）与 docs/DISCLAIMER.md（免责与数据来源声明）
- 2026-11-26 · 错题本渲染按题型集合遍历（六类）而非硬编码三类：徽章有数字列表空白的根因
- 2026-11-26 · 错题本入口补齐三处写点（弹窗 / 主区选择 / 主区判断），答错即入册并刷新徽章
- 2026-11-26 · 错题本加载时按题库清洗失效 id，徽章数字与卡片条数恒等
- 2026-11-26 · 错题本卡片标来源题型（wrongbook-src），混合清单可辨认
- 2026-11-26 · 弹窗 labels 提到函数顶层：锁在 choice 分支内会让多选题抛 ReferenceError
- 2026-11-26 · 修复回灌模板：formatTermAnswer / tfAnswerIsTrue / 六题型分支 / token 化徽章
- 2026-11-26 · check-quiz-logic 扩到 35 项，新增错题本完整性 7 项与 labels 作用域 1 项
- 2026-11-26 · 手写标注/截图 PDF 走视觉逐页转写，不交 OCR
- 2026-11-26 · 建模即按 check-explanation 契约写题（填空 ____ / 名解 答案+要点 / 简答分点）
- 2026-11-26 · 章节号对齐即可反查教材书名与覆盖范围
- 2026-08-01 · content-refiner 全覆盖 + 先优化后标记（标记是优化副产物）
- 2026-08-01 · 提取粒度以考点可拆分为准（不以字数硬卡）
- 2026-08-01 · 结构化 = 条理清晰有思路（content-refiner 子 agent 提示词）
- 2026-08-01 · 模块联动必须同步更新（禁「只改一方」）
- 2026-08-01 · 概念分级只用三档，isKey 非第四种标签
- 2026-08-01 · 习题解析必须 AI 生成实质解析（禁「答案：X」空转）
- 2026-08-01 · content-refiner 必须出题前做（不可跳过后补）
- 2026-08-01 · 模块化模块在模板填充模式不可用（需模板版适配）
- 2026-08-01 · 临时文件一律存 data/temporary（全员知晓契约）
- 2026-08-01 · 头脑风暴须 AI 主动提候选模块（用户只确认）
- 2026-08-01 · 概念卡数量从资料裁定（不设上下限）
- 2026-08-01 · 增强标记格式规范（树禁箭头/速记分行/块内 \n）
- 2026-08-01 · 习题去重功能 / 知识点去重（AI 判断） / 全面项目审查

## 如何持续成长

每次使用后，把发现的通用问题按上面格式追加到本文件，并固化进对应 skill/脚本。skill 家族因此持续演进、越来越好用。
