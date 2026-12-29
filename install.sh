#!/usr/bin/env bash
# install.sh — 安装「学科复习网页生成器」技能家族到 Claude Code 用户级技能目录
#
# 用法：
#   bash install.sh                            # 安装到 ~/.claude/skills
#   bash install.sh ~/.gemini/config/skills    # 位置参数指定安装目标
#   SKILL_DIR=/path/to/skills bash install.sh  # 环境变量指定安装目标
#
# Windows 请在 Git Bash 中运行本脚本。
#
# 安装内容：
#   ① 家族根 review-page-skill/  （docs 护栏 + samples 模板）——各子技能向上查找的解析锚点
#   ② 13 个技能               → $SKILL_DIR/
#   ③ vendor/ 第三方依赖技能  → $SKILL_DIR/
#   ④ Python 依赖（RDKit 等） → 用内置离线 wheel 安装，全程不联网
#
# 安装后结构：
#   $SKILL_DIR/
#   ├── review-page-skill/          ← 家族根（docs/ 与 samples/）
#   ├── subject-review-generator/   ← 主编排（含 vendor/katex 与 vendor/wheels）
#   ├── rv-doc-extractor/  rv-data-builder/  ...  rv-apk-packager/  ← 12 个工位子技能
#   └── recheck/  ui-ux-pro-max/  ...              ← 第三方依赖
#
# 设计原则：安装即用。装完不需要再 pip install、不需要 npm install、不需要配 CDN。

set -euo pipefail

REPO_DIR="$(cd "$(dirname "$0")" && pwd)"
SKILL_DIR="${1:-${SKILL_DIR:-$HOME/.claude/skills}}"

echo "========================================"
echo "  学科复习网页生成器 · 安装器"
echo "  源目录 : $REPO_DIR"
echo "  目标   : $SKILL_DIR"
echo "========================================"

# 家族根源目录：docs 与 samples 的唯一数据源 = 主编排技能目录（仓库内不另存副本）
FAMILY_SRC="$REPO_DIR/skills/subject-review-generator"

# 0) 校验源完整性
[ -f "$FAMILY_SRC/docs/GUARDRAILS.md" ] || { echo "错误：缺少 skills/subject-review-generator/docs/GUARDRAILS.md，源不完整"; exit 1; }
[ -d "$FAMILY_SRC/samples" ]            || { echo "错误：缺少 skills/subject-review-generator/samples/，源不完整"; exit 1; }
[ -d "$REPO_DIR/skills" ]               || { echo "错误：缺少 skills/ 目录，源不完整"; exit 1; }

mkdir -p "$SKILL_DIR"

# 1) 家族根：docs + samples（子技能按目录名 review-page-skill 向上查找，名称不可更改）
mkdir -p "$SKILL_DIR/review-page-skill"
cp -r "$FAMILY_SRC/docs"    "$SKILL_DIR/review-page-skill/"
cp -r "$FAMILY_SRC/samples" "$SKILL_DIR/review-page-skill/"
echo "[1/4] 家族根    -> $SKILL_DIR/review-page-skill/  (docs + samples)"

