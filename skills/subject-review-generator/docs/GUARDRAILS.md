# 护栏与成长清单（GUARDRAILS）

> **本文件是持续成长的活文档，全程唯一单线、全部必守（无分模式豁免）**：
> - **第一部分 · 核心数据、科学与工程护栏**：数据完整、科学零幻觉、判分准确与工程底线。
> - **第二部分 · v3 统一模板与扩展组件专项护栏**：三栏 Soft UI 骨架、主题变量闭环、增强标记与扩展组件 CSS 挂载/视觉统一红线。
> - **第三部分 · 学科扩展组件设计范式（持续成长）**：记录实践中验证过、适合在原模板上通过 `RV_KIT` 挂载的高价值互动组件范式。
>
> **成长写入规则（永不断号）**：所有条目保留原始永久编号（便于与 `EVOLUTION.md` 互相追溯）。新踩到通用坑从 **`#81`** 起顺延追加至对应分区；新沉淀可复用好范式从 **`P4`** 起顺延追加至第三部分。

---

## 第一部分 · 核心数据、科学与工程护栏（全流程必守）

- **`#1`** **总体模板 `samples/` 永不改且必须是空壳**——默认骨架 **`基础模板-复习页-v3.html`（v3 Soft UI）**：`KNOWLEDGE_CATEGORIES=[]`、`QUESTION_BANK` 六键皆 `[]`、无学科正文、无 `btnEnhance`（速览由 patch-enhance 注入）。侧栏须 `minmax(0,1fr)` + `.app-sidebar{overflow-y:auto}`。增强只在学科副本做。契约见 `samples/TEMPLATE-v3.md`

- **`#2`** **复杂 JS/正则用 Write 写文件执行**，不经 bash heredoc（反斜杠 `\s` 会被吞、中文参数会乱、`\f` 被拒）

- **`#3`** **patch 脚本改完后必须验证**：`node --check` + `vm.Script` 验证目标文件语法，别信「应用成功」的日志

- **`#4`** **Windows CRLF 陷阱**：副本/模板是 `\r\n`，所有字符串匹配用**正则容忍 `\r?\n`**，不用精确 `\n` 字符串

- **`#5`** **内容结构化是「重组」不是「精简」**——详情页 content 分点分层、术语加粗，**不删任何考点**（教辅准确性第一）

- **`#6`** **概念分级只用掌握/熟悉/了解三档，不新立标签**——禁止「必背/高频」等第四种分级标签；isKey 仅作**内部出题覆盖字段**（保证必背考点有题），不是分级、界面不得显示第四种标签；必背/必考考点统一裁为「掌握」。mastery 从资料裁定，禁止按比例硬凑

- **`#10`** **章节排序在数据层完成（解析阶段）**——`categories[]` 顺序 = 资料章节实际顺序，前端直接按数组渲染**不二次排序**；遇到分组重复编号（1,2,4,1,2,3,4,5,7）必须拉通为连续「第一章…第九章」；资料无章节名则自动从第一章编号。固化：`rv-data-builder/scripts/renumber-chapters.js`。**禁止前端猜测排序**（如 sortCategoriesByOrder 已被移除）

- **`#10b`** **习题去重**——资料里重复出现的题必须合并成一道（精确/近似重复都查），不放两份。固化：`rv-data-builder/scripts/dedup-questions.js`，解析与出题后都跑

- **`#10c`** **知识点去重 = AI 人工判断，不用脚本**——资料里同一知识点反复出现必须合并成一张卡，但必须由 AI 通读资料判断「真正同一知识点」才合并（脚本相似度会误伤：如「抗原」vs「抗体」内容相关但完全不同，绝不能合并）。**宁多勿误合**

- **`#12`** **概念卡数量从资料裁定，不设上下限**——教材有多少考点提多少卡，禁止在代理 prompt/流程里写「每章 N 张」「宁缺毋滥」之类的数量限制（会硬砍厚教材考点）；也禁止为凑数注水。数量是资料考点密度的自然结果。固化：rv-data-builder 步骤 3

- **`#13`** **长文本主动分段注入（防截断/失败，章节级分批）**——任何长文本创建（概念 content 重构、data.json、题库生成）**主动分批生成、分批写回**，禁止「一次整段注入失败后再分段补救」：分批大小**按章节自然划分**——content-refiner **每章概念一批**（约 20-40 卡）写 `data/temporary/refine-part-N.json` 后 `--import` 合并；quiz-designer **每章题目一批**（完成即写回 data.json）。**章节级分批最稳**：分太碎浪费时间/多次调用，分太大一次超上下文截断

- **`#14`** **AI 生成 JSON 必须校验转义**——AI 建模产出的 data.json 中，content/summary/title 字段的 HTML 富文本可能包含未转义双引号（如 "skip" 病变），**写入后必须用 JSON.parse 验证**，不通过则用脚本修复（参考 `_fix-json*.py` 方案），禁止带语法错误的 JSON 进入后续流程。

- **`#15`** **subcategory 字段必须是 ID 而非名称**——concept.subcategory 引用的是 subcategories[] 中某项的 id（如 "sub-1-1"），不是 name（如 "适应"）。AI 建模时容易写名称，**check-categories.js 会校验引用完整性**，FAIL 必须修正。

- **`#17`** **填空题解析必须识别 `（ ）` 空白标记**——习题文件中填空题常用 `（ ）` 或 `（答案）` 格式，解析器必须识别并提取答案，不能漏解析（会导致填空题题型入口消失）。

- **`#19`** **`box-shadow: 0 0 0 Npx` 画的是外接矩形**——元素没有 `border-radius` 时，聚焦/选中光圈就是一圈直角方框（换成什么颜色都没用）。新增环形高光前先确认该元素（或其同名类规则）有圆角；`check-theme.js` 会把「有环无角」的选择器列出来

- **`#28`** **判分比较必须同类型，跨类型一律先归一化**——判断题 `answer` 在数据层是 `'对'`/`'错'` 字符串，判分却写 `const chosen = parseInt(opt) === 0` 得到布尔值，再 `val === q.answer`，`true === '对'` 恒假、`chosen !== '对'` 恒真，导致**点哪个都判错**。规则：判断题判定一律走 `tfAnswerIsTrue(v)`（兼容 `'对'/'错'`、`'正确'/'错误'`、`'√'/'×'`、`'T'/'F'`、`true/false`、`1/0`），禁用裸 `=== q.answer`。校验：对每道题模拟「点正确 / 点错误」两种操作，重算 class，答对时该按钮必须是 `selected-correct` 且不带 `selected-wrong`

- **`#29`** **每个题型必须在「列表 / 详情 / 刷题」三处都有分支**——本轮刷题弹窗只写了 choice/truefalse/terminology，抽到 multi 只有题干、无选项无提交；fill/essay 连分支都没有。另：展示型题型（名词解释 / 填空 / 简答）的「显示答案」按钮不能带 `quiz-opt` 类掉进判分分支，否则「显示答案」会被当成选项判错。**新增题型时三处同步补，缺一处就是整类题不可用**

- **`#30`** **答案与解析是两个字段，不得互相覆盖；答案展示不得叠加前缀**——`fill-template.js` 曾写 `explanation: q.answer`，把完整答案塞进解析字段，页面于是把同一段文字渲染两遍；再叠加渲染层硬编码的 `<strong>答案：</strong>` 与 `fullAnswer` 自带的「答案：」前缀，就成了双前缀。规则：`explanation` 放精炼解析、`fullAnswer` 放完整答案；名词解释统一走 `formatTermAnswer()` —— 循环剥离重复前缀 → 按「答题要点：」切段 → 要点按 ①~⑩ 或 (1)(2) 拆成 `<ol>`，标签（`答案：` / `答题要点：`）各自独立成行。校验：渲染后每条「答案：」出现次数必须为 1，且 `.term-block` 结构存在

- **`#31`** **错题本必须按题型集合遍历，禁止硬编码三种题型**——`renderMainQuestions` 曾写 `for (const t of ['choice','truefalse','terminology'])`，多选题/填空题/简答题答错进入 `state.wrongBook` 后，列表按这三类查找全部落空，于是**侧栏徽章显示「1」而主区显示「共 0 题 · 错题本为空」**。规则：题型遍历一律走 `QUESTION_TYPE_ORDER`（六类全列）配 `getWrongBookQuestions()`，新增题型只改这一处；`getWrongBookQuestions` 内用 `seen` 去重并保留题库未登记的扩展类型。校验：预置 `wrongBook = [选择题id, 多选题id, 填空题id, 不存在的id]`，重载后徽章数字、`共 N 题`、卡片条数三者必须相等且等于 3，失效 id 被清洗

- **`#32`** **三条判分入口都要写错题本，漏一条就漏收**——写入口共三处：刷题弹窗（choice/truefalse/multi 分支）、主区选择题点选、主区判断题点选。产物曾只在弹窗里写，用户在主区直接点选项时只染色不入册，误以为「错题本坏了」。规则：任何判定为错的路径，紧跟 `addToWrongBook(q.id)`；`addToWrongBook` 内部追加后立刻 `renderSidebar()` 刷新徽章，不等下一次全量渲染。校验：主区点错 → 徽章 +1 → 切错题本该题可见；移除后徽章 -1 且列表同步

- **`#33`** **`const` 声明的作用域就是题型渲染的隐形地雷**——`showQuizQuestion` 里 `const labels` 写在 `if (q._type === 'choice') {` 内部，multi 分支引用 `labels[j]` 直接抛 `ReferenceError: labels is not defined`，抽到多选题时整个弹窗白屏。规则：多分支共用的字母表、题型表、配置表统一提到函数顶层；渲染函数内每个分支只声明自己独占的变量。校验：分别以六种题型各跑一次 `showQuizQuestion()`，控制台零异常

