#!/bin/bash
cd "$(dirname "$0")" || exit 1

if ! command -v node >/dev/null 2>&1; then
  echo "[错误] 没有检测到 Node.js。"
  echo "请先到 https://nodejs.org 下载并安装 LTS 版本，然后重新双击本文件。"
  read -r -p "按回车键退出..."
  exit 1
fi

if [ ! -d node_modules ]; then
  echo "首次运行，正在安装依赖，请稍候..."
  npm install || { echo "[错误] 依赖安装失败，请检查网络后重试。"; read -r -p "按回车键退出..."; exit 1; }
fi

echo ""
echo "服务器启动中，浏览器将自动打开 http://localhost:3000"
echo "关闭此窗口或按 Ctrl+C 即可停止服务器。"
echo ""
(sleep 2 && open http://localhost:3000) &
npm start
