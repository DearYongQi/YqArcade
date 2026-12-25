#!/bin/bash
# 用法: ./make_ipa.sh [BundleID] [TeamID]
# 前置: 已安装 Xcode，且 Xcode 偏好设置里的 Accounts 已登录 Apple ID（免费个人账号即可）
set -e
cd "$(dirname "$0")"

BUNDLE_ID="${1:-com.yongqi.yqarcade01}"
TEAM_ID="${2:-}"

if ! xcode-select -p | grep -q "Xcode.app"; then
  echo "[x] 未找到 Xcode，请先安装 Xcode 并执行: sudo xcode-select -s /Applications/Xcode.app/Contents/Developer"
  exit 1
fi

BUILD_DIR="./build"
rm -rf "$BUILD_DIR"
mkdir -p "$BUILD_DIR"

echo "[1/3] archive (Release, 自动签名)"
xcodebuild -project YqArcade.xcodeproj -scheme YqArcade \
  -configuration Release \
  -destination "generic/platform=iOS" \
  -archivePath "$BUILD_DIR/YqArcade.xcarchive" \
  PRODUCT_BUNDLE_IDENTIFIER="$BUNDLE_ID" \
  ${TEAM_ID:+DEVELOPMENT_TEAM="$TEAM_ID"} \
  CODE_SIGN_STYLE=Automatic \
  -allowProvisioningUpdates \
  archive

cat > "$BUILD_DIR/ExportOptions.plist" <<PLIST
<?xml version="1.0" encoding="UTF-8"?>
<!DOCTYPE plist PUBLIC "-//Apple//DTD PLIST 1.0//EN" "http://www.apple.com/DTDs/PropertyList-1.0.dtd">
<plist version="1.0">
<dict>
    <key>method</key>
    <string>development</string>
    <key>signingStyle</key>
    <string>automatic</string>
    <key>compileBitcode</key>
    <false/>
    <key>stripSwiftSymbols</key>
    <true/>
</dict>
</plist>
PLIST

echo "[2/3] export ipa"
xcodebuild -exportArchive \
  -archivePath "$BUILD_DIR/YqArcade.xcarchive" \
  -exportPath "$BUILD_DIR/ipa" \
  -exportOptionsPlist "$BUILD_DIR/ExportOptions.plist" \
  -allowProvisioningUpdates

echo "[3/3] 完成: $BUILD_DIR/ipa"
ls -lh "$BUILD_DIR/ipa"