- **`#34`** **公式与化学式在建模那一遍就标完，判定权在 AI 不在正则**——`x=1`、`F=ma`、`ε=0.05`、`α 螺旋`、`ATP` 在文本里长得几乎一样，正则分不出该不该出图；反过来「受迫振动方程为 …」这种叙述式里藏着必须独立排版的式子，正则也认不出来。规则：rv-data-builder 第 5.5 步跟着建模通读顺手标记 `concept.formulas`，正文插 `[[math:id]]` / `[[chem:id]]` 占位符；`scan-formulas.js` 只作可选自查，**不当关卡、不进退出码**。校验：`check-formulas.js` 退出码 0（结构合法、id 全局唯一、占位必须有 note）

- **`#35`** **化学结构式只认一个定案源 + 一个否决源，不做众包投票**——结构身份是事实问题，不是意见问题。投票会把众包源的错误一起投进来，且小众化合物永远凑不够票。规则：**PubChem 定案**（美国 NLM/NIH 官方，1.24 亿结构，InChI 由结构现场计算而非人工录入）；**ChEBI 否决**（EMBL-EBI 手工精校，`stars=3` 为人工标注并审核通过，覆盖窄但质量最高）。ChEBI 有该条目而 InChI 与主源不符 → `E_AUTHORITY_CONFLICT` 拒绝出图，交人工裁决。CAS Registry 虽为公认最权威（2.9 亿物质），但收费闭源无免费 API，开放子集 CAS Common Chemistry 仅约 50 万常见物质，覆盖不足，不并入判定。校验：拿一个 PubChem 与 ChEBI 命名有歧义的化合物跑，必须报冲突而不是二选一

- **`#36`** **「同一物质」与「同一画法」是两件事，而画法必须由库定，不能由人猜**——InChI 对互变异构做归一化，酮式 `O=c1[nH]cnc2[nH]cnc12` 与羟基式 `Oc1ncnc2[nH]cnc12` 的 InChIKey 与完整 InChI 完全一致，但画出来不一样（一个环上 C=O，一个顶部 OH）。所以「校验通过」只等于「同一个物质」，不等于「画对了」。规则：出图结构一律取自 PubChem 的 `IsomericSMILES`，不设「原文优先」的余地；查次黄嘌呤，两库都登记酮式（6-oxo），出图就是酮式。校验：次黄嘌呤出图必须是六元环上 C=O，出现 OH 即失败

- **`#37`** **公式渲染走 MathML，不走 KaTeX HTML 输出**——KaTeX 的 HTML 输出依赖上百个 woff2 字体文件，单文件页面没法内联（体积爆炸），外链 CDN 又违背「双击即开、零部署」。MathML 由浏览器用系统数学字体原生渲染，产物零外部依赖。规则：`fill-template.js` 统一 `katex.renderToString(latex, {output:'mathml'})`；公式解析失败降级为 `<code class="formula-raw">` 并打警告，不让整页崩。校验：目标浏览器（Edge/Chrome 109+）打开含分式、根号、上下标、希腊字母的公式，无源码裸露、无方框乱码

- **`#38`** **结构式 SVG 容器禁止 `overflow-x:auto` 配 `overflow-y:hidden`**——这一组合会生成裁剪容器，把图注下半截切掉（实测咖啡因图注「咖啡因 · C8H10N4O2」被切一半）。规则：`.formula-figure` 不设 overflow，横向溢出交给内部 `svg{max-width:100%}` 处理。校验：截图放大看图注上下边缘是否完整

- **`#39`** **只比 InChIKey 27 位不够，必须再比完整 InChI**——InChIKey 是 InChI 的哈希压缩，理论上有碰撞；2025 年一次覆盖 PubChem + ChEMBL + eMolecules 共 1.76 亿条的大规模整合**实测到 InChIKey 碰撞**并改用完整 InChI 重建流水线。规则：`build-formulas.py` 的 L3 比 InChIKey、L4 比标准 InChI 全串，两级都过才 `verified=true`；任一不过报 `E_INCHI_MISMATCH`。校验：脚本往 data.json 写回时必须落 `inchi` 字段，`check-formulas.js` F11 / `check-formula-coverage.js` C6 都会拦住只有 Key 没有 InChI 的条目

- **`#40`** **出图用的结构只能从权威库取，不许外部喂；库自己给的 SMILES 也要验**——踩过两次坑。第一次：让建模阶段填「教材配图 OCR 出来的结构」并优先用它出图，结果模型按名称想象出一个互变异构体写得像真的（次黄嘌呤写成羟基式），而 InChI 对互变异构做归一化，酮式与羟基式的 InChIKey 与完整 InChI 逐字符相同，四级校验全部放行，画出来与教材不符。第二次：ChEBI 的 `default_structure.smiles` 是「代表性结构」写法，次黄嘌呤 `CHEBI:17368` 的 smiles `O=c1ncnc2ncnc12` 算出 `UYLWKSJTHLRFBX`（少两个氢），与它自己的 `standard_inchi_key` `FDGQSTZJBFJUBT` 都不是同一个分子。规则：`data.json` 的 `smiles` 只作待验证主张、不参与出图；渲染候选只从 PubChem 的 `IsomericSMILES` / `SMILES` 里挑，逐个验 Key 与 InChI，第一个真正对得上的才用；三者冲突时以完整 InChI 为准。校验：次黄嘌呤必须出酮式（六元环上 C=O），出现 OH 即失败

- **`#41`** **模型不许生成 SMILES，只许用库返回值**——提示词工程消不掉结构幻觉，这是化学 Agent 领域反复验证的结论；已落地的实现（ChemVision、ChemAgent 影子实验室）都是同一套分工：模型负责理解意图与翻译名称，结构本体一律来自权威库或确定性计算。规则：建模阶段 `smiles` 一律留空，由 `build-formulas.py` 从 PubChem 取值写入并回写 `inchikey` / `inchi` / `source`；模型不参与结构字符串的任何一次书写。校验：`check-formulas.js` F11 要求非占位条目必须有 `source`，F12 禁止残留 `ocrSmiles`/`sourceImage`，交付前 grep data.json 任何 `smiles` 都应能在 PubChem 复现

- **`#42`** **离线判定不算通过**——`--offline` 只能核对已存 `inchikey` 与本地 SMILES 是否自洽，无法与权威库比对，也无法做两库交叉确认。规则：离线模式下所有条目降级为 `offline_partial`，脚本退出码 3（非 0），`verified` 不置 true、不出图。校验：断网跑一次必须退出码 3 且报告写明「离线判定不得用于最终交付」

- **`#43`** **ChEBI 名称检索禁止模糊匹配**——`aspirin` 的模糊结果第一条是 `aspirin-triggered resolvin D4`（C22H32O5），拿它去比会报一个根本不存在的「两库冲突」，把好结构拦下来。ChEBI 的名字大量是学名（阿司匹林登记为 acetylsalicylic acid），俗名查不到属正常。规则：`chebi_by_name` 只接受 `ascii_name` 精确同名；查不到就走 `chebi_by_key` 按 InChIKey 反查（UniChem，精确）。校验：阿司匹林必须通过并命中 `CHEBI:15365`，不得报 `E_AUTHORITY_CONFLICT`

- **`#44`** **互变异构体不设「人工选画法」的余地，由库决定**——InChI 归一化让酮式与烯醇式同 Key，谁都能声称「我这是同一个物质」。规则：查次黄嘌呤，PubChem 与 ChEBI 都登记酮式（6-oxo），出图就是酮式，不因为「羟基式看着眼熟」换一种；页面需要另一种画法时，由人在正文说明，不靠自动流程猜。校验：碱基类（次黄嘌呤/黄嘌呤/尿酸）出图必须都是酮式，环上出现 OH 即失败

- **`#45`** **结构式「身份」由库定，「画法」要跟课件对齐，不一致就并列出图**——第 36 条定的是「画法不许人猜」，但没说清「库的画法与课件画法冲突时怎么办」。InChI 对互变异构做归一化：别嘌醇酮式 `O=C1NC=NC2=C1C=NN2` 与 4-羟基式 `OC1=NC=NC2=C1C=NN2` 的 InChIKey 与完整 InChI 逐字符相同，四级校验全放行，可画出来一个环碳 `=O`、一个环顶 `—OH`；页面出酮式、课件画羟基式，学生看到的就是「两个不同的分子」，直接判定画错。规则：**身份**以权威库为准（必须 InChI 全串相同才算同一物质），**画法**以课件为准；两者不一致时两张图并排都给——先「标准登记画法（库）」，再「教材/课件画法」，正文写明互变异构关系与判读判据（**看 H 的归属，不是只看氧**）。课件画法用 RDKit 锁死双键：`Chem.Kekulize(mol, clearAromaticFlags=True)` → `rdDepictor.Compute2DCoords(mol)` → `drawOptions().prepareMolsBeforeDrawing = False`；取向要与课件一致时对 conformer 做 `x → −x` 镜像。校验：出图后逐原子核对课件截图；该条目 InChI 全串必须与权威库条目相同。**禁止**因「四级校验通过」跳过画法比对；**禁止**为对齐画法手写未经 InChI 复核的结构。

- **`#46`** **多分子并排禁止继承单分子的 `prepareMolsBeforeDrawing=False`**——该开关会一并关掉 `DrawMolecules` 的坐标平移，两个结构叠在同一原点，`=O` 与 `OH` 叠成 `OOH`、图例文字压成一团，肉眼极易误判为「结构画错」。规则：只有单分子出图才关它（为锁死 Kekulé 双键位置）；多分子并排要么各自单独出图再横向拼接，要么保留默认 `prepare`（结构已 `clearAromaticFlags`，重画不会移动双键）。校验：并排图每个分子落在各自画格内，图例零重叠。

