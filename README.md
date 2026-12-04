# 史密奇解锁助手

《金铲铲之战》S19「棱彩音乐盛典」19.1 版的配阵工具。给定本局合奏弈子、场上与备战席的棋子，计算 9 级时同时激活 9 种非唯一羁绊的方案。优先补最少的牌，同样缺几张时比较购牌金币。

## 下载 Windows 版

下载 [SmeechPlanner-win-x64.exe](https://github.com/cheer0111/smeech-unlock-planner/releases/latest/download/SmeechPlanner-win-x64.exe)，双击打开。应用适用于 Windows 10 或 11 x64，使用系统的 Microsoft Edge WebView2 运行时。配阵可离线计算。发布的 EXE 为未签名版本。[WebView2 运行时](https://developer.microsoft.com/microsoft-edge/webview2/)

## 使用方法

1. 在「本局合奏」输入这局确认的合奏弈子。页面会按已记录的 40 组即时筛选，优先展示与你手牌重合更多的组合。点选候选组合可以补齐名单。唯一匹配时也可以直接计算，仍有多组时按已确认的弈子计算。
2. 在「我的手牌」粘贴场上和备战席的棋子，例如 `妮蔻、2星莉莉娅、EZ`。输入部分名字时可以点选下方候选，也可以批量加入。K/DA 棋子可在弈子列表里设星级，计算按上阵成员的总星级判定羁绊。
3. 点击「计算解锁阵容」。结果列出上阵名单、已激活羁绊和待搜棋子。额外人口、已解锁可搜的棋子以及已装备的纹章可以在「对局设置」里填写。

如果搜索达到时限，结果区会标出当前找到的方案。输入和设置保存在当前浏览器或桌面应用中。

## 本地运行与构建

```bash
node scripts/serve.mjs
```

在浏览器打开 [本地页面](http://127.0.0.1:41623/)。Windows EXE 的构建步骤见 [BUILD.md](BUILD.md)。

## 数据来源

- 棋子和羁绊采用金铲铲 19.1 数据。[弈子表](https://game.gtimg.cn/images/lol/act/jkzlk/js/19/19.19.1-S20/chess.js) · [职业羁绊表](https://game.gtimg.cn/images/lol/act/jkzlk/js/19/19.19.1-S20/job.js)
- 40 组合奏名单已逐组核对两份 S19 资料。[Mobalytics](https://mobalytics.gg/tft/guides/set-19-collab-combinations) · [TFTClimb](https://www.tftclimb.com/en/cheatsheet/tft-collab)

这是独立的配阵计算工具。公开版用文字标记棋子。WebView2 组件的许可见 [THIRD_PARTY_NOTICES.md](THIRD_PARTY_NOTICES.md)。
