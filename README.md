# 史密奇解锁助手

简体中文 · [English](README.en.md)

适用于《金铲铲之战》和《云顶之弈》（Teamfight Tactics）S19「棱彩音乐盛典」的独立配阵工具。史密奇的解锁目标是达到 9 级，并同时激活至少 9 种非唯一羁绊。输入本局合奏、手牌和纹章后，工具会优先推荐需要补最少棋子的阵容，再按购牌金币和需要分配的纹章数量排序。 [云顶之弈史密奇解锁条件](https://mobalytics.gg/tft/guides/set-19-unlock-smeech)

## 下载 Windows 版

下载 EXE 后双击打开。应用适用于 Windows 10 或 11 x64，使用系统的 Microsoft Edge WebView2 运行时。发布包内置 94 张弈子头像，显示头像和配阵计算均可离线完成。发布的 EXE 为未签名版本。 [下载 SmeechPlanner-win-x64.exe](https://github.com/cheer0111/smeech-unlock-planner/releases/latest/download/SmeechPlanner-win-x64.exe) · [WebView2 运行时](https://developer.microsoft.com/microsoft-edge/webview2/)

## 使用方法

1. 在「本局合奏」输入你确认有合奏的弈子。工具从 40 组名单中实时筛选，优先显示与你手牌重合更多的组合。唯一匹配时会自动补齐，仍有多组时可以点选一组，或用已确认的弈子计算。
2. 在「我的手牌」加入场上和备战席的棋子，例如 `妮蔻、2星莉莉娅、EZ`。输入部分名字可点选匹配结果，完整名单可批量粘贴。K/DA 棋子可以在弈子列表里设置星级。
3. 在「已有纹章」选择尚未装备的转职。每点一次「添加」计入一枚，同种多枚可重复添加。已经装备的纹章在「对局设置 → 已装备的纹章」记录携带者和羁绊。两处分别填写各自的纹章。
4. 点击「计算解锁阵容」，按上阵名单、待补弈子和「纹章分配」调整棋盘。「对局设置」可填写当前等级、额外人口和已解锁可搜的弈子，也可开启「只用已有棋子」。低于 9 级时按升到 9 级后的人口计算。

例如，场上有一星莉莉娅和一星妮蔻时，把一枚 K/DA 纹章给一星奥拉夫，K/DA 总星级就会达到 3 星。工具会把已有纹章分给符合条件的上阵弈子，包含方案中需要现搜的棋子。同一弈子只贡献一次同种羁绊。计算占用已登记纹章的装备栏，并将每个弈子剩余的装备栏视为可用，实际佩戴前请核对普通装备占用的位置。

达到搜索时限时，页面会标明当前找到的方案。输入和设置保存在当前浏览器或桌面应用中。

## 金铲铲之战与云顶之弈

两款游戏的 S19 19.1 规则共用这套解锁流程。内置数据以金铲铲之战 19.1 为基准，界面使用简体中文，弈子输入也支持已收录的英文名。阵容计算采用基础羁绊、合奏和纹章，娑娜按常驻合奏计算。不同补丁、玩法和临时羁绊效果以各自客户端的羁绊栏为准。

| 简体中文界面 | TFT 英文术语 |
| --- | --- |
| 史密奇 | Smeech |
| 合奏 | Collab |
| 纹章（转职） | Emblem |
| 大触打击乐 | Illbeats |

## 本地运行与构建

```bash
node scripts/serve.mjs
```

在浏览器打开本地页面。验证方式和 Windows 构建步骤见构建文档。 [本地页面](http://127.0.0.1:41623/) · [构建文档](BUILD.md)

## 数据来源

- 金铲铲之战 19.1 的版本公告、弈子表和羁绊表。 [版本公告](https://www.taptap.cn/moment/877554340288528895) · [弈子表](https://game.gtimg.cn/images/lol/act/jkzlk/js/19/19.19.1-S20/chess.js) · [职业羁绊表](https://game.gtimg.cn/images/lol/act/jkzlk/js/19/19.19.1-S20/job.js)
- 云顶之弈 19.1 的解锁机制和 S19 羁绊概览。 [版本公告](https://teamfighttactics.leagueoflegends.com/en-us/news/game-updates/teamfight-tactics-patch-19-1/) · [赛季概览](https://teamfighttactics.leagueoflegends.com/en-us/news/media/tft-set-19-prismatic-tour-overview/)
- 40 组合奏名单已逐组核对两份 S19 资料。 [Mobalytics](https://mobalytics.gg/tft/guides/set-19-collab-combinations) · [TFTClimb](https://www.tftclimb.com/en/cheatsheet/tft-collab)

仓库自带的网页预览使用文字棋子牌。 [第三方组件说明](THIRD_PARTY_NOTICES.md)