- **`#48`** **`math` 及其后代一律 nowrap，但表格宽度永远写 100%，不写 max-content**——两件事要分开看：`overflow-wrap:anywhere` + `table-layout:fixed` 是给长英文串准备的，用在 MathML 上会把每个 `mi`/`mo`/`mn` 当断点，`T_n=2π√(m/k)` 被拆成「Tn = 2 / π√ m / k」四行竖条，必须禁掉；但救它的手段不能是 `width:max-content` —— 表格会按内容铺到 430px，而容器只有 365px，凭空多出 65px 横向滚动条，可那些文字本来就能折行，用户得白滚一次才能看全右侧。规则：全局 `math,math *{white-space:nowrap;overflow-wrap:normal;word-break:keep-all}`；含公式表格 `table-layout:auto;width:100%` 贴合容器，浏览器自己把可折的内容折掉；只有某列存在 `min-content` 就超过容器宽的公式（nowrap 不可拆）时，表格才被撑出容器、由 `.cmp-scroll` 承担滚动 —— 那种滚动才是必要的。校验：遍历全部知识点详情面板，任何 `overflow-x:auto` 容器都不得出现「内容可折行却仍溢出」的 `scrollWidth > clientWidth`

- **`#49`** **表示含义的下标用正体，表示变量的用斜体**——斜体大写 `I` 与斜体小写 `l` 在小字号下几乎同形，`f_I`（惯性力）被读成 `fl` 是真实发生过的误读。规则：`I`（inertia）/`D`（damping）/`s`（spring）/`P`（perturbation）/`eff`/`max` 这些**标签性下标**写 `\mathrm{}`；`n`（阶数）、`i`/`j`（质点编号）、`x`/`y`（坐标）这些**变量性下标**保持斜体。校验：生成的 MathML 里 `f_{I}` 必须是 `<mi mathvariant="normal">I</mi>`，不得是裸 `<mi>I</mi>`

- **`#51`** **`<annotation>` 里的原始 LaTeX 要显式隐藏，保留 HTML 的转义要按标签深度配平**——两个坑都出在「摘要」这种混排 HTML 的文本字段上：(a) KaTeX 的 MathML 在 `<semantics>` 里带 `<annotation encoding="application/x-tex">`，装的是原始 LaTeX，规范上不渲染，但复制、截图、换一个渲染器都可能把它当正文吐出来，摘要里就冒出一段 `f_{\mathrm{I}}=-m\ddot u`；(b) 用非贪婪正则 `/<span class="formula-inline">[\s\S]*?<\/span>/` 去寄存公式段，而一条公式实际是 `formula-inline > katex > math` 三层嵌套 span，非贪婪在第一个 `</span>`（katex 那层）就收工，末尾的 `</span>` 落进转义变成 `&lt;/span&gt;`，摘要里飘出一段可见的 «/span» 且标签未闭合。规则：`math annotation,math annotation *{display:none!important}` 钉死；任何「保留公式 HTML、其余转义」的函数必须从 `<span` / `</span>` 计数做深度配平，归零才截断，不得依赖非贪婪正则。校验：97 个摘要的 `innerText` 里 grep `\frac|\sqrt|\mathrm|\ddot` 必须为 0，`innerHTML` 里不得出现 `&lt;/span&gt;`

- **`#52`** **`[[math:id]]` 要展开整棵数据树，不能只认 stem / options / explanation**——模板里大量字段是直接拼 HTML 的，术语卡和简答卡就是 `q.answer` 直插；构建期漏展开哪个字段，页面上就以原文 `[[math:c2-9-m1]]` 露出来。规则：`fill-template.js` 拿到 data 后做一次深度展开 —— `answer` / `fullAnswer` 走 plain 模式（行内 MathML，避免块级 `figure` 把卡片撑开），其余字段走 HTML 模式；跳过 `formulas` 子树（存的是 LaTeX 源）与 `id` / `cardId` / `type` / `chapter` 等纯标识字段。配套：`check-formula-coverage.js` 的引用扫描也必须覆盖 `answer`，否则只在答案里出现的公式会被 C5 判成「已定义但无人引用」。校验：填空题 11 / 名词解释 16 / 简答题 14 逐张展开后，答案区 `innerText` 里 `[[` 出现次数为 0，公式节点数大于 0

- **`#53`** **推送/拉取的代理只认本机当前注入的那一个，两路都不通就停下来问人**——`git config --global http.proxy` 里写死的端口是上一次开代理软件的残留（例：`127.0.0.1:7897` 属于 Clash，Clash 一关就全线 `Failed to connect to github.com:443 over proxy ...`），而本机真正可用的是环境变量 `HTTP_PROXY` / `HTTPS_PROXY`。规则：① 不在 git config 里钉死代理，让它继承环境变量，没有环境变量时 git 自然走直连；② 探测顺序固定为「环境变量代理 → 直连」，任一通则执行；③ 两条都不通，终止进程并明确告知已试过哪两条通道、探测目标是谁，等确认后再说，禁止自行枚举端口盲试。固化：`scripts/net-probe.sh`（`./scripts/net-probe.sh push origin main`，退出码 `3` 即「需要人介入」）

---

## 第二部分 · v3 统一模板与扩展组件专项护栏（全部必守）

> 所有复习页均基于 `基础模板-复习页-v3.html`，以下条目全部必守；新增学科扩展组件须通过 `window.RV_KIT` 插槽挂载并遵守本节全部视觉统一护栏。

- **`#7`** **增强标记【对比表】【树】【流程】【速记】原文必须剥离**（`stripEnhanceMarkers`），否则详情页显示两遍

- **`#8`** **主题覆盖 `:root` 必须保留模板全部变量**（漏 `--transition-*` 会动画静默失效；v3 另须保留 `--elev-*` / `--space-*` / `--ease*`，否则 Soft UI 与列表过渡塌掉）

- **`#9`** **速览模式（enhance）侧边栏保持知识点导航**——`renderSidebar` 三态判断，否则点侧边栏跳习题页

- **`#11`** **新增组件/标题样式必须融入现有主题**——走 CSS 变量、淡色底+主色字、克制不突兀；禁止「直愣愣摆上去」（如渐变胶囊/大块阴影）。模仿现有 `.sidebar-heading` 的克制感

- **`#16`** **CSS 变量覆盖必须全覆盖**——theme.css 的 `:root` 必须包含模板使用的**全部** CSS 变量（不只是模板 :root 中定义的那些），模板 CSS 中可能引用更多变量（如 `--color-primary`/`--font-body`/`--text-main` 等）。**覆盖前先用 grep 提取模板所有 `var(--xxx)` 引用，确保一一对应**，否则 render-compare.js 会报 CSS 变量缺失。

- **`#18`** **换主题 ≠ 只改 `:root`**——模板里有一批「浅色主题专用」的硬编码字面量，改变量完全管不到：白描边（`border:1px solid rgba(255,255,255,.9~.95)`）、白玻璃底（`background:rgba(255,255,255,.55)` / `#fff`）、白内高光（`box-shadow:inset 0 1px 0 rgba(255,255,255,.7~.85)`）、白文字投影（`text-shadow ... rgba(255,255,255,.6)`）、冷色焦点（`rgba(37,99,235)` / `rgba(147,197,253)` / `#2563eb`）、白色渐隐起点（`rgba(255,255,255,0)`）。**必须用同一选择器（或更具体选择器）在后位逐条覆盖**。固化：`<同级skill:rv-verifier>/scripts/check-theme.js`，未覆盖会非 0 退出，**页面验收必跑**

- **`#20`** **渐隐遮罩在深色底上会露出方块**——`linear-gradient(90deg,rgba(255,255,255,0),var(--bg-card))` 的起点是「白色透明」，浏览器按预乘 alpha 插值，中间段比卡片更暗，卡片右下角就出现一块 2.75em×1.5em 的方块。v3 的 `.concept-card-summary` 根本没做 `-webkit-line-clamp`（不截断），遮罩只会把真正的末几个字刷淡 → **直接 `display:none`**；若确实要保留，起点必须写 `rgba(底色的 RGB, 0)`。同色渐变只是治标，关掉才治本

- **`#21`** **对比表标题只写「甲 vs 乙」**——渲染器按 `vs` / `与` 切列名，标题里带说明性括号（如「肝素 vs 华法林（给药途径 vs 起效）」）会把括号内的 `vs` 也当分隔符，表头错列；列名段数还必须等于「数据列数 − 1」。说明性文字并进正文。固化：`check-enhance.js`

- **`#22`** **`config.modules` 在模板模式下只有一部分真的生效**——`patch-enhance.js` 不装配 `modules/*.js`：模板内置（`favorites`/`mastery`/`card-browser`/`search`/`detail-panel`/`navigation`/`choice`/`truefalse`/`quiz`/`wrongbook`/`rv-core`）天然存在，标记驱动（`comparison`/`tree`/`flashcard`）靠 content 里的 `【】` 块，**其余（`duel`/`guess`/`selfcheck`/`lesion-card`/`stage-timeline`）必须另写 patch 脚本**。传 `--modules` 时 patch-enhance 会打印核对结果，出现「模板模式不支持」就不要当成已启用。**另：`multi`/`fill`/`terminology`/`essay` 是题库六键的题型名，不是模块，写进 modules 会被报「未知模块」——题型入口由 `QUESTION_BANK` 动态生成，不进 modules**

