# Template Kit — 统一 v3 Soft UI 模板结构件与扩展组件手册

> **核心铁律**：所有复习页均基于本目录编译出的 `samples/基础模板-复习页-v3.html`，100% 沿用统一的 Soft UI CSS、三栏布局、知识卡、掌握度三档竖线、筛选轨滑块、六类题型、错题本与正文原位穿插增强。
>
> 学科扩展组件（在第 3 步头脑风暴由 Agent 提出并经用户确认后启用）**只允许通过 `window.RV_KIT` 插槽挂载，并直接复用 `styles/06-creative-slots.css` 预置样式基类与 `01-tokens.css` 变量**，严禁破坏原模板的视觉统一性。

## 一、目录结构

### 1. 样式结构件 `styles/`
| 文件 | 职责 | 扩展组件使用约定 |
|---|---|---|
| `01-tokens.css` | 全部 Soft UI 设计变量（主/辅/底色、`--elev-*`、`--space-*`、`--ease*`、掌握度色、13 个 `--cmp-*` 速览 Token） | 任何局部样式**一律引用这里定义的 CSS 变量**，严禁硬编码脱离主题的色值 |
| `02-layout-shell.css` | 三栏 Grid、顶栏、搜索伸缩、侧栏章节树与模式切换 | 禁止覆写破坏 |
| `03-cards-mastery.css` | 知识卡片网格、掌握度 3/2/1 竖线徽章、筛选轨滑块、右侧详情面板 | 禁止覆写破坏 |
| `04-quiz-modal-responsive.css` | 六类题型列表、判分态、错题本、刷题弹窗、响应式断点 | 禁止覆写破坏 |
| `05-enhancements-formulas.css` | 对比表/树/流程/速记卡 + KaTeX MathML（`<annotation>` 隐藏 + `nowrap`）+ 化学 SVG 容器 | 禁止覆写破坏 |
| `06-creative-slots.css` | **扩展组件统一样式积木**（`RV-KIT-STYLES: v3`）：侧栏 `.sidebar-creative-section` / `.sidebar-creative-tab`、顶部紧凑控制条 `.rv-toolbar`、主从双栏 `.rv-lab-split`（`align-items:start` 零白洞）、卡片网格 `.rv-lab-grid` / `.rv-lab-card`、独立药丸流 `.rv-chip-group` / `.rv-chip-btn`、步骤条 `.rv-stepper` / `.rv-step-btn`、Soft UI 滑块 `.rv-slider-row`、横向对比条 `.rv-bar-list`、数值格 `.rv-kpi-row`、图形舞台 `.rv-svg-stage`、聚焦结论条 `.rv-insight`、统一表格 `.rv-table-wrap` / `.rv-table`（`.is-active` 主题高亮）、联动按钮 `.rv-link-btn`、详情微组件 `.rv-detail-widget` | **形态完全由 Agent 按学科自由设计**，布局与视觉直接复用这组通用积木即可实现零白洞与全主题统一 |

### 2. HTML 壳体 `partials/`
- `shell.html`：标准三栏壳体，**顶栏右上角 `.header-actions` 固定仅保留「收藏」「刷题」两个按钮**；侧栏内置 `#sidebarCreativeTabs` 互动实验室区（全部实验室/互动台统一由此进入），预留 `/*__CREATIVE_CSS__*/` 与 `/*__CREATIVE_JS__*/` 槽位（无扩展组件时自动隐藏）。

### 3. 运行时脚本 `scripts/`
- `01-data-state.js` ~ `08-events-boot.js`：核心数据、存储、搜索、侧栏、主区、详情、刷题弹窗、事件与启动。
- `09-creative-kit.js`：`window.RV_KIT` 组件插槽引擎（仅开放 `registerTab` 左侧栏入口与 `registerDetailWidget` 详情联动；主区标题自动复用 `.main-header` / `.main-title` / `.main-subtitle`；严禁向右上角顶栏注入按钮）。

---

## 二、学科扩展组件规范写法

将组件写在 `xxx/data/temporary/creative/` 下的 `.js`（如需少量补充样式可同目录放 `.css`，且必须全用 `:root` 变量）：

```js
;(function () {
  if (!window.RV_KIT) return;

  RV_KIT.registerTab({
    id: 'kinetics-lab',
    icon: '📈',
    label: '曲线实验室',
    badge: '互动',
    title: '米氏方程与抑制剂实时曲线实验室',
    subtitle: '拖动参数滑块观察双曲线与双倒数直线变化，点击下方按钮联动右侧知识卡。',
    render(container, kit) {
      return `
        <div class="rv-lab-card">
          <div class="rv-lab-card-title">
            <span>参数控制</span>
            <button type="button" class="rv-link-btn" data-open="k1">查看对应知识卡 →</button>
          </div>
          <div class="rv-chip-group">
            <button type="button" class="rv-chip-btn active" data-mode="ctrl">无抑制</button>
            <button type="button" class="rv-chip-btn" data-mode="comp">竞争性</button>
          </div>
          <div class="rv-control-group" style="margin-top:12px;">
            <label class="rv-slider-row">
              <span>Vmax 上限</span>
              <input type="range" min="40" max="160" value="100">
              <span class="rv-slider-val">100</span>
            </label>
          </div>
          <div class="rv-kpi-row" style="margin-top:12px;">
            <div class="rv-kpi-box">
              <div class="rv-kpi-label">表观 Vmax'</div>
              <div class="rv-kpi-value">100.0</div>
            </div>
          </div>
        </div>
        <div class="rv-lab-card">
          <div class="rv-lab-card-title"><span>对照矩阵</span></div>
          <div class="rv-table-wrap">
            <table class="rv-table">
              <thead><tr><th>类型</th><th>Km</th><th>Vmax</th></tr></thead>
              <tbody><tr><td><button type="button" class="rv-link-btn">竞争性抑制</button></td><td>↑ 增大</td><td>— 不变</td></tr></tbody>
            </table>
          </div>
        </div>
      `;
    },
    onMount(container, kit) {
      // 绑定交互事件；可调用 kit.openConcept(id) 联动右侧详情面板
    }
  });
})();
```

---

## 三、标准构建命令

```bash
# 1. 日常出页（唯一标准流程：第 8 步 patch-enhance → 第 9 步 fill-template，有组件时加 --creative）
node <rv-builder>/scripts/patch-enhance.js \
  xxx/data/sample/基础模板-复习页-v3.html \
  --theme xxx/<学科名>/theme.css \
  --modules "<config.modules>"

node <subject-review-generator>/scripts/fill-template.js \
  xxx/data/sample/基础模板-复习页-v3.html \
  xxx/data/processed/data.json \
  xxx/<学科名>/index.html \
  [--creative xxx/data/temporary/creative]

# 2. 维护重建空壳基础模板（仅在修改 template-kit/ 源码后执行）
node <subject-review-generator>/scripts/build-from-kit.js --out-template
```
