# 依赖明细（DEPENDENCIES）

> 本文件说明技能家族运行所需的**全部外部依赖**：哪个、什么版本、干什么用、多大体积、怎么装、缺了会怎样。
>
> 设计原则：**安装即用，装完不需要再配任何东西**。所有需要联网下载的东西都已经放进 `vendor/`，`install.sh` 只做本地拷贝与离线安装，不访问任何包仓库。

---

## 一、总表

| # | 依赖 | 版本 | 用途 | 体积 | 许可证 | 安装方式 | 缺失时的行为 |
|---|---|---|---|---|---|---|---|
| 1 | **Node.js** | ≥ 18（开发验证于 22.22） | 全部 `.js` 脚本运行 | 运行时自带 | MIT | 用户环境需自备 | 流程无法启动，直接报错退出 |
| 2 | **KaTeX** | 0.19.1 | LaTeX → MathML，页面公式排版 | **268 KB** | MIT | 已内置 `vendor/katex/katex.min.js` | 公式降级为 `<code class="formula-raw">` 原样显示，页面不崩 |
| 3 | **RDKit** | 2026.9.2 | SMILES → 二维结构式 SVG、InChIKey / InChI 计算与化学校验 | **25.4 MB**（wheel） | BSD-3-Clause | 已内置 `vendor/wheels/`，`install.sh` 离线安装 | 化学结构式无法校验与出图；纯公式类学科不受影响 |
| 4 | **NumPy** | 2.5.5 | RDKit 的硬依赖 | **12.6 MB**（wheel） | BSD-3-Clause | 同上 | 同上 |
| 5 | **Pillow** | 13.0.0 | RDKit 出 PNG 位图时着色（页面用 SVG 不经过它） | **7.3 MB**（wheel） | MIT-CMU | 同上 | 只影响 PNG 导出，SVG 正常 |
| 6 | **Python** | 3.9 ~ 3.13 | 跑 `build-formulas.py` 与 `render_chem.py` | 运行时自带 | PSF | 用户环境需自备 | 化学结构式链路不可用 |
| 7 | **PubChem PUG REST**（主源 / 定案） | 在线服务 | 查询标准结构：SMILES / InChI / InChIKey / 分子式 | — | 公共领域数据（US NLM/NIH） | **无需 API Key、无需注册** | 校验无法进行；脚本报 `E_PUBCHEM_MISS` 并退出码 2 |
| 7b | **ChEBI REST**（质量源 / 否决） | 在线服务 | 手工精校结构复核，`stars=3` 为人工审核过 | — | 开放数据（EMBL-EBI） | **无需 API Key、无需注册** | 降级：跳过复核（报告标注），不影响已通过主源判定的条目 |
| 7c | **UniChem REST** | 在线服务 | 按 InChIKey 反查 ChEBI 等库的登记情况 | — | 开放数据（EMBL-EBI） | **无需 API Key** | 降级：ChEBI 反查失败只走名称匹配 |
| 8 | **Edge / Chrome** | ≥ 109 | 页面视觉验收、PNG 截图（可选） | — | 系统自带 | 可选 | 只影响自动化验收，不影响产出页面 |

**内置总量**：约 **45 MB**（KaTeX 268 KB + 三个 wheel 45.3 MB）。

> RDKit 只提供 Windows x64 / CPython 3.13 的 wheel。**其他平台或 Python 版本请改用在线安装**：
> `pip install rdkit`（macOS / Linux 官方提供对应轮子），装好后本家族的脚本无需任何改动。

---

## 二、内置资源清单

```
subject-review-generator/
├── vendor/
│   ├── katex/
│   │   └── katex.min.js              # KaTeX 0.19.1 UMD 构建，构建期 require
│   └── wheels/
│       ├── rdkit-2026.9.2-cp313-cp313-win_amd64.whl
│       ├── numpy-2.5.5-cp313-cp313-win_amd64.whl
│       └── pillow-13.0.0-cp313-cp313-win_amd64.whl
```

`build-formulas.py` 通过 RDKit 完成两件事，缺一不可：
- `Chem.MolFromSmiles` + `inchi.MolToInchiKey` —— 从 SMILES 算出结构指纹，用于与 PubChem 比对
- `rdMolDraw2D.MolDraw2DSVG` —— 出矢量结构图