- **`#23`** **增强标记已改为按需恰当穿插模式（取消强制覆盖率与独立速览入口）**——历史版本曾因顶栏存在「速览」聚合页而强制 `isKey` 必加增强块；自 `#68` 取消顶栏「速览」按钮并升级正文微结构化 + 原位穿插渲染后，`check-enhance-coverage.js` 默认仅做五类分布统计与过度堆砌预警（需要就加，0 块亦正常通过），避免为了凑覆盖率而生成空壳速记卡。

- **`#24`** **深色主题下的浅色渐变容器（徽章/胶囊/tag）必须整条重写**——模板里 `.app-detail-content .badge-master` 等写成 `background:linear-gradient(180deg,#fff5f5 0%,var(--color-master-bg) 100%)`，近白起点在深底上形成「粉白胶囊 + 亮字」，实测对比度仅 2.52:1（AA 需 4.5:1）。**`check-theme.js` 的六类规则扫不到这种「渐变里的近白 hex」**，必须人工 grep `#fff5f5`/`#fffbeb`/`#eff6ff`/`#f8fafc` 等近白色，把整个 `background` 换成「本色 RGB 低透明度渐变 + 更亮的文字色」，改完算一次 WCAG 对比度（目标 ≥4.5:1）

- **`#25`** **`--color-primary` 是前景色，禁止当背景填充**——模板里 `.enh-cmp-head{background:linear-gradient(115deg,var(--color-primary),…)}` 在浅色主题下是深蓝底白字（正常），深色主题下 primary 翻成亮青 `#7dd3fc`，近白字压上去只剩 1.48:1。根因是把语义色当底色，换主题时语义反转。**规则：所有带色底一律用 `color-mix(in srgb, var(--color-accent) N%, transparent)` 派生，并抽成 `--cmp-*` token**（表头/表头行/首列/斑马纹/悬停/流程/速记各一枚），规则里只写 `var(--cmp-*)`，换主色即整体跟随。校验：改完复算 WCAG ≥4.5:1，并用原模板跑一次浅色对照（token 应回到原值、观感零变化）。另：`check-theme.js` 六类规则扫不到「亮底 + 浅字」同色系互撞，此项必须人工验。**「样式已就绪」的判据必须是 token 在不在，不是 `.cmp-wrap{` 在不在**——v3 模板自带旧版对比表样式，按旧样式判定跳过注入，token 就永远进不了产物，theme.css 覆盖随之失效；判定改看 `--cmp-head-bg`，缺则注入，且 `theme.css` 的 `:root` 必须同时给出这组 token 的 `color-mix` 派生值，两头齐了才闭环

- **`#26`** **主题注入只能逐条 upsert，不能整体替换 `:root`**——`patch-enhance.js` 原实现 `out.replace(tplRoot, themeRoot)` 会让主题未声明的变量在产物里消失，使用处变 `var(<未定义>)` → 透明背景（本轮速览 token 就这样被吞）。解析主题 `:root` 时**先剥 `/* */` 再按 `;` 切分**，否则「注释 + 紧随其后的第一条声明」会整条丢失

- **`#27`** **渲染端输出的类名必须与 CSS 选择器成对**——渲染用 `cmp-scroll`/`cmp-table`，CSS 若只写 `enh-cmp-scroll`/`enh-cmp-table`，三列表格在 340px 面板里被 `overflow:hidden` 裁掉右侧；树/流程/速记整块用内联 style 会让 `.enh-tree-row.lvl-*` 成为死代码。**渲染端输出语义类，样式交给 token；仅保留交互依赖的内联属性**（`fc-a` 的 `display` 靠 `style.display` 翻转，抽走会让首次点击失效）

- **`#47`** **公式进对比表之前先寄存成占位，剥标签之后再还原**——对比表 / 分类树 / 流程 / 速记这些增强块只吃纯文本，入口第一句是 `content.replace(/<[^>]+>/g,' ')`，KaTeX 出的 `<math>` 一剥就只剩一串无格式字符，表格里 `T_n=2π√(m/k)` 于是被窄列按字拆成「Tn = 2 / π√ m / k」四行竖条。规则：进增强块之前先把 `<math>…</math>` 整段寄存、换成私用区占位（`\uE000n\uE000`），剥完标签、转义完再原样还原；`escHtml` 出口统一做一次还原，占位符不含 `& < > " '`，转义不会动它。校验：对比表含公式时 `cmp-table math` 元素数 ≥ 1，页面里看不到 `\frac` / `\sqrt` 之类源码

- **`#50`** **首列行标题用 nowrap 自适应，别写死像素下限**——`table-layout:auto` 下 `.cmp-key{width:22%}` 只是建议值，22% × 365px ≈ 80px，5 个汉字加 padding 28px 装不下，「恢复力表达」会被折成「恢复力表 / 达」。但改成写死 `min-width:92px` 又过头：首列最长只有 4 个字的表（「柔度法与刚度法」那种三列）被凭空撑宽，整表 388px 撞 365px 容器，白多一条 23px 滚动条。规则：`.cmp-key` / `th.cmp-key` 用 `min-width:0;white-space:nowrap`，让它按自身文本取宽（5 字 ≈ 91px、4 字 ≈ 78px）；含公式表格的左右 padding 收到 8px，覆盖残余的 min-content 溢出。不要用 `word-break:break-all` 硬塞，那会把公式一起拆。校验：20 张对比表逐个量 `offsetWidth` 与 `closest('.cmp-scroll').clientWidth`，全部不溢出；首列每个 `td.cmp-key` 的 `offsetHeight` 等于单行行高

- **`#54`** **扩展组件 CSS 必须完整挂载且 100% 沿用 v3 Soft UI 视觉语言**——踩过四连坑：(1) `.sidebar-creative-section` 漏掉 `padding: 0 var(--space-4) var(--space-4)` 且按钮未复刻 `.sidebar-category`/`.sidebar-qtab` 实体卡，导致侧栏扩展入口贴死左边线、与上方章节树错位割裂；(2) 滑块 `input[type="range"]` 只写 `accent-color` 未重写 `-webkit-slider-runnable-track` / `thumb`，在 Windows 下变成难看的粗黑原生条；(3) 表格未走 `.rv-table-wrap` + `.rv-table`（复用 `--cmp-*`）且首列按钮未设 `white-space:nowrap`，把文字挤成三行竖条；(4) 扩展组件跳过 `fill-template.js` 导致统一样式未挂载或丢掉 `patch-enhance.js` 速览能力。规则：一律走 `patch-enhance.js` → `fill-template.js --creative`，组件 DOM 强制使用 `06-creative-slots.css`（`RV-KIT-STYLES`）预置类名，主区标题走 `.main-header`，严禁内联硬编码脱离主题的色值。校验：`check-quiz-logic.js` 自动检查 `RV-KIT-STYLES` 挂载、侧栏 padding、自定义滑块与 `.rv-table` 规则。

- **`#55`** **换 `--color-accent` / `--color-header` 必须同步更新 `--accent-rgb` / `--header-rgb`**——模板全站悬浮态、阴影、侧栏图标底色、焦点环均依赖 `rgba(var(--accent-rgb), ...)` 与 `rgba(var(--header-rgb), ...)`；若 `theme.css` 只改了 `--color-accent` 没改 `--accent-rgb`，半个页面仍残留默认蓝色阴影，出现「半蓝半青」割裂。规则：`theme.css` 尽量成对提供 `-rgb` 三元组，`patch-enhance.js` 与 `build-from-kit.js` 亦自动从 hex 推导并补写 `--accent-rgb` / `--header-rgb`；`body` 顶部渐变走 `color-mix(in srgb, var(--bg-card) 38%, var(--bg-page))`，禁止硬编码 `#e8edf5`。

- **`#56`** **禁止给 `.concept-card-summary` 盖 `::after` 渐隐伪元素**——无论起点是 `rgba(255,255,255,0)` 还是 `transparent`（等价于黑色透明 `rgba(0,0,0,0)`），在浅色/带色主题卡片右下角都会形成一块肉眼可见的灰暗矩形色差块（短摘要下尤其突兀）。规则：彻底移除 `.concept-card-summary::after`，改用原生 `display:-webkit-box; -webkit-line-clamp:3; -webkit-box-orient:vertical; overflow:hidden`。校验：`check-quiz-logic.js` 自动拦截 `.concept-card-summary::after` 渐隐规则。

- **`#57`** **知识卡异步过渡动画切视图前必须取消，严防知识卡串进题目页**——`transitionKnowledgeList()` 通过 300ms `setTimeout` 与 `transitionend` 异步往 `dom.mainContent` `appendChild(.concept-grid)`；若用户在 300ms 内切到「题目」「实验室」或「速览」，未取消的定时器会直接把整片知识卡网格塞到题目列表底部。规则：保存定时器句柄，提供 `cancelKnowledgeTransition()`，所有非 knowledge 渲染入口与模式切换先调它；`applyNew()` 开头检查 `token !== knowledgeAnimToken || state.sidebarMode !== 'knowledge'` 直接中止。校验：`check-quiz-logic.js` 强制检查。

- **`#58`** **从实验室/速览点侧栏任意导航入口（章节、小节、搜索、收藏）必须立刻切回知识卡**——此前 `.sidebar-subcategory` 点击分支漏写 `state.sidebarMode = 'knowledge'; state.activeCreativeTab = null; syncModeToggleUI()`，导致在互动实验室点击侧栏小节毫无反应；另从实验室点已展开章节时不得把该章误折叠。规则：章节头、小节、收藏、搜索全入口统一重置 `sidebarMode='knowledge'`、`activeCreativeTab=null` 与 `btnEnhance.active`。校验：`check-quiz-logic.js` 强制检查。

