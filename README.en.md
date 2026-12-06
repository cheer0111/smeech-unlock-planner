# Smeech Unlock Planner

[简体中文](README.md) · English

An independent board planner for Golden Spatula and Teamfight Tactics (TFT) Set 19, Prismatic Tour. To unlock Smeech, reach level 9 and activate at least nine non-unique traits at once. Enter your Collab champions, owned champions, and emblems. The planner ranks boards by the fewest champions to buy, then by their total gold cost and the number of emblems you need to equip. [TFT Smeech unlock condition](https://mobalytics.gg/tft/guides/set-19-unlock-smeech)

## Windows download

Download and open the EXE on Windows 10 or 11 x64. It uses the system Microsoft Edge WebView2 Runtime. The release bundles all 94 champion portraits, and both portrait display and board calculation work offline. The executable is unsigned. [Download SmeechPlanner-win-x64.exe](https://github.com/cheer0111/smeech-unlock-planner/releases/latest/download/SmeechPlanner-win-x64.exe) · [WebView2 Runtime](https://developer.microsoft.com/microsoft-edge/webview2/)

## How to use it

1. Enter the confirmed Collab champions for your match under **本局合奏** (Current Collab). The planner filters the 40 recorded groups and lists the groups that overlap most with your roster first. A single match fills in the group automatically when you calculate. If several groups match, pick one or calculate using the confirmed champions.
2. Add the champions on your board and bench under **我的手牌** (Owned champions). Select a suggestion as you type or paste a list such as `Neeko, Lillia★★, Ezreal`. You can set K/DA star levels in the champion picker.
3. Add unequipped emblems under **已有纹章** (Owned emblems). Each press of **添加** (Add) adds one copy. Use **对局设置 → 已装备的纹章** (Match settings → Equipped emblems) for emblems that already have a wearer. Enter each emblem in the section that reflects where it is now.
4. Select **计算解锁阵容** (Find a board). The result shows the lineup, any champions to buy, and **纹章分配** (Emblem assignments). Use the match settings to enter your level, extra team slots, and unlocked shop champions, or restrict the search to owned champions. Below level 9, the planner calculates for the board size you will have at level 9.

For example, if you field one-star Lillia and one-star Neeko, giving a K/DA Emblem to a one-star Olaf brings the K/DA total to three stars. The planner can assign an emblem to a champion you still need to buy. Each wearer contributes to a given trait once. The planner reserves item slots for recorded equipped emblems and assumes the remaining slots are free. Check which slots your other items occupy before equipping emblems in game.

If the search reaches its time limit, the result indicates that it is showing the best boards found so far. Inputs and settings are saved locally in the current browser or desktop app.

## Golden Spatula and Teamfight Tactics

The same workflow applies to the Set 19 patch 19.1 unlock in both games. The built-in data uses the Golden Spatula 19.1 snapshot. The interface is in Simplified Chinese and champion search accepts the English aliases included in the roster. The planner counts base traits, Collab, and emblems, including Sona's permanent Collab trait. Use your in-game trait panel to confirm patch, game mode, and temporary trait effects.

| Simplified Chinese interface | TFT English term |
| --- | --- |
| 史密奇 | Smeech |
| 合奏 | Collab |
| 纹章（转职） | Emblem |
| 大触打击乐 | Illbeats |

## Run locally and build

```bash
node scripts/serve.mjs
```

Open the local page in a browser. See the build guide for tests and Windows packaging. [Local page](http://127.0.0.1:41623/) · [Build guide](BUILD.en.md)

## Data sources

- Golden Spatula 19.1 patch notes, champions, and traits. [Patch notes](https://www.taptap.cn/moment/877554340288528895) · [Champions](https://game.gtimg.cn/images/lol/act/jkzlk/js/19/19.19.1-S20/chess.js) · [Class traits](https://game.gtimg.cn/images/lol/act/jkzlk/js/19/19.19.1-S20/job.js)
- Teamfight Tactics 19.1 unlock mechanics and Set 19 trait overview. [Patch notes](https://teamfighttactics.leagueoflegends.com/en-us/news/game-updates/teamfight-tactics-patch-19-1/) · [Set overview](https://teamfighttactics.leagueoflegends.com/en-us/news/media/tft-set-19-prismatic-tour-overview/)
- The 40 recorded Collab groups were checked against two Set 19 resources. [Mobalytics](https://mobalytics.gg/tft/guides/set-19-collab-combinations) · [TFTClimb](https://www.tftclimb.com/en/cheatsheet/tft-collab)

The repository's browser preview uses text tiles for champions. [Third-party component notices](THIRD_PARTY_NOTICES.md#third-party-component-notices)
