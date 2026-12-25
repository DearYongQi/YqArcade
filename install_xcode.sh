#!/bin/bash
# 自动接管 Xcode xip 下载产物：等待下载完成 -> 解压 -> 安装 -> 切换 xcode-select -> 验证
set -u
LOG="$HOME/Desktop/YqArcade/install_xcode.log"
DL="$HOME/Downloads"
EXPAND="$HOME/Downloads/XcodeExpand"

say() { echo "[$(date '+%H:%M:%S')] $*" | tee -a "$LOG"; }

say "==== 开始监控 $DL 下的 Xcode xip ===="

# 1. 等待出现 xip
FOUND=""
for i in $(seq 1 720); do   # 最多等 6 小时
  FOUND=$(ls -1 "$DL"/Xcode*.xip 2>/dev/null | head -1)
  [ -n "$FOUND" ] && break
  sleep 30
done

if [ -z "$FOUND" ]; then
  say "超时：未发现 xip，退出"
  exit 1
fi
say "发现文件: $FOUND"

# 2. 等待下载完成：大小连续 3 次不变，且没有 .download 临时文件
prev=-1; stable=0
for i in $(seq 1 720); do
  cur=$(stat -f%z "$FOUND" 2>/dev/null || echo 0)
  part=$(ls -1 "$DL"/*.xip.download "$DL"/*.download 2>/dev/null | head -1)
  if [ "$cur" = "$prev" ] && [ -z "$part" ]; then
    stable=$((stable+1))
  else
    stable=0
  fi
  say "大小 $(echo "$cur" | awk '{printf "%.2f GB", $1/1073741824}') 稳定次数=$stable"
  [ "$stable" -ge 3 ] && break
  prev="$cur"
  sleep 20
done

size=$(stat -f%z "$FOUND" 2>/dev/null || echo 0)
say "下载结束，最终大小 $(echo "$size" | awk '{printf "%.2f GB", $1/1073741824}')"

if [ "$size" -lt 1000000000 ]; then
  say "文件小于 1GB，判定下载不完整，退出"
  exit 1
fi

# 3. 校验 xip 签名
say "校验 xip 签名..."
if ! xip --check-signature "$FOUND" 2>&1 | tee -a "$LOG" | tail -3; then
  say "签名校验异常，仍尝试继续"
fi

# 4. 解压
mkdir -p "$EXPAND"
say "开始解压到 $EXPAND （约 10-20 分钟）"
if xip --expand "$FOUND" --output "$EXPAND" 2>&1 | tee -a "$LOG"; then
  say "解压完成"
else
  say "xip --expand 失败，尝试旧参数"
  cd "$EXPAND" && xip --expand "$FOUND" 2>&1 | tee -a "$LOG"
fi

APP=$(find "$EXPAND" -maxdepth 2 -name "Xcode*.app" -type d 2>/dev/null | head -1)
if [ -z "$APP" ]; then
  say "未找到解压后的 Xcode.app，退出"
  exit 1
fi
say "解压产物: $APP"

# 5. 安装
say "移动到 /Applications ..."
mv "$APP" /Applications/ && say "已安装到 /Applications/$(basename "$APP")"

# 6. 切换 xcode-select
NEWAPP="/Applications/$(basename "$APP")"
say "切换 xcode-select 到 $NEWAPP"
xcode-select -s "$NEWAPP/Contents/Developer" 2>&1 | tee -a "$LOG" || say "切换失败（可能需要 sudo）"

# 7. 验证
say "==== 验证 ===="
xcodebuild -version 2>&1 | tee -a "$LOG"
say "xcode-select -p -> $(xcode-select -p)"
say "==== 完成 ===="