- **`#59`** **横向滚动容器禁止裸写 `overflow-x:auto`（防幽灵竖向滚动条）**——按 CSS 规范，仅设 `overflow-x:auto` 会把默认的 `overflow-y:visible` 隐式提升为 `overflow-y:auto`；MathML 分式/上下标或表格单元格哪怕只比行框高出 1px，就会在右侧画出难看的竖向滚动条（`▲ ▮ ▼`）。规则：`.formula-eq`、`.enh-cmp-scroll`/`.cmp-scroll`、`.rv-table-wrap` 一律写 `overflow-x:auto; overflow-y:hidden`，且 `.formula-eq` 留足垂直 `padding:6px 4px` 与 `line-height:1.8` 防裁切；外层 `.app-detail` 改为 `overflow:hidden`（仅内层 `.app-detail-content` 负责滚动）。校验：`check-quiz-logic.js` 自动检查。

- **`#60`** **电路图（模电/数电）统一走内置 `render-circuit.py`（零安装 `schemdraw`），严禁出现任何白色填充块**——画电阻框、电压源圆圈或空心端钮时若偷懒用 `fill="#ffffff"` 盖住穿过元件的导线，在深色/透明背景下内部会变成刺眼的白色实心块。规则：① 统一使用内置 `rv-content-refiner/scripts/render-circuit.py`（自动加载 `vendor/wheels/schemdraw-*.whl`，默认 `STYLE_IEC` 国标矩形电阻 + `bgcolor='none'`），通过 `formulas.circuit[]` 与 `[[circuit:id]]` 接入构建管线；② 所有图形必须**真透明**（导线在元件边缘精准断开，元件内部 `fill:none`，无背景 `<rect>`），网页内联默认用 `currentColor` 自动适配浅/暗主题；③ `check-formulas.js`、`check-formula-coverage.js`、`check-quiz-logic.js` 三关强制拦截含 `fill:white` / `fill:#fff` / `fill:bg` 的脏电路 SVG。

- **`#61`** **第 3 步头脑风暴是强制暂停点（Hard Stop），并用 `export-content.js` 机器加锁防跳过**——此前 `rv-data-builder/SKILL.md` 文末写「PASS 才交付 `rv-content-refiner`」，叠加「开场零提问」与「自动推进」，导致 Agent 产出 `data.json` 后顺着下游指引直接冲进第 4 步，跳过头脑风暴且替用户默认决定。规则：① `rv-data-builder` 结束必须交回主编排第 3 步，严禁直通 `rv-content-refiner`；② 第 3 步展示提案后必须立即停止本轮工具调用等待用户回复，确认后写入 `config.brainstormConfirmed = true` 与 `config.theme`；③ `rv-content-refiner/scripts/export-content.js` 导出前强制校验这两个字段，缺失直接退出码 2 拦截。

- **`#62`** **复杂电路严禁盲画——有原图优先真透明提取，重绘必须过「元件清单 + 标签碰撞 + 视觉并排对比」三关**——真实事故：三级阻容耦合反馈放大电路（图 3）被 Agent 盲写 `schemdraw` 重绘，直接漏画旁路电容 `Ce2`、反馈电阻 `Rf` 绕飞乱交叉、`Re2` 标签叠线、三极管极性错乱，且画完未与原图对比。规则：① 源文档含原图时，先由 `rv-doc-extractor/scripts/extract-media.py` 拆出原图，再由 `render-circuit.py` 走 `sourceImage` 一键抗锯齿去白底真透明化（连圆圈和电阻框内部全透明），100% 忠于原卷；② 仅无原图的极简模型（≤6 元件）或有视觉复核能力时才允许 `schemdraw` 重绘，且必须填 `components[]` 过 `E_MISSING_COMPONENT`（防漏元件）与 `E_LABEL_OVERLAP`（防字重叠），有原图时自动生成左右并排对比页 `circuit-check/<id>-compare.html` 供视觉核验；③ 纯文本 Agent 严禁盲画复杂电路。

- **`#63`** **数学公式全量防漏：禁止用 `<sub>` + `/` 手打裸公式，且不得因同卡已有 1 条公式就放过剩余裸公式**——真实事故：模电「减法运算电路」卡片中，`Rf/R1 = R3/R2`、`uo = (Rf/R1)(ui2 − ui1)`、`uo = -(Rf/R1)ui1 + (R3/(R2+R3))·(1+Rf/R1)·ui2` 全以纯文本 `<sub>` 与 `/` 裸打在正文中，未被转为 MathML。根因有三：(1) `scan-formulas.js` 曾写 `!declaredByConcept.has(cid)`，只要同卡标过 1 条公式就放过剩余 10 条；(2) `rv-content-refiner` 重构补写的推导式无人回扫；(3) `check-formula-coverage.js` 只查定义↔占位闭环，不查正文裸公式残留。规则：① 短匹配条件/关系式用 `"display":"inline"` 放进 `formulas.math[]`，独立推导用块级，严禁手打 `<sub>`+`/`；② `scan-formulas.js` 先剥除已有 `[[math:id]]` 再逐表达式查漏；③ `check-formula-coverage.js`（C10）与 `check-quiz-logic.js` 双关强制拦截正文/题库残留的高置信度裸公式（不过直接 FAIL）。

- **`#64`** **支持正文按需多块穿插 + 标准多列表格 `【表格:标题】` + 正文原生 `<table>` 自动套模板**——真实痛点：① 多列演进/参数表不是二元 `A vs B` 对比，硬写裸 `<table>` 进正文缺少模板卡片样式且首列压成竖条；② 旧版 `patch-enhance.js` 的 `treeRe`/`flowRe`/`fcRe` 漏写 `/g` 循环且限制「一卡同类最多一个」。规则：① 新增 `【表格:标题】`（首行表头、后续数据行，自动复用 `.cmp-wrap`/`.cmp-table` 样式）；② 五类标记（对比表/表格/树/流程/速记）全部支持按需原位穿插，**遵循顺序性与恰当性——需要就加、不强求、禁止每卡堆砌或重复包装**；③ `06-render-detail.js` + `05-enhancements-formulas.css` 自动把正文原生 `<table>` 包裹进 `.cmp-wrap.detail-table-wrap > .cmp-scroll > .cmp-table`。

- **`#65`** **根除模板冷蓝/冰蓝白硬编码残留 + 全链路强制同步 `--accent-rgb`/`--header-rgb`（换暖色/任意主题零串蓝）**——真实痛点：换用暖米色/赭橙等非蓝主题后，顶栏/侧栏/详情栏顶部渐变、卡片投影、卡片 hover 底色与焦点反应光晕仍透出默认冷蓝色。根因有三：(1) `template-kit/styles/` 中 `--elev-1..4`、`--elev-card`、`--soft-edge`/`--panel-edge` 写死了深海蓝 `rgba(15,39,68,...)`，`.app-sidebar`/`.app-detail`/`.app-detail-header`/`.sidebar-category.active`/`.modal-header` 写死了冷蓝白 `#fafbfd`/`#f5f8fc`/`#f8fafc`，`--bg-card-hover` 写死了冰蓝白 `#fcfdff`，`--color-understand-bg` 写死了 `#eff6ff`，`.concept-card-star` 写死了冷灰 `#c9d0d8`；(2) `patch-enhance.js`/`build-from-kit.js` 仅合并首个 `:root` 且仅支持 `#hex` 推导 RGB；(3) `patchEntry()` 的 `out.replace` 曾命中文件头注释中的 `.btn-quiz:hover` 导致 `.btn-enhance` 样式写进注释。规则：① 源模板全部冷蓝字面量改为 `rgba(var(--header-rgb),...)` 与 `color-mix(in srgb, var(--bg-card) ..., ...)`，卡片 hover 光晕按掌握度（master/familiar/understand/accent）各自派生；② `patch-enhance.js`/`build-from-kit.js` 合并全部 `:root` 并支持 hex/rgb/rgba/gradient 自动推导 RGB，`fill-template.js` 输出前再做一次 RGB 令牌兜底同步；③ `check-theme.js` 新增冷蓝白字面量与 `--accent-rgb`/`--header-rgb` 失步硬拦截（不过直接 FAIL）。

- **`#66`** **根治单选题答案扎堆 A + 六类题型「表述严谨准确、格式整体连贯」的解析规范与前端统一排版**——真实痛点：① LLM 顺序生成选项时极易把正确答案全塞进 A（索引 0），刷题失去测验意义；② 解析要么敷衍写「B/C/D 不符合」，要么格式死板地机械逐项拆解 A/B/C/D、硬套多段固定方括号标签导致阅读疲劳；填空/简答在主列表里曾漏渲染 `explanation`。规则：① `rv-quiz-designer` 要求六类题型均使用**准确规范的专业书面语**（严禁口语化/大白话），以**整体连贯的 1～3 句**直陈核心依据与关键辨析，用 `**专业术语/关键限定词**` 适度加粗，**禁止格式死板的逐项拆分或强制硬套多段【标签】**，按选项实质内容说理减少裸字母依赖；② 新增 `rv-quiz-designer/scripts/balance-options.js` 自动均衡单选 A/B/C/D 分布（跳过位置锁定项、安全重映射字母、保护专业术语）；③ `check-explanation.js` 与 `check-quiz-logic.js` 双关硬拦单选占比 >40%/45%、连续 ≥4/5 同字母、敷衍排错与过短解析，并对大面积机械逐项拆分给出可读性提醒；④ `template-kit` 的 `formatExplanation()` 负责整洁呈现连贯段落与 `**加粗**` 重点（温和兼容可选分段），且在主列表与刷题弹窗全量展示全部六类题型解析。