`fill-template.js` 通过 KaTeX 完成一件事：
- `katex.renderToString(latex, {output:'mathml'})` —— 构建期把 LaTeX 转成浏览器原生可渲染的 MathML，产物页面**不需要** KaTeX CSS、**不需要**字体文件、**不发起**任何网络请求

---

## 三、安装

### 3.1 标准安装（推荐）

```bash
bash install.sh                      # 装到 ~/.claude/skills
SKILL_DIR=/path/to/skills bash install.sh   # 或指定目标
```

`install.sh` 会依次完成：

1. 拷贝家族根（`docs/` + `samples/`）→ `$SKILL_DIR/review-page-skill/`
2. 拷贝全部 13 个核心技能目录 → `$SKILL_DIR/`（零外部第三方技能依赖）
3. **检测 RDKit**：已装则跳过；未装则用 `subject-review-generator/vendor/wheels/` 里的本地 wheel 离线安装（`pip install --no-index --find-links`）
4. 打印依赖自检结果（KaTeX 是否可 require、RDKit / Schemdraw / JDK 是否可用）

全程不访问网络。

### 3.2 只装 KaTeX（不需要化学功能时）

`vendor/katex/katex.min.js` 是单个文件，直接放在与原位对应的位置即可，无其他依赖。

### 3.3 手动装 RDKit（非 Windows / 非 3.13）

```bash
pip install rdkit
```

---

## 四、依赖自检

```bash
# KaTeX 能否 require
node -e "const k=require('./subject-review-generator/vendor/katex/katex.min.js');console.log('KaTeX',k.version)"

# RDKit 能否 import 并算 InChIKey（苯应为 UHOVQNZJYSORNB-UHFFFAOYSA-N）
python -c "from rdkit import Chem;from rdkit.Chem import inchi;print(inchi.MolToInchiKey(Chem.MolFromSmiles('c1ccccc1')))"

# PubChem 连通性（返回 JSON 即通）
curl -s "https://pubchem.ncbi.nlm.nih.gov/rest/pug/compound/name/benzene/property/InChI,InChIKey/JSON"
# ChEBI 复核通路
curl -s "https://www.ebi.ac.uk/chebi/backend/api/public/es_search/?term=benzene&size=3"
```

三项全通 = 化学链路可用。只有第 1 项通 = 只能出公式，不能出结构式。

---

## 五、不内置、也不依赖的东西

| 看似需要 | 实际不需要 | 原因 |
|---|---|---|
| KaTeX 字体（上百个 woff2） | 不需要 | 走 MathML 输出，浏览器用系统数学字体渲染 |
| `katex.min.css` | 不需要 | 同上 |
| 任何 CDN | 不需要 | 产物页面零外链，双击即开 |
| npm 包管理器 | 不需要 | 所有 JS 脚本只用 Node 内置模块 |
| 在线化学绘图服务 | 不需要 | RDKit 本地出图，结构数据不外传 |
| PubChem API Key | 不需要 | PUG REST 公共端点免鉴权 |
| 化学结构式图片素材 | 不需要 | 从 SMILES 现场渲染矢量图 |

---

## 六、体积与仓库说明

- `vendor/wheels/` 共 45.3 MB，是仓库体积的主要来源。
- 若你的 Git 托管对单仓库体积敏感，可以：
  - 用 `git lfs track "vendor/wheels/*.whl"` 转为 LFS 管理；
  - 或在 `.gitignore` 排除 `vendor/wheels/`，改用 `pip install rdkit` 在线安装（本家族脚本无需任何改动）。
- 除 wheel 外，其余全部为纯文本文件（JS / PY / MD / HTML），diff 可读。

---

## 七、第三方许可声明

| 组件 | 许可证 | 说明 |
|---|---|---|
| KaTeX | MIT | 允许商用、修改、再分发，需保留版权声明 |
| RDKit | BSD-3-Clause | 允许商用与再分发，需保留版权声明与免责条款 |
| NumPy | BSD-3-Clause | 同上 |
| Pillow | MIT-CMU | 同上 |
| PubChem 数据 | 公共领域（US NLM） | 数据可自由使用；引用时建议注明来源为 PubChem |

各组件原始许可证文本随包分发位置：
- KaTeX：<https://github.com/KaTeX/KaTeX/blob/main/LICENSE>
- RDKit：<https://github.com/rdkit/rdkit/blob/master/license.txt>
