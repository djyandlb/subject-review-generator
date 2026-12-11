# Template Kit — 可拆解复用的 v3 Soft UI 模板结构件目录

> **核心原则**：无论走「路线 A 稳健兜底」还是「路线 B 原模板创意扩展」，复习页**统一沿用本目录的 Soft UI CSS、三栏布局、知识卡、掌握度三档竖线、筛选轨、六类题型与错题本**，保证不同学科的复习网页观感高度统一。
>
> 创意模式**不从头重造网页**，而是**在原模板页面上用 `window.RV_KIT` 插槽扩展**（例如新增侧栏互动实验 Tab：动态曲线图、对比矩阵、机制步进器、详情页微交互挂件等）。

## 目录结构地图（Agent 按需查阅）

### 1. 样式结构件 `styles/`
| 文件 | 职责 | 创意模式用法 |
|---|---|---|
| `01-tokens.css` | 全部 Soft UI 设计变量（主/辅/底色、`--elev-*`、`--space-*`、`--ease*`、掌握度色、13 个 `--cmp-*` 速览 Token） | 写自定义创意样式时**一律引用这里的 CSS 变量**，严禁硬编码裸色 |
| `02-layout-shell.css` | 三栏 Grid、顶栏、搜索伸缩、侧栏章节树与模式切换 | 保持不动，确保整站框架观感统一 |
| `03-cards-mastery.css` | 知识卡片网格、掌握度 3/2/1 竖线徽章、筛选轨滑块、右侧详情面板 | 保持不动，确保知识卡与重要度体系统一 |
| `04-quiz-modal-responsive.css` | 六类题型列表、判分态、错题本、刷题弹窗、响应式断点 | 保持不动，确保刷题与错题体验统一 |
| `05-enhancements-formulas.css` | 对比表/树/流程/速记卡 + KaTeX MathML（`<annotation>` 隐藏 + `nowrap`）+ 化学 SVG 容器 | 保持不动，复用公式与结构式排版治理 |
| `06-creative-slots.css` | 创意模式原生视觉基类（`.rv-creative-view`、`.rv-creative-hero`、`.rv-lab-grid`、`.rv-lab-card`、`.rv-slider-row`、`.rv-chip-btn`、`.rv-kpi-row`、`.rv-svg-stage`、`.rv-detail-widget`） | 创意组件直接套这些类名，外观天然与 Soft UI 融为一体 |

### 2. HTML 壳体 `partials/`
- `shell.html`：标准三栏壳体，侧栏内置 `#sidebarCreativeTabs` 互动实验室入口区，并预留 `/*__CREATIVE_CSS__*/` 与 `/*__CREATIVE_JS__*/` 构建槽位（无创意插件时自动隐藏，与经典 v3 完全一致）。

### 3. 运行时脚本 `scripts/`
- `01-data-state.js`：数据结构占位（`KNOWLEDGE_CATEGORIES`、`QUESTION_BANK`）与 `state`
- `02-dom-data-storage.js`：DOM 引用、数据查询、收藏/错题/进度持久化
- `03-search-filter.js`：搜索、模糊匹配、掌握度筛选
- `04-render-sidebar.js`：侧栏渲染（知识点树 + 六类题型 + 动态渲染创意 Tab）
- `05-render-main.js`：主区渲染（知识卡列表 + 题库视图 + 创意 Tab 路由）
- `06-render-detail.js`：右侧详情面板（全六类相关题跳转 + 创意 Detail Widget 挂载）
- `07-quiz-modal.js`：六类题型刷题弹窗与判分
- `08-events-boot.js`：事件监听、全局快捷键、初始化
- `09-creative-kit.js`：**`window.RV_KIT` 创意插槽引擎**

---

## 路线 B 创意插件写法（零侵入挂载在原模板上）

将学科创意代码写在工作目录 `xxx/data/temporary/creative/` 下的 `.js`（及可选 `.css`）文件中：

```js
// 示例：新增一个「曲线实验」侧栏 Tab + 在指定知识卡详情底部挂一个联动入口
;(function () {
  if (!window.RV_KIT) return;

  RV_KIT.registerTab({
    id: 'kinetics-lab',
    icon: '📈',
    label: '曲线实验室',
    badge: '互动',
    title: '米氏方程与抑制剂实时曲线实验室',
    subtitle: '拖动参数滑块观察 V0-[S] 与双倒数曲线变化，保持与复习卡同一套 Soft UI 视觉。',
    render(container, kit) {
      return `
        <div class="rv-lab-grid">
          <div class="rv-lab-card">
            <div class="rv-lab-card-title"><span>参数控制</span></div>
            ...
          </div>
        </div>
      `;
    },
    onMount(container, kit) {
      // 绑定滑块 / 按钮交互；可调用 kit.openConcept('k1') 在右侧滑出知识卡详情！
    }
  });

  RV_KIT.registerDetailWidget({
    id: 'jump-to-lab',
    match: (concept) => /米氏|抑制/.test(concept.title),
    render: (concept) => `
      <div class="rv-detail-widget-title">📈 关联互动实验</div>
      <button type="button" class="rv-link-btn" data-open-lab>在曲线实验室中动态演练 →</button>
    `,
    onMount(el, concept, kit) {
      el.querySelector('[data-open-lab]')?.addEventListener('click', () => kit.switchTab('kinetics-lab'));
    }
  });
})();
```

## 构建命令（一条命令产出单文件）

```bash
# 1. 重建空壳基础模板（更新 samples/基础模板-复习页-v3.html）
node <subject-review-generator>/scripts/build-from-kit.js --out-template

# 2. 路线 A（稳健兜底：纯原模板 + 主题 + 数据）
node <subject-review-generator>/scripts/build-from-kit.js \
  --data xxx/data/processed/data.json \
  --theme xxx/<学科名>/theme.css \
  --out xxx/<学科名>/index.html

# 3. 路线 B（原模板创意扩展：沿用原模板全部 CSS/知识卡/题库 + 注入学科创意插件目录）
node <subject-review-generator>/scripts/build-from-kit.js \
  --data xxx/data/processed/data.json \
  --theme xxx/<学科名>/theme.css \
  --creative xxx/data/temporary/creative \
  --out xxx/<学科名>/index.html
```