- **`#67`** **跨学科正文微结构化铁律（必留精炼「概述：」作记忆点，消灭实心文字墙）**——真实痛点：旧版 `rv-content-refiner` 要求「重复概念名大标题 + `<p>（空行）</p>` + 整节塞入单 `<p>`」，导致数理/生医/人文各科详情页都出现 5～8 行实心大段文字墙、6 行长概述墙、定义/算例/易错点混杂与裸下划线变量（`a_j`/`v_j`）。规则：① 废除正文重复大标题与 `<p>（空行）</p>`，**每张卡必须以精炼 `<p class="detail-lead"><strong>概述：</strong>...</p>` 开篇**（1～2 句、≤80 字，作为更简洁、准确、方便的全局记忆点）；② 全学科按逻辑功能拆为 2～4 个 `<h4>` 小节，小节下用「**领起词**：1～2 行严谨书面短句」列表（复杂项用二级嵌套 `<ul>`），易错警示用 `.detail-warn` 视觉区分，100% 保真全部考点且严禁口语化；③ `04-quiz-modal-responsive.css` 与 `06-render-detail.js` 升级详情页 `<h4>` / `.detail-lead` / `.detail-warn` / 二级 `ul ul` 排版样式（`.detail-lead` / `.detail-warn` 仅用纯净柔和圆角底色，禁止给圆角盒单边加粗 `border-left` 产生弧形括号畸变；`.app-detail-content ul` 设为 `list-style:none; padding-left:14px`（二级 `ul ul` 设 `padding-left:16px`）去除黑圆点同时保留清晰缩进层次）；④ 新增 `rv-content-refiner/scripts/check-prose-structure.js` 机器拦截巨型实心段（>240 字或 >160 字占比 >25%）、无分层长正文、`<p>（空行）</p>`、裸下标变量，并核查首段精炼 `概述：`。

- **`#68`** **取消顶栏「🎯速览」独立入口 + 增强块正文原位穿插渲染 + 「需要就加、不强凑」恰当性原则**——真实痛点：① 正文微结构化后，顶栏「🎯速览」入口多余；② 旧版 `patch-enhance.js` 用 `stripEnhanceMarkers()` 将全部增强块扒离并硬堆到卡片最底部，破坏知识点自然阅读顺序；③ 为满足旧覆盖率指标强凑空壳速记卡（如只列「限制 / 修饰 / 应用」三词）反成视觉噪音。规则：① `patch-enhance.js` 默认不再注入顶栏「🎯速览」按钮与 `renderMainEnhance`（仅 `--with-overview` 显式开启）；② 新增 `renderContentWithEnhancements()` 实现**原位穿插渲染**——增强块写在正文哪一节，就在该精确位置渲染为对应 Soft UI 组件；③ 增强块回归「**需要就加，不需要不加（0 块正常）**」的顺序性与恰当性原则，`check-enhance-coverage.js` 默认不再强卡 `isKey` 或覆盖率下限。

- **`#69`** **彻底根治详情栏宽表「一字竖排」惨案：废除 `table-layout:fixed` + `overflow-wrap:anywhere`，扁宽表自动转置 + 真宽表首列冻结横滚**——真实事故：8 列 × 2 行的「阈值调整对各量的影响」表硬塞进 ~360px 详情栏，旧 CSS `table-layout:fixed` 锁死 100% 宽度并叠 `overflow-wrap:anywhere`，把 `TP` 劈成 `T/P`、`TPR（召回率）` 劈成 8 行单字竖排。规则：① `05-enhancements-formulas.css` 中 `.cmp-table` 改用 `table-layout:auto; min-width:100%`，表头 `white-space:nowrap`，单元格 `word-break:normal; overflow-wrap:break-word; min-width:72px~86px`，首列 `position:sticky; left:0` 冻结，宽表由外层 `.cmp-scroll` 顺滑横向滚动（≥4 列标题栏附带轻量 `↔ 可横向滑动` 提示）；② `patch-enhance.js` 渲染 `【表格】` 时对「列数 ≥5 且数据行 ≤3」的扁宽表自动转置为 2～4 列纵向对照表；③ `rv-content-refiner` 明确窄详情栏表格「列少行多（理想 2～4 列）」原则。

- **`#70`** **互动实验室「非必选 + 学科原生自主设计 + 反伪互动与防大白洞红线」**——真实痛点：① Agent 常不加思考套用固定几件套，甚至硬凑「点按钮切换静态文字/塞满密密麻麻纯文本算式墙的死表格」伪互动（如决策树无树图、BP 无网络结构图），既可有可无又难读；② 旧版 `.rv-lab-grid` 缺 `align-items:start` 导致短卡底下留出半页白洞，`.rv-chip-group` 换行把灰底外盒撑成畸形大块，高亮行渗冷蓝。规则：① 互动实验室**不是必选项（默认宁缺毋滥，0 个完全正常）**，仅当静态图文确实讲不清、动手试错或动态图形能带来顿悟时才提议；② 形态完全由 Agent 读透资料后**按学科原生思维自由发明**，严禁固化成固定模板；③ 严禁纯文字/纯算式表伪互动，涉结构/网络/树/曲线/对比必须配动态 SVG 图形或横向对比条；④ `06-creative-slots.css`（`v3`）升级为 `align-items:start` 零白洞布局（`.rv-toolbar` / `.rv-lab-split` / `.rv-stepper` / `.rv-bar-list` / `.rv-insight`）与独立圆角药丸流 `.rv-chip-group`，表格高亮行 `.is-active` 100% 走 `var(--active-bg)`。

- **`#71`** **宽表滚动条防原生箭头丑条 + 桌面滚轮优先横滑（到边界自然放行）+ 手机触屏适配**——真实事故：Chrome/Edge 121+ 中只要元素设置了标准 `scrollbar-width: thin`，浏览器会彻底忽略 `::-webkit-scrollbar` 伪元素并退回 Windows 原生带左右小三角箭头的粗灰滚动条；且光标悬停在宽表上滚鼠标滚轮时页面上下跑、无法直接横滑表格。规则：① `01-tokens.css` 与 `02-layout-shell.css` 禁止裸写 `scrollbar-width: thin`，仅在 `@supports (-moz-appearance:none)` 中为 Firefox 声明，Chromium/Safari 统一走无箭头细胶囊 `::-webkit-scrollbar`（含 `::-webkit-scrollbar-button{display:none}`）；② `08-events-boot.js` 统一通过 `initTableHorizontalScroll()` 代理 `.cmp-scroll`/`.enh-cmp-scroll`/`.rv-table-wrap` 的 `wheel` 事件——表格存在横向溢出且触控板非原生横向滑时，将垂直滚轮转为横向滚动，滚到左右边界自动放行外层正文竖滚；同时同步 `.has-scroll-right`（右边缘柔和渐隐提示）与 `.is-scrolled-left`（首列投影加强）；③ 手机/触屏（`@media(pointer:coarse),(max-width:767px)`）设 `overscroll-behavior-x:contain; touch-action:pan-x pan-y`（防左滑误触发返回）、隐藏底部滚动条占位、限制首列 `max-width:104px` 留出可读数据列。

- **`#72`** **顶栏右上角固定仅保留「收藏」与「刷题」两个按钮，严禁向顶栏注入实验室等额外入口**——真实痛点：部分 Agent 会在右上角 `.header-actions` 塞入实验室快捷按钮或其他功能按钮，破坏顶栏胶囊对称与克制感。规则：① 顶栏右上角 `.header-actions` 永远只保留 `#btnFavorites`（收藏）与 `#btnQuiz`（刷题）两个按钮；② 所有互动实验室、模拟台、工具页一律通过 `RV_KIT.registerTab(...)` 挂入左侧栏 `#sidebarCreativeTabs` 进入；③ `09-creative-kit.js` 已禁用 `registerHeaderAction` 注入，`check-quiz-logic.js` 强制校验 `.header-actions` 按钮集合与禁止调用 `registerHeaderAction`。

- **`#73`** **正文结构化严禁删丢别名 / 英文名 / 缩写 / 括注，须自然融合进首段「概述」（不单独成排），且块级图示不得插在句中劈裂句子**——真实事故：① 药理学「对乙酰氨基酚」首行 `对乙酰氨基酚（扑热息痛，Paracetamol）：` 与「盐酸可乐定」首行 `盐酸可乐定（Clonidine Hydrochloride）：` 在执行「去重复大标题」时整行被删，导致别名「扑热息痛」与英文名「Paracetamol」「Clonidine Hydrochloride」彻底消失；② `[[chem:id]]` 塞在逗号前，导致结构式图下悬着孤立的「，又名氯压定…」。规则：① **禁止**在「概述：」上方单独成排挂标题行，**更严禁**一刀切删掉首行括号内的别名/俗名/商品名/化学名/英文名/缩写/年代人物——必须**相对性地融合重构进首段 `<p class="detail-lead"><strong>概述：</strong>...</p>`**（如 `<strong>对乙酰氨基酚</strong>（又名<strong>扑热息痛</strong>，Paracetamol）属苯胺类药物…`；`rv-data-builder` 亦建议顺手写入 `tags[]` 便于搜别名直达）；② 结构化旨在提升可读性与准确度，**严禁删细节/括注/数值/解救药/禁忌证**；③ 块级 `[[chem:id]]`/`[[circuit:id]]` 必须置于完整句子之后，严禁插在逗号前劈断句子；④ `export-content.js --import` 内置三项无损硬拦截（首行括号别名/长英文名防丢且不以 `chem.nameEn` 豁免、专有英文术语 ≥4 字母防丢、有效正文缩水破 72% 拦截），`check-prose-structure.js` 硬拦截「概述上方单独成排标题行」与「句中插图劈裂」。

