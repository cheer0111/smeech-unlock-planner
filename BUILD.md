# 本地运行和构建

简体中文 · [English](BUILD.en.md)

## 浏览器版

在仓库根目录运行 `node scripts/serve.mjs`。本地服务仅监听环回地址，运行时会打印页面地址。Node.js 用于提供静态文件，页面和计算器在浏览器中运行。

## 校验

在仓库根目录运行 `node --test`。测试覆盖纹章库存、同类纹章分配、K/DA 星级、已有装备栏占用和补牌路径。

## Windows x64 EXE

准备 Windows 10 或 11 x64、PowerShell、.NET Framework 编译器和系统 WebView2 运行时。首次构建需要从 NuGet 下载固定版本的 WebView2 SDK，构建脚本会校验 SHA-256。

```powershell
.\windows\build.ps1
```

生成的单文件为 `build/windows/SmeechPlanner-win-x64.exe`。网页资源和 WebView2 SDK 组件嵌入 EXE。首次运行时资源展开到当前用户的 `%LOCALAPPDATA%\SmeechPlanner`，对局设置也存于此目录。

- `web/` 包含弈子数据、合奏匹配、搜索算法和界面。
- `test/` 包含求解器回归测试。
- `windows/` 包含 WinForms 宿主、应用图标和构建脚本。
- `scripts/serve.mjs` 提供本地网页预览。

赛季配阵范围与操作方式见使用说明。 [中文版 README](README.md)
