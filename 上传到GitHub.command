#!/bin/bash
# 一键把工程推上 GitHub 触发云编译。用法: ./上传到GitHub.command
set -e
cd "$(dirname "$0")"

echo "==============================================="
echo "  YqArcade 云编译 —— 把工程推到 GitHub"
echo "==============================================="
echo

if [ ! -d .git ]; then
  git init -q
  git branch -M main 2>/dev/null || true
  echo "[1/4] 已初始化本地仓库"
else
  echo "[1/4] 本地仓库已存在"
fi

cat > .gitignore <<'EOF'
build/
DerivedData/
*.xcuserstate
xcuserdata/
.DS_Store
EOF

git add -A
if git rev-parse HEAD >/dev/null 2>&1; then
  echo "[2/4] 已有提交历史"
else
  git -c user.name="$(git config user.name || echo liangyongqi)" \
      -c user.email="$(git config user.email || echo liangyongqi@local)" \
      commit -q -m "YqArcade iOS shell"
  echo "[2/4] 已创建首次提交"
fi

REMOTE=$(git remote get-url origin 2>/dev/null || true)
if [ -z "$REMOTE" ]; then
  echo
  echo "[3/4] 还没有远程仓库。两种方式二选一："
  echo
  echo "  A. 网页版（最简单）："
  echo "     1) 浏览器打开 https://github.com/new"
  echo "     2) 仓库名填 YqArcade，选 Public（公开仓库的 Actions 完全免费），不要勾任何初始化文件"
  echo "     3) 创建后页面会给出仓库地址，回来执行："
  echo "        cd \"$PWD\" && git remote add origin <你的仓库地址> && git push -u origin main"
  echo
  echo "  B. 如果装过 GitHub CLI："
  echo "     gh repo create YqArcade --public --source=. --push"
  echo
  read -r -p "粘贴仓库地址（HTTPS，直接回车跳过）: " URL
  if [ -n "$URL" ]; then
    git remote add origin "$URL"
    git push -u origin main
    echo "[4/4] 已推送"
  else
    echo "[4/4] 跳过推送。填好远程地址后重新运行本脚本即可。"
    exit 0
  fi
else
  echo "[3/4] 远程仓库: $REMOTE"
  git push -u origin main
  echo "[4/4] 已推送"
fi

echo
echo "完成。打开仓库页面 → Actions → 左侧 Build unsigned IPA → 点 Run workflow"
echo "约 2-4 分钟后在本次运行页面底部下载 YqArcade-unsigned-ipa（是个 zip，解压出 .ipa）"