- **`#74`** **严禁写脚本机械拼接首段「概述」，别名与英文名必须先辨清归属（拿不准先搜索核实）再用自然通顺的中文陈述句重写**——真实事故：执行 Agent 偷懒用脚本把标题与括号机械拼成 `概述：组胺（又称Histamine）：组胺（Histamine）由…` 及 `概述：渗透性利尿药——甘露醇（又称脱水药，Mannitol）：甘露醇为…`，直接造成三大丑态：① 学科事实张冠李戴（「脱水药」是「渗透性利尿药」的别称而非「甘露醇」的别称）；② 英文名误写「又称 Histamine」；③ 双重冒号 + 主语复读。规则：① 遇复合标题与多个别称/英文名，**必须先按学科语义辨清每个别称与英文名的准确归属（不确定立即联网检索核实）**，精准挂在各自修饰词后（如 `<strong>甘露醇</strong>（Mannitol）属<strong>渗透性利尿药</strong>（又称<strong>脱水药</strong>）…`）；② 英文名直接放括号，仅中文别称用「又称/又名」；③ `export-content.js --import` 与 `check-prose-structure.js` 双关机器硬拦截「双重冒号拼接」「又称 + 纯英文」「概述开头主语/英文名复读」。

- **`#75`** **APK 端缓存禁止全局大锁，必须按文件细粒度加锁并配原生加载页防白屏乱点；网页端严禁做预加载**——真实事故：v1.9 后台预取线程持有全局 `synchronized(pageCacheLock)` 拉取 7 MB 单页时，`shouldInterceptRequest -> servePage()` 抢同一把锁导致整个 WebView 卡死数十秒且屏幕零反馈，用户点不开任何页面。规则：① 改用按缓存文件名分锁 `ConcurrentHashMap<String, Object>`，后台预取检测前台请求时主动让路；② 首次安装/换版展示全屏原生同步加载页（含实时进度与「转后台先进入」安全出口），单页未命中缓存时展示实时字节进度遮罩，全部拦截底层触摸防乱点；③ 预取与离线同步仅限 APK 原生端，网页端保持纯净零预加载。固化：`rv-apk-packager/apk-kit/MainActivity.remote.java.tmpl`。

- **`#76`** **在线链接壳服务端必开 Gzip，入口 HTML / `version.json` / `.apk` 必须禁止强缓存且严禁 `1970-01-01` 零时间戳**——真实事故：① 服务器未开 Gzip，7.09 MB 学科页裸传耗时 13 秒（开 `gzip_comp_level 6` 后压至 `997 KB`，`1.09 秒` 完成）；② 增量打包 `TarInfo` 漏填 `mtime` 导致解压文件时间为 `1970-01-01`，叠加上 Nginx 未配 `Cache-Control: no-cache`，Android WebView 按 RFC 7234 启发式缓存公式 `(Date - Last-Modified)*10%` 算出 5.6 年强缓存，旧版 App 根本不请求新页面导致强制更新弹窗不出现。规则：打包必设当前 `mtime`（部署后 `touch`），Nginx 必开 `gzip on` 并对 `/`、`/index.html`、`/version.json`、`.apk` 下发 `Cache-Control: no-cache, no-store, must-revalidate`。固化：`rv-apk-packager/docs/DEPLOY-NGINX.md`。

- **`#77`** **APK 同包名覆盖升级必须复用同一 `keystore` 且四处版本号同步递增**——换签名密钥会导致 Android 覆盖安装直接报签名冲突；漏升 `PAGE_CACHE_APK` / `RVApp/<ver>` / `versionCode` / `version.json` 任一处会导致旧缓存不刷新或反复死循环弹更新。规则：项目级 `keystore` 持久化在项目 `apkbuild/` 下并在升版时通过 `--keystore` 复用，每次发版同步递增 `versionCode`、`versionName`、`PAGE_CACHE_APK`、`RVApp/<ver>` 与 `version.json`。

- **`#78`** **无 Gradle APK 构建脚本必须兼容 Windows PowerShell 5.1，中文 `assets/` 走 UTF-8 ZIP 注入，且学科匹配表按名称长度降序排列**——真实事故：① UTF-8 无 BOM 脚本含中文注释、单元素数组解包、`keytool` 写 stderr 在 PowerShell 5.1 下均会中断；② Windows 版 `aapt2 -A assets` 遇中文路径（如 `assets\www\data\药理学`）报 `failed to open file`；③ 学科颜色匹配若将「药理学」排在「中药药理学」前会子串误匹配错色。规则：`build.ps1` 纯 ASCII 注释、对 `javac/keytool` 临时切 `Continue` 并判 `$LASTEXITCODE`、通过 .NET `ZipFile(..., UTF8)` 直接注入 `assets/` 绕开 `aapt2 -A` 中文缺陷；`scaffold-apk.js` 生成 `SUBJECT_KEYS` / `SUBJECT_COLORS` 按学科名长度降序排布。

- **`#79`** **顶栏搜索框双端必须锚定左侧原位向右丝滑展开，三层统一圆角 `10px` 严禁方形焦点框或撞右侧按钮**——真实事故：① `.search-input-inner` 漏写 `border-radius` 却画外框阴影导致圆角搜索框背后出现方形焦点框；② 移动端曾硬写 `--search-expanded: 220px` 捅进右侧「收藏 ★ / 刷题 📝」按钮，或错误挪到右侧导致展开方向违背直觉。规则：① `.search-trigger` / `.search-input-inner` / `input` 三层统一 `border-radius: 10px`（内层 `input` 透明无框无阴影，仅 `.search-input-inner` 承接背景与圆角聚焦环）；② 双端均锚定 `left: 0`（移动端 `.header-center` 设 `justify-content: flex-start` 保持在左侧原位），由 `syncSearchCollapsedWidth()` 实测精确像素起止宽，展开用 `340ms cubic-bezier(0.22,1,0.36,1)`、收起用 `250ms cubic-bezier(0.32,0.72,0,1)`，点击瞬间零延迟 `focus()` 并配放大镜微抬与清除键弹簧动画，绝不越界碰触 `.header-actions`。

- **`#80`** **多学科总集页面必须沿用复习页面 Soft UI 设计语言与原本目录用法，零开发者提示且学科标志色 100% 同步**——真实事故：① 旧总集页脚直接印出「在 `data` 下新建文件夹……双击 `刷新目录.bat`」给终端用户看；② 卡片走假轮换 `HUES` 导致学科标志色错乱；③ 顶栏 `.apk-btn`（`38px`）与 `.date-chip`（靠 padding 撑高）高度不齐；④ 擅自改版丢掉原版 Soft UI 三道竖线 `.bars` 与卡片风格。规则：① 必须沿用复习页同源 Soft UI（`--elev-card`、顶色渐变条、右上角三道竖线 `.bars`、圆角书本图标、虚线底部「进入复习 →」），完整保留 `refresh.ps1` / 标题文件夹改名 / `data/` 扫描原本用法；② 面向用户页严禁暴露任何目录/`.bat` 提示；③ `refresh.ps1` 与 `build-hub.js` 自动提取各科真实 `--color-header` / `--color-accent` 注入卡片（含 `night.css` 暗色同步），更新时间精确到分钟（`yyyy-MM-dd HH:mm`），顶栏 `.apk-btn` 与 `.date-chip` 严格等高（`height: 38px`）。

- **`#81`** **APK 交互面板与轻提示严禁使用安卓原生 `AlertDialog` / 系统 `Toast`，须内置同源 Soft UI 面板、长按引导气泡与 `RVCode` 双轨版本检测**——规则：① 长按右下角夜间按钮必须提供首次进入/换版可见的 Soft UI 引导提示胶囊（「轻点切日夜 · 长按开工具面板」，点击胶囊可直接展开、数秒后自动淡出、长按附带物理震动反馈）；② 工具面板必须用原生 View 手写与页面同源的 Soft UI 圆角底部浮卡（日夜实时联动、支持返回键/点遮罩平滑收起），提示统一走 Soft UI 胶囊浮层；③ 新建正式基准包默认三段式语义化版本 `1.0.0`，UA 必带 `RVApp/<ver> RVCode/<versionCode>`，配合 `version.json` 的 `apkCode`/`minApkCode` 实现版本命名重置也能平滑覆盖升级。

- **`#82`** **APK 必须固定复习总集首页为绝对根首页，手机返回键逐层关闭浮层后直接 `loadUrl(HOME_URL)` 并清理历史栈，仅在总集首页双击退出**——真实事故：① 旧版冷启动通过 `?resume=1` 自动跳离首页，导致重开 App 后把上次退出的学科页当成首页、按返回键卡死或直接退出；② 依赖 `webView.goBack()` 返回首页易被历史栈残留干扰。规则：① APK 冷启动永远固定进入 `HOME_URL`，上次阅读学科通过首页轻量「继续上次复习」胶囊按需进入（不强行劫持首页）；② 非首页（含 `/data/`）按手机返回键走 `rv-back://consumed` 与 `rv-back://hub` 协议（附 `180ms` 兜底）依次关闭刷题弹窗 → 详情面板 → 侧边栏 → 搜索框 → 强制 `webView.loadUrl(HOME_URL)` 并在首页 `onPageFinished` 执行 `clearHistory()` 锁定根栈；③ 仅 `isHomePageUrl(curUrl) == true` 时允许触发「再按一次退出」。

