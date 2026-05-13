@echo off
chcp 65001 >nul
cd /d "%~dp0"
title release-countdown-web
echo.
echo   次のページを開きます: http://localhost:5173/
echo   （Vite が準備できたらブラウザが自動で開きます。閉じるにはこの黒い窓で Ctrl+C）
echo.
if not exist "node_modules\" (
  echo [1/2] npm install を実行中...
  call npm install
  if errorlevel 1 (
    echo npm install でエラーになりました。
    pause
    exit /b 1
  )
)
echo [2/2] 開発サーバー起動...
call npm run dev
pause