# 2) 13 个技能摊到顶层
cp -r "$REPO_DIR/skills"/* "$SKILL_DIR/"
echo "[2/4] 技能本体  -> $SKILL_DIR/  ($(ls "$REPO_DIR/skills" | wc -l) 个)"

# 3) 第三方依赖技能
if [ -d "$REPO_DIR/vendor" ]; then
  cp -r "$REPO_DIR/vendor"/* "$SKILL_DIR/"
  echo "[3/4] 第三方依赖 -> $SKILL_DIR/  ($(ls "$REPO_DIR/vendor" | wc -l) 个)"
else
  echo "[3/4] 未找到 vendor/ 目录，跳过第三方依赖"
fi

# 4) Python 依赖：RDKit（化学结构式渲染）——用内置 wheel 离线安装
echo "[4/4] Python 依赖检测"
WHEELS="$SKILL_DIR/subject-review-generator/vendor/wheels"

PY_BIN=""
for cand in python3 python py; do
  if command -v "$cand" >/dev/null 2>&1; then
    if "$cand" -c "import sys;sys.exit(0 if sys.version_info>=(3,9) else 1)" >/dev/null 2>&1; then
      PY_BIN="$cand"; break
    fi
  fi
done

if [ -z "$PY_BIN" ]; then
  echo "      ! 未找到 Python 3.9+，化学结构式功能不可用（公式排版不受影响）"
  echo "        装好 Python 后重跑本脚本，或 pip install rdkit"
elif "$PY_BIN" -c "import rdkit" >/dev/null 2>&1; then
  echo "      [OK] RDKit 已安装，跳过（$("$PY_BIN" -c "import rdkit;print(rdkit.__version__)" 2>/dev/null)）"
elif [ -d "$WHEELS" ]; then
  echo "      -> 使用内置 wheel 离线安装 RDKit（无需联网）"
  if "$PY_BIN" -m pip install --quiet --no-index --find-links "$WHEELS" rdkit numpy pillow 2>/dev/null; then
    echo "      [OK] RDKit 安装完成（$("$PY_BIN" -c "import rdkit;print(rdkit.__version__)" 2>/dev/null)）"
  else
    echo "      ! 离线 wheel 与当前 Python/平台不匹配"
    echo "        内置 wheel 为 Windows x64 + CPython 3.13；其他环境请执行：pip install rdkit"
  fi
else
  echo "      ! 未找到 vendor/wheels/，跳过离线安装"
  echo "        需要化学结构式功能时执行：pip install rdkit"
fi

# 5) 自检
echo ""
echo "----------------------------------------"
echo "  依赖自检"
echo "----------------------------------------"
if command -v node >/dev/null 2>&1; then
  KV=$(node -e "try{const k=require('$SKILL_DIR/subject-review-generator/vendor/katex/katex.min.js');console.log('KaTeX '+k.version)}catch(e){console.log('FAIL')}" 2>/dev/null)
  if [ "$KV" = "FAIL" ]; then echo "  ! KaTeX 不可用（公式将降级为源码显示）"; else echo "  [OK] $KV"; fi
else
  echo "  ! 未找到 Node.js（本家族全部脚本依赖 Node）"
fi
if [ -n "$PY_BIN" ] && "$PY_BIN" -c "import rdkit" >/dev/null 2>&1; then
  echo "  [OK] RDKit $("$PY_BIN" -c "import rdkit;print(rdkit.__version__)" 2>/dev/null)"
else
  echo "  [--] RDKit 未安装（仅影响化学结构式，公式、电路图与其余功能正常）"
fi
if [ -n "$PY_BIN" ] && "$PY_BIN" -c "import sys,glob; w=glob.glob('$WHEELS/schemdraw-*.whl'); w and sys.path.insert(0,w[0]); import schemdraw; print(schemdraw.__version__)" >/dev/null 2>&1; then
  echo "  [OK] Schemdraw $("$PY_BIN" -c "import sys,glob; w=glob.glob('$WHEELS/schemdraw-*.whl'); w and sys.path.insert(0,w[0]); import schemdraw; print(schemdraw.__version__)" 2>/dev/null)（内置零安装，支持模电/数电纯透明矢量 SVG）"
else
  echo "  [--] Schemdraw 不可用（检查 vendor/wheels/schemdraw-*.whl）"
fi
if command -v javac >/dev/null 2>&1; then
  echo "  [OK] JDK ($(javac -version 2>&1 | head -n 1))（支持 rv-apk-packager 安卓打包，需搭配 Android SDK）"
else
  echo "  [--] JDK 未安装（仅影响可选的 rv-apk-packager 安卓 APK 打包）"
fi

echo ""
echo "安装完成。重新打开 Agent 客户端后即可调用 /subject-review-generator"
echo ""
echo "校验点："
echo "  护栏文件   $SKILL_DIR/review-page-skill/docs/GUARDRAILS.md"
echo "  依赖明细   $SKILL_DIR/review-page-skill/docs/DEPENDENCIES.md"
echo "  免责声明   $SKILL_DIR/review-page-skill/docs/DISCLAIMER.md"
echo "  默认模板   $SKILL_DIR/review-page-skill/samples/基础模板-复习页-v3.html"
echo ""
echo "卸载：删除 $SKILL_DIR 下的 review-page-skill/、各技能目录及 vendor/ 内的第三方目录"