- **`#83`** **细节与性能铁律：三道竖线同色递减、同步页图标圆角裁剪、双端卡片统一等高防重叠、日夜切换齐帧涟漪与并发拉取**——真实事故：① 总集 `.bars` 中间条误用 `--sub-header-rgb` 致颜色偏黑突兀；② 同步页直接渲染 `R.mipmap.ic_launcher` 未设 `ViewOutlineProvider` 圆角裁剪导致直角方块；③ 移动端 `.concept-grid` 曾写死 `152px` 导致 2 行标题卡片摘要压住底栏，改成 `auto` 又导致同类型卡片高矮不一破坏视觉韵律；④ 日夜切换时顶栏、WebView 与原生按钮各自异步变色出现肉眼可见时差；⑤ 移动端 `background-attachment: fixed` 与单线程串行同步拖慢帧率与启动速度。规则：① `.bars` 三条统一 `--sub-accent-rgb` 透明度 `0.96/0.78/0.58`；② 同步页图标加 `dp(15)` 圆角 `ViewOutlineProvider` + `clipToOutline`；③ 同类型知识点卡片严格统一度量衡且平滑渐隐防腰斩：在 `html` 显式关闭 WebView Font Boosting（`-webkit-text-size-adjust: 100%; text-size-adjust: 100%`）；双端统一紧凑等高 `grid-auto-rows: 168px`（PC）/ `162px`（移动）与 `.concept-card { height: 100% }`；`.concept-card-summary` 改用 `display: block; height: 100%; max-height: 100%; align-self: stretch` 配合纯透明 `mask-image: linear-gradient(180deg, #000 0%, #000 calc(100% - 18px), transparent 100%)`（短文底部为空不受影响，长文末尾 18px 自然溶入任意日/夜/悬浮底色，彻底消除生硬半行腰斩与底栏重叠），并启用 `contain: layout style paint` 及 `background-attachment: scroll`；④ 日夜切换走原生 `Circular Reveal` 涟漪幕布 + 图标旋转，在幕布遮盖瞬间齐帧完成 WebView CSS（预缓存 `quotedNightCss`）与原生顶条同步换肤；⑤ APK 离线同步采用首页优先 + 3 线程并发拉取，WebView 启硬件层与 `setOffscreenPreRaster(true)`。

- **`#84`** **总集页版本更新弹窗严禁误判普通手机浏览器为 APK 端**——真实事故：`checkUpdate()` 曾在非 APK 壳的 `else` 分支对所有带 `Android|iPhone|iPad|Mobile` UA 的普通手机浏览器弹出 `force: true` 更新锁屏，导致浏览器端彻底无法使用。规则：版本更新检测与强制更新弹窗仅当 UA 明确携带 `RVApp/` 或 `RVCode/`（真正的 APK 壳）时触发；普通手机/桌面浏览器直接放行浏览网页版，下载入口由顶栏右上角 `.apk-btn` 提供。

- **`#85`** **跨设备云同步后端必须在头脑风暴显式询问后再决定创建；同步须采用「防抖+keepalive/beacon 自动上传 + 键级时间戳 LWW + SSE 免刷新实时推送 + 零重绘原地更新」，`/admin` 零明文密码**——真实痛点：① 旧版未同步 `rv-last-page` 时间戳、数组纯并集导致删除/清空错题被“复活”、同步时无脑整页重绘导致闪屏与动画重播；② 已自动同步后弹窗中仍残留冗余的手动上传/合并/覆盖按钮。规则：① 第 3 步头脑风暴与 `rv-bundle-export` 合集确认均须明确询问是否创建后端（未启用传 `--no-sync`）；② 写路径采用显式操作 `180ms` / 常规 `600ms` Trailing Debounce + 3s maxWait + FNV-1a 脏指纹去重 + `visibilitychange`/`pagehide` `keepalive`/`sendBeacon` 必达，并携带键级时间戳表 `rv_key_ts` 与 `rv-last-page-ts`；③ 读路径由后端 `GET /api/sync/events`（SSE，Nginx `proxy_buffering off`）毫秒广播变更，日常同步走键级 LWW（增/删/清空精确镜像），接收端仅原地更新变更控件（如侧栏错题数字与卡片星标），绝不重建列表重播动画；总集设置按钮采用三态 SVG 极坐标有机流动网状水波光环（未设码且未点过设置 = 红色引导提醒；点击后已绑定 = 翠绿/黄绿同步态；点击后未绑定 = 动效消失，切后台自动暂停），且已绑定弹窗去除冗余手动同步按钮；④ `/admin` 首次访问弹窗自设密码，随机盐 + 10 万次 SHA-256 落盘 `0600` 文件，未登录 `/admin/api/*` 严格返回 `401`。

- **`#86`** **全部题目（含历年真题与练习题）必须统一遍历打标签并精准归章细分、真题按章按题型置顶标 `【真题】`、列表 25 题按需懒加载、筛选条单行横滑、侧栏箭头仅控折叠不跳转**——真实事故：① 批量升级时曾漏接 `REAL_EXAM_BANK`、SVG 结构式选项与 `renderContentWithEnhancements`；② 438 题一次性塞 DOM 卡死主线程且 `rv-pos-memory` 定时器抢占滚轮；③ 点击左侧手风琴箭头误跳转章节。规则：① `rv-data-builder` 与 `rv-quiz-designer` 制作新题和归纳旧题时统一遍历每道题写入 `source`（`real`/`practice`）、`isReal`、`tags` 及与 `KNOWLEDGE_CATEGORIES[].id` 1:1 对齐的 `chapter`（历年真题同样精准归章细分）；② `template-kit` 原生统一支持 `isReal`/`tags`/`REAL_EXAM_BANK`、化学结构式 SVG 2×2 选项渲染、左侧「⭐ 历年真题」与各章「⭐ 本章真题」入口、真题在每章每题型内稳定置顶并在题号前单处标注 `【真题】`（不在顶部标签栏重复叠放真题胶囊）、25 题 `IntersectionObserver` 按需分批懒加载与 `content-visibility:auto`、筛选胶囊条单行横向滚轮/手势滑动、内置 `renderContentWithEnhancements`/`bindEnhancements`；③ 侧栏 `.sidebar-arrow` 仅翻转手风琴展开/折叠，绝不跳转章节或关闭手机侧栏，`handleSidebarClick` 先判 `.sidebar-arrow` 再判 `.sidebar-qcat-header`/`.sidebar-qsub` 再判知识点章节；`.sidebar-qsub > .qsub-count` 须显式 `flex: 0 0 auto !important` 防被 `.sidebar-subcategory > span { flex: 1 }` 拉伸成宽条，手机端侧栏宽度 `min(84vw, 316px)` 且刷题配置弹窗 `.modal-footer.is-setup` 走两行堆叠（上统计、下 `[88px 1fr]` 单行大按钮）与 2 列等宽筛选网格，杜绝按钮竖折挤压；④ 滚动位置严格按视角隔离不串位：`renderMain()` 跟踪 `getCurrentMainViewKey()`，凡切换模式（知识点↔题目↔实验室）、切换章节/子章节/题型/来源/掌握度/收藏/搜索，一律立刻将 `.app-main` 归零至顶部（`scrollTop = 0`）并取消启动恢复；`renderDetailPanel()` 跟踪 `_lastDetailKey`，凡打开或切换任意不同卡片/题目，一律将 `#detailBody.scrollTop` 重置为 `0`；`rv-pos-memory` 记录 `vk` 视图键且监听 `wheel`/`touchstart`/`keydown`/`pointerdown` 一旦交互即中止恢复，仅在刷新后命中同一视角或同一卡片时恢复滚动。

---

## 第三部分 · 学科扩展组件设计范式（持续成长）

> 记录在统一 v3 模板上通过 `window.RV_KIT` 验证过、对学习效率提升显著的扩展组件范式。新范式按 `P1, P2, ...` 顺延追加。

- **`P1` 学科原生优先，非必要不硬做**：互动实验室不是打卡项——先通读资料判断静态笔记是否已足够；只有当某个学科痛点必须借助动手操作或动态视觉才能豁然开朗时，才顺着学科本身逻辑定制专属交互（绝不套用千篇一律的固定三件套）。

- **`P2` 视觉直觉优先于文字堆砌**：宁可画一张清晰的动态 SVG 结构图/分裂图/通路图/曲线图配一句聚焦结论，也不要塞一张装满纯文本算式和密密麻麻小数的死表格。

- **`P3` 布局紧凑与主题浑然一体**：用「顶部紧凑控制条 + 中央宽阔主舞台 + 底部聚焦结论」或 `align-items: start` 主从双栏消除大白洞，全部样式走 `06-creative-slots.css`（`v3`）通用积木与 `:root` 主题变量。

---

## 需要机器校验的（全量必跑，无豁免）

| 检查项 | 位置 | 要求 |
|---|---|---|
| 文档提取完整性 | `rv-doc-extractor/scripts/check-extraction.js` | **必跑** |
| 章节拉通编号 / 习题去重 | `rv-data-builder/scripts/renumber-chapters.js` / `dedup-questions.js` | **必跑** |
| 分类、选项均衡与解析质量校验 | `rv-data-builder/scripts/check-categories.js` + `rv-quiz-designer/scripts/balance-options.js` + `rv-data-builder/scripts/check-explanation.js` | **必跑** |
| 正文微结构与增强标记覆盖 | `rv-content-refiner/scripts/check-prose-structure.js` + `rv-data-builder/scripts/check-enhance.js` + `rv-content-refiner/scripts/check-enhance-coverage.js` | **必跑** |
| 公式与化学结构式校验出图 | `rv-data-builder/scripts/check-formulas.js` + `rv-content-refiner/scripts/build-formulas.py` + `check-formula-coverage.js` | **必跑**（含公式/化学式时） |
| 副本启动与扩展 Tab 冒烟 | `rv-verifier/scripts/test-boot.js <index.html>` | **必跑** |
| 题型判分 + 扩展组件 CSS 挂载与统一校验 | `rv-verifier/scripts/check-quiz-logic.js <index.html>` | **必跑** |
| v3 模板完整性 / 暗色硬编码审计 | `rv-verifier/scripts/render-compare.js` + `check-theme.js <index.html>` | **必跑** |
