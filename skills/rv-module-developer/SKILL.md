---
name: rv-module-developer
description: 模块与交互组件开发（双轨成长型）。支持「通用模块入库」（过 check-module + manifest.json 跨学科永久复用）与「学科专属创意组件内联」（路线 B 自由发挥，不被去学科术语限制）。
---
> **护栏必读**：执行前先读 `<review-page-skill>/docs/GUARDRAILS.md`（第一部分通用核心护栏必守）。

# 模块与交互开发（rv-module-developer）

> **定位（双轨并行）**：
> 1. **通用复用模块（入库沉淀）**：跨学科通用的学习能力（如翻卡、对比、自测、时间轴、闯关等），遵循统一 `RV.modules` 接口，经 `check-module.js` 审查并由 `gen-manifest.js` 登记进 `modules/manifest.json` 永久复用。
> 2. **学科专属创意组件（路线 B 直接内联）**：高度贴合当前学科的定制玩法（如物理参数滑块仿真、化学反应机理步进、医学病例鉴别台、法条要件推演器、编程代码对照沙盒），**无需强行剥离学科语境**，直接作为当前页面的定制交互组件集成进 `index.html`，确保单文件离线可用与零报错即可。

## 触发条件

- 由主编排调度（subject-review-generator 第 3 步头脑风暴「模块决策」之后）——**主要入口**
- 独立调用：`/rv-module-developer` + 模块需求描述
- 用户资料有现有模块未覆盖的特殊需求时

## 输入

- 模块需求描述（做什么、放哪、依赖谁）
- 参考：模块库现有模块 + `<同级skill:subject-review-generator>/modules/manifest.json`（注册表：每个模块的 name/desc/deps/events/added）+ 家族根 `<review-page-skill>/samples/` 模板家族网页（`基础模板-*.html` 等，最大代码来源）

## 输出

- 新增/修改的模块 JS 文件（遵循统一接口）
- 自动更新 `<同级skill:subject-review-generator>/modules/manifest.json`（注册表，本 skill 或 assemble.js 触发）

## 工作流程

0. **先判归属（通用入库 vs 学科定制内联）**：
   - 先跑 `node <同级skill:subject-review-generator>/scripts/list-modules.js` 查看已有公共模块库：已有合适能力可直接复用或二次增强。
   - 若构思的新玩法**强依赖当前学科特质**（如特定公式模拟器、病例诊断台、协议抓包演示），优先走 **学科定制内联模式**：直接随路线 B 页面一并开发与打包，只需满足单文件离线、走主题色变量（对比度 ≥4.5:1）、移动端可用与零报错，无需强改写成抽象通用模块。
   - 若新玩法**具备跨学科通用价值**，则按下方 1–6 步规范开发并沉淀入公共模块库。
1. **先查复用**：读 `<同级skill:subject-review-generator>/modules/manifest.json` 注册表 + 家族根 `<review-page-skill>/samples/` 下的基础模板与成品网页（当前含 `基础模板-复习页-v3.html`，含 `RV-TEMPLATE`/数据占位结构，是最大代码来源）是否已有可提取/改造的实现；能提取就不新写
2. **新写规范**：严格遵循接口
   ```js
   ;(function () {
     'use strict'
     var RV = window.RV = window.RV || {}
     RV.modules = RV.modules || {}
     RV.modules['模块名'] = {
       name: '模块名',
       deps: ['依赖模块'],      // 必须在模块库存在
       init: function (ctx) { /* 挂 API、监听事件 */ },
       render: function (ctx) { /* 渲染 DOM 到 ctx.dom.xxx */ }
     }
   })()
   ```
3. **接口约定**：
   - DOM 一律经 `ctx.dom.xxx` 操作。**ctx.dom 由 rv-core 的 buildCtx 启动时自动填充母版容器**（`headerActions / searchWrap / appSidebar / sidebarMask / appMain / appDetail / detailTitle / detailActions / detailBody / detailFooter / detailClose / hamburger / brandName`），模块**禁止自行 `document.getElementById`**。新增容器时需在 frame.html 与 rv-core 的 dom 映射两处同步登记
   - 数据经 `ctx.data`；状态经 `ctx.state`；持久化经 `ctx.store` / `ctx.saveAll()`
   - 模块间通信经 `ctx.event.emit/on`（事件契约：answer:wrong / answer:correct / **mastery:change** / fav:toggle / fav:change / nav:select / concept:select / view:change / search:change / wrong:change / quiz:launch；**完整契约以 `<同级skill:subject-review-generator>/scripts/check-module.js` 的 CONTRACT 数组为准，此处为速览**）
   - **self 声明规则**：方法内引用模块自身（`self.xxx`）时，必须在**该方法体开头**第一行声明 `var self = this`——init 里的 self 不会泄漏到 render/open/next，漏声明会抛 `ReferenceError: self is not defined`
   - 禁止循环依赖
