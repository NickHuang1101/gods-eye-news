# 上帝之眼

2.5D 世界新聞地圖。點國家、省州、城市或行政區，就會列出當地今天的新聞，標題和摘要翻成繁體中文。

## 啟動

需要 Docker Desktop：

```
git clone https://github.com/NickHuang1101/gods-eye-news.git
cd gods-eye-news
docker compose up -d --build
```

打開 http://localhost:5178 。停止用 `docker compose down`。

不用 Docker 的話，裝 Node.js 20 以上，執行 `npm ci`、`npm start`。

## 操作

地圖縮放程度決定點到的層級：最遠是國家，接著是省州、城市，靠近街道時是行政區。點城市名稱會直接選那個城市。面板上方的地名可以切換到更大或更小的範圍。

### 世界快報

地圖上的盾牌是過去一天半內的國際新聞，跳動的驚嘆號是重大新聞，點一下會飛過去並打開當地新聞。右側「世界快報」是完整清單，「自動巡視」會輪流飛到各個現場，碰一下地圖就停止。快報每 12 分鐘更新一次。

重大與否由程式依標題判斷（`lib/classify.js`）：事件類型、死亡人數、地震規模和報導的媒體數。地點也是從標題比對國名和城市名，沒有提到城市時會標在國家中央，偶爾會判斷錯誤。

雲、船、飛機、熱氣球和海上的動物是裝飾，不是即時位置。晝夜分界和城市燈火依實際太陽位置計算。「動態」可以關掉。

### 地圖風格

下方工具列的「地圖風格」可以切換：

- 環遊世界：鮮豔的藍海、有厚度的島嶼大陸，擺滿各國地標與動物。
- 繪本世界：每一洲不同的粉彩色，像手繪插畫。
- 糖果樂園、氣球派對：山變成甜點或派對帽，樹變成棒棒糖或氣球。
- 自然地圖集：寫實地形。

前四種的地表由 `public/ground.js` 依真實海岸、高度與氣候畫出，山、樹、城鎮由 `public/game.js` 擺放。

光線選「即時晝夜」時，看世界會疊上真正的日夜分界，拉近後依畫面中央現在的天色切換。配色都在 `public/themes.js`。

自然地圖集會畫出寫實地形：山脈隆起，並標出高山、高原、平原、盆地、沙漠和湖泊的名稱，放大後會出現更多。看全世界時高度有放大，靠近後逐漸接近真實比例。

「今天」以當地時區計算。當地剛過午夜時今天的新聞很少，所以昨天 24 小時內的新聞會另外列在下面。

## 更新

在專案資料夾執行 `git pull`，再執行 `docker compose up -d --build`。已開啟的網頁會在十幾秒內發現新版本，倒數五秒後自動重新整理，並回到原本的位置和新聞。

## 資料來源

| 用途 | 來源 |
| --- | --- |
| 新聞 | Google 新聞 RSS、Bing 新聞 RSS |
| 翻譯 | Google 翻譯的免費網頁端點（非正式 API） |
| 地名 | OpenStreetMap Nominatim |
| 街道與建築 | OpenFreeMap |
| 國界 | Natural Earth（world-atlas） |
| 地表顏色 | OpenFreeMap 提供的 Natural Earth II |
| 地形高度 | AWS 上的 Terrain Tiles（Mapzen 等） |
| 地震 | USGS（規模 5.5 以上） |
| 城市位置 | Natural Earth 10m（populated_places） |
| 地貌名稱 | Natural Earth 10m（geography_regions、lakes） |

全部不用金鑰，適合個人使用。要公開給很多人用時，翻譯應改成正式 API（`lib/translate.js` 的 `call`），地名應改用自架或付費服務（環境變數 `NOMINATIM_URL`）。

## 開發

`npm test` 跑測試，`npm run build:data` 重新產生國家資料。

更新地貌名稱：從 nvkelso/natural-earth-vector 的 `geojson/` 下載 `ne_10m_geography_regions_polys`、`ne_10m_geography_regions_elevation_points`、`ne_10m_lakes`，副檔名改成 `.json` 放進同一個資料夾，再執行 `node scripts/build-landforms.js <資料夾>`。

更新城市：下載同一處的 `ne_10m_populated_places.geojson`，執行 `node scripts/build-cities.js <檔案>`。

山、樹、城鎮的圖片由 `scripts/sprites/render-cute.js` 用 three.js 產生，修改後執行 `node scripts/build-sprites.js`（需要 playwright-core 和 Chrome）。
