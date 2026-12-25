#!/bin/bash
cd "$(dirname "$0")" || exit 1
if [ ! -d "/Applications/Xcode.app" ] && ! xcode-select -p 2>/dev/null | grep -q "Xcode.app"; then
  echo "本机还没装 Xcode（iOS 编译必须要它，App Store 搜索 Xcode 免费安装）。"
  echo "装好后重新双击本文件即可。"
  read -r -p "按回车关闭窗口" _
  exit 1
fi
open YqArcade.xcodeproj
