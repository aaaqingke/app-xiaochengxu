@echo off
chcp 65001 >nul
setlocal enabledelayedexpansion
cd /d "%~dp0"

echo ==================================
echo    ST Alive 云函数一键部署
echo ==================================
echo.

where node >nul 2>nul
if errorlevel 1 (
  echo [X] 没检测到 Node.js
  echo     请先安装：https://nodejs.org
  echo.
  pause
  exit /b 1
)

if not exist "private.key" (
  echo [X] 没找到 private.key
  echo.
  echo     获取方式：
  echo     小程序后台 - 开发管理 - 开发设置 - 小程序代码上传
  echo     生成并下载密钥，改名为 private.key 放到本文件夹根目录。
  echo.
  pause
  exit /b 1
)

if "%TCB_ENV%"=="" (
  set /p INPUT_ENV=请输入云环境ID（直接回车用默认环境）:
  if not "!INPUT_ENV!"=="" set TCB_ENV=!INPUT_ENV!
)

set "TOOLS_DIR=%~dp0..\deploy-tools"
if not exist "%TOOLS_DIR%\node_modules\miniprogram-ci" (
  echo 首次运行，正在安装部署依赖（1-3 分钟）...
  call npm install --prefix "%TOOLS_DIR%" --no-audit --no-fund --ignore-scripts --registry=https://registry.npmmirror.com miniprogram-ci@2.1.31
  if errorlevel 1 (
    echo.
    echo [X] 依赖安装失败，请检查网络后重试。
    pause
    exit /b 1
  )
)

set "NODE_PATH=%TOOLS_DIR%\node_modules"
node scripts\deploy.mjs
echo.
pause
