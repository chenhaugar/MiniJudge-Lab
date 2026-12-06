# 台北捷運極致擬真模擬器（Taipei Metro Simulator）— Phase 6d

執行（需網路載入 Three.js r160）：在此資料夾開終端機 `python -m http.server 8000`（或 `npx serve .`），開啟 http://localhost:8000
測試：`node test/physics.test.mjs`、`node test/ops.test.mjs`（純邏輯；渲染需在瀏覽器實測）

## 檔案（沿用既有的模組化 src/ 架構；資料已集中）
- `src/metro-data.js`：**全部車站／路線／營運資料**（來源、可信度、已確認／待查證欄位）
- `src/track/`：layout.js（尺寸、軌位、折返線，純數值）、routeBuilder.js（路線＋高程，純數值）、Track.js（鋼軌、道床、橋面、橋墩、隧道、車廠）
- `src/station/`：Station.js（站體、月台、月台門）、StationManager.js（依距離載入／釋放）
- `src/train/`：Train.js（車廂、雙開門、錐形車頭車尾、跑馬燈）、TrainPhysics.js
- `src/simulation/`：Operations.js（AI 班表、折返、進站預報）、AutoPilot.js、DoorController.js、WalkRules.js（乘客行走）
- `src/camera/CameraManager.js`、`src/ui/`（HUD、Controls、Settings、Marquee）、`src/world/`（World、Scenery）、`src/main.js`
- `test/`：純邏輯測試

## 資料可信度
已用來源確認（見 metro-data.js SOURCES）：各站站體型式（地面／高架／地下）與月台型式、北投站（4 軌、一島二側、全長 168 m、寬 40 m：捷運工程叢書）、北投–新北投約 1.2 km、淡水站平日尖峰班距約 5 分 30 秒、站間距離（維基百科表格為主，缺漏處用推估並標 low）。
**仍為模擬值**：路線線形與轉角、月台長度、渡線／道岔實際位置、大安折返方式、淡水轉折軌、北投車廠位置（實際在忠義–復興崗之間）、各站周邊建築、區間車班距。

## 營運與折返（Phase 6d；折返設施皆為模擬配置，非真實工程）
- 淡水：站前橫渡線（月台南端外 10–130 m 的雙向交叉渡線）。列車在月台換端後經橫渡線轉到另一軌出站。
- 北投機廠：復興崗(R23)北側的地面車廠（西側 3 條股道，停放備用車）。區間車在北投月台1終點後，北行至機廠折返，再由 2號軌（月台2）往大安發車。
- 大安、R01：尾軌（袋狀軌，模擬；R01 尚無可靠資料）。
- 北投（高架）：月台1 | 1號軌(往淡水) | 2號軌 | 月台2/3(島式) | 3號軌(往象山) | 4號軌(新北投支線，單線) | 月台4；奇岩–復興崗為左側通行（維基），南北兩處交叉換邊並有互斥區。
- 新北投支線：由北投往 R23 方向出站後右轉；新北投為島式 2 股道（1 股營運、1 股備用）。
- 防撞：折返岔口、橫渡線、北投交叉換邊都有互斥區與保留規則；測試以 2 小時班表檢查任兩列車身重疊時橫向距離 ≥ 3.3 m（實測最小 4.00 m）。
