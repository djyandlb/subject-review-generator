#!/usr/bin/env bash
# 网络通道探测：本机代理 → 直连 → 终止并请人介入
#
# 设计口径（对应 GUARDRAILS 第 53 条）：
#   1. 代理只用本机当前实际注入的那个（HTTP_PROXY / HTTPS_PROXY / http_proxy / https_proxy），
#      不读 git config 里写死的端口 —— 那是上一次开 Clash 留下的死配置，换机换端口立刻断。
#   2. 没有代理，或代理连不通，先退回直连。
#   3. 直连也不通，退出码 3 并打印「需要人介入」，不再自行换端口乱试。
#
# 用法：
#   scripts/net-probe.sh                 只探测，打印选中通道
#   scripts/net-probe.sh push origin main     探测后带该通道执行 git 子命令
#   scripts/net-probe.sh -- ls-remote origin  同上，「--」可省
#
# 环境变量：
#   RV_REMOTE         探测用的 remote 名，默认 origin
#   RV_PROBE_TIMEOUT  单次探测超时秒数，默认 25

set -uo pipefail

REMOTE="${RV_REMOTE:-origin}"
PROBE_TIMEOUT="${RV_PROBE_TIMEOUT:-25}"

ENV_PROXY="${HTTPS_PROXY:-${https_proxy:-${HTTP_PROXY:-${http_proxy:-}}}}"

# 本地回环地址要走 NO_PROXY，避免自己代理自己
probe() {
  local p="$1"
  local -a args=()
  if [ -n "$p" ]; then
    args=(-c "http.proxy=$p" -c "https.proxy=$p")
  else
    args=(-c "http.proxy=" -c "https.proxy=" -c "http.https://github.com.proxy=")
  fi
  GIT_TERMINAL_PROMPT=0 timeout "$PROBE_TIMEOUT" \
    git "${args[@]}" ls-remote --heads "$REMOTE" >/dev/null 2>&1
}

MODE=""
CHOSEN=""

if [ -n "$ENV_PROXY" ] && probe "$ENV_PROXY"; then
  MODE="proxy"
  CHOSEN="$ENV_PROXY"
  echo "✅ 通道：本机代理 $CHOSEN（继承自环境变量）"
elif probe ""; then
  MODE="direct"
  CHOSEN=""
  echo "✅ 通道：直连（本机未注入代理，或代理不通）"
else
  echo "💥 代理 [${ENV_PROXY:-无}] 与直连均不可用" >&2
  echo "" >&2
  echo "需要人介入：请确认本机代理已启动，或网络已恢复。" >&2
  echo "  已试 1) 环境代理：${ENV_PROXY:-<空>}" >&2
  echo "  已试 2) 直连" >&2
  echo "  探测目标：git remote '$REMOTE'（超时 ${PROBE_TIMEOUT}s）" >&2
  exit 3
fi

# 只探测就到此为止
[ $# -eq 0 ] && exit 0

# 带选定通道执行 git 子命令
[ "$1" = "--" ] && shift
if [ "$MODE" = "proxy" ]; then
  exec git -c "http.proxy=$CHOSEN" -c "https.proxy=$CHOSEN" "$@"
else
  exec git -c http.proxy= -c https.proxy= -c "http.https://github.com.proxy=" "$@"
fi
