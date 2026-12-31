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

左下角可以切換四種風格（自然地圖集、方塊世界、六角戰棋、冒險王國）和白天、夜晚。選「當地時間」時，地圖會依所選地點現在是白天或晚上自動切換。配色都在 `public/themes.js`。

方塊世界、六角戰棋、冒險王國是 2.5D 遊戲風格：`public/game.js` 依目前視野，把真實的高度、水域和地表顏色取樣成格子，再堆出地形、樹林、山峰和城鎮。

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
| 地貌名稱 | Natural Earth 10m（geography_regions、lakes） |

全部不用金鑰，適合個人使用。要公開給很多人用時，翻譯應改成正式 API（`lib/translate.js` 的 `call`），地名應改用自架或付費服務（環境變數 `NOMINATIM_URL`）。

## 開發

`npm test` 跑測試，`npm run build:data` 重新產生國家資料。

更新地貌名稱：從 nvkelso/natural-earth-vector 的 `geojson/` 下載 `ne_10m_geography_regions_polys`、`ne_10m_geography_regions_elevation_points`、`ne_10m_lakes`，副檔名改成 `.json` 放進同一個資料夾，再執行 `node scripts/build-landforms.js <資料夾>`。