4. **自动审查（必做，入库关卡）**：`node <同级skill:subject-review-generator>/scripts/check-module.js <新模块.js>`——自动校验语法 / IIFE+RV.modules 注册名与文件名一致 / deps 存在 / 无 getElementById / 无学科术语 / 无外部资源 / **无硬编码 #hex 色值**（FAIL 级）。**FAIL 则拒绝入库，修到 PASS 为止**（事件契约/数据契约注释缺失为软警告）
5. **自动登记（必做，永久入库）**：`node <同级skill:subject-review-generator>/scripts/gen-manifest.js`——扫描模块库自动把新模块写进 `manifest.json`（desc/deps/events/added 日期），幂等、旧登记日期保留。**此后任何 skill 生成网页时，assemble.js 自动按注册表校验并调用它**
6. **注册冒烟**：`node -e "global.window=global;require('<同级skill:subject-review-generator>/modules/rv-core.js');require('./新模块.js');console.log(Object.keys(RV.modules))"`——验收：RV.modules 含该模块名，且其 deps 全部已注册（无 undefined）
7. **（可选）** 调 `code-review` 审查代码质量

> **成长闭环**：以上 4→5 步即「自动审查 + 自动保存」。模块一经入库，永久存在于 `modules/` + `manifest.json`，跨会话、跨学科可复用；即使某次组装没选中它，注册表里也始终记得它。

## 阶段自检（流程末尾必做，PASS 才入库）

- **审查**：check-module.js 退出码 0（FAIL 不入库）
- **登记**：manifest.json 已含新模块（gen-manifest.js 幂等，旧登记日期保留）
- **冒烟**：RV.modules 含该模块名且 deps 全部已注册（无 undefined）
- **FAIL → 修到 PASS 为止，禁止带病入库**

## 质量要求

- 无外部依赖（CDN/框架一概不用）
- **无学科术语硬编码**（性味/归经等禁止出现），全部走通用概念
- 注释用中文
- 与现有模块代码风格一致（IIFE + RV.modules + 事件驱动）
- **必须通过 check-module.js 全部检查**（FAIL 不入库）
- **模块数据契约规范（跨模块共享数据必定义）**：新模块若产生**跨模块共享数据**（如进错题本的条目、供其他模块识别的状态对象），必须在模块 JS **头部注释**定义统一数据格式（字段名/类型/用途/消费方），字段全通用（无学科术语）；示例：duel 模块的「鉴别题」`{type:'duel', id, conceptA, conceptB}` 供错题本渲染识别。**禁止**在模块里默默产生其他模块不认识的散格式数据（会导致错题本等不识别）
- **联动同步更新铁律（防「只改一方」bug）**：开发/修改模块 JS 时，**凡是与之联动的 JS 必须同步更新**，禁止单独改一方——
  - 模块产生共享数据 → **消费方同步改**（如 duel 改鉴别题格式，错题本渲染/识别必须同轮更新）
  - 模块改样式 → **渲染逻辑同步改**（CSS 与 JS 一起；UI 全部走主题变量，禁硬编码色值）
  - 模块有模块化版 + 模板版 → **两套实现同步改**（ctx 版 + 模板版行为一致）
  - **验证**：改完跑 check-module + 渲染测试，确认消费方能识别新数据/样式生效；联动方未更新 = 未完成
- **UI/UX 统一规范（新模块必守）**：新模块视觉统一走主题 `:root` 变量（色值/圆角/阴影/字体），**禁止在 JS 里硬编码 `#hex` 色**；交互优化——触控目标 ≥40px、清晰入口/退出按钮、状态反馈（进度/选中态）、空状态占位提示

## 协作

- 可调 `code-review` / `superpowers-systematic-debugging`（遇 bug）
- 提取来源模板家族：家族根 `<review-page-skill>/samples/` 下的基础模板与成品网页（如 `基础模板-*.html` 及含 `RV-TEMPLATE` 标记的单文件页面）
- 审查/登记：`<同级skill:subject-review-generator>/scripts/check-module.js` + `<同级skill:subject-review-generator>/scripts/gen-manifest.js`（本 skill 与 assemble.js 共用）
