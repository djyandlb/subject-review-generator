// ============================================================
// DATA
// ============================================================
// ── KNOWLEDGE CATEGORIES ──
const KNOWLEDGE_CATEGORIES = [
  // ============================================================
  // DATA: KNOWLEDGE_CATEGORIES — 知识点数据（模板化占位，按结构填充后即用）
  // 分类结构：{ id, name, icon, subcategories:[{id,name}], concepts:[{...}] }
  // 概念字段：id / title / subcategory(子分类id) / mastery(掌握|熟悉|了解) / summary(一句话) / content(HTML) / tags[] / isKey(必背)
  // 掌握度由资料判断写入，前端只读；isKey=true 为必背知识点（出题保证覆盖）
  // 填充示例（使用前删除）：
  // { id:"ch00", name:"第一章 绪论", icon:"🔬",
  //   subcategories:[{id:"ch00_0", name:"小节一"}, {id:"ch00_1", name:"小节二"}],
  //   concepts:[{ id:"k001", title:"知识点标题", subcategory:"ch00_0", mastery:"掌握",
  //     summary:"一句话摘要", content:"<p>正文，可含HTML</p>", tags:["标签"], isKey:true }] }
];

// ── QUESTION BANK ──
const QUESTION_BANK = {
  // ============================================================
  // DATA: QUESTION_BANK — 题库（模板化占位，按结构填充后即用）
  // 六键：choice / multi / truefalse / fill / terminology / essay
  // 题目字段：id / stem / options[] / answer / chapter / explanation / cardId
  //   answer：choice=索引; multi=索引数组; truefalse=对|错; fill/essay=文本; terminology 另有 term/fullAnswer
  // 题型入口由 Object.keys(bank) 动态生成，空数组自动隐藏
  // ============================================================
  choice: [],
  multi: [],
  truefalse: [],
  fill: [],
  terminology: [],
  essay: []
};

// ============================================================
// STATE
// ============================================================
const STORAGE_FAV = 'microbio_favorites';
const STORAGE_WRONG = 'microbio_wrongbook';
const STORAGE_PROGRESS = 'microbio_progress';
const STORAGE_DONE = 'microbio_done';
// 提示：使用前将 STORAGE_FAV / STORAGE_WRONG / STORAGE_PROGRESS / STORAGE_DONE 前缀改为本学科标识，避免多学科数据串用

const state = {
  sidebarMode: 'knowledge',
  questionTab: 'all',
  questionSourceFilter: 'all', // 'all' | 'real' | 'practice'
  activeCategoryId: null,
  activeSubcategoryId: null,
  activeQuestionChapterId: null,
  searchQuery: '',
  showFavoritesOnly: false,
  expandedCategories: new Set(),
  expandedQuestionCategories: new Set(),
  masteryFilter: null,
  favorites: [],
  wrongBook: [],
  doneQuestions: [],
  wrongPrunedCount: 0,
  sidebarOpen: false,
  selectedDetail: null,
  detailHistory: [],  // stack for back-navigation: [{type, id, qtype}]
  activeCreativeTab: null,
  quizState: null,
};
