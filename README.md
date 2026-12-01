# 英文單字練習

純靜態的英文單字練習網站，用手機或電腦都能練。目前收錄 **練習1**（70 個）、**練習2**（81 個）、**練習3**（76 個）、**練習4**（85 個）、**練習5**（79 個）、**練習6**（74 個）、**練習7**（81 個）、**練習8**（74 個）、**練習9**（72 個）、**練習10**（84 個）、**練習11**（59 個，頁面尚未到齊）、**練習12**（77 個）、**練習13**（80 個）、**練習14**（83 個）、**練習15**（73 個）、**練習16**（78 個）、**練習17**（74 個）、**練習18**（77 個）、**練習19**（80 個）、**練習20**（77 個）、**練習21**（77 個）、**練習22**（82 個）、**練習23**（72 個）、**練習24**（77 個）、**練習25**（93 個）、**練習26**（69 個）、**練習27**（74 個）、**練習28**（76 個）、**練習29**（76 個）、**練習30**（74 個）、**練習31**（81 個），合計 2385 個。練習29 另有 23 個片語，練習30 有 28 個，練習31 有 40 個。

可以練的方式：

- 字卡：翻面、上一張、下一張、洗牌
- 選擇題：英選中、中選英，或混合出題
- 拼字：看中文意思，拼出英文
- 聽音拼字：聽美式英語發音，再把單字拼出來
- 例句填空：例句裡的單字會被挖空，字尾變化（例如 argued、clauses）也認得出來
- 單字列表：依單元瀏覽，可用英文或中文搜尋
- 片語字卡、片語選擇：目前只有練習29、練習30、練習31。選「全部單元」會把這三個單元的片語放在一起練。片語紀錄和單字紀錄分開存在 localStorage。
- 情境對話：首頁「情境對話」目前有「機場」和「登機」。可以閱讀對白、隱藏中文、朗讀單句或全部播放、選一個角色做角色扮演，也可以練該情境的重點單字和句型。廣播這類角色會朗讀，但不列入可扮演的角色。

每個單字都可以按「發音」。例句出現時可以按「唸例句」，把整句英文唸出來。答對、答錯次數，以及「不熟」清單，存在這台裝置的 localStorage。可以只練不熟、或答錯比答對多的字。清除紀錄前會再問一次。情境對話的進度存在另一個 localStorage 鍵，清除單字紀錄時不會一併刪掉。

## 打開網站

<https://solymx.github.io/english-vocab-practice/>

合併到 `main` 之後，GitHub Actions 會把這個倉庫發佈到 GitHub Pages。如果是第一次開啟，請到倉庫 **Settings → Pages → Build and deployment**，來源選 **GitHub Actions**。

## 本機預覽

在倉庫根目錄執行：

```bash
python3 -m http.server 8000
```

瀏覽器打開 <http://127.0.0.1:8000/>。

請用本機伺服器開，不要直接點開 `index.html`。直接開檔案時，瀏覽器會擋住讀取 JSON。

## 頁面與載入

首頁只讀 `data/units.json` 和 `data/dialogues/index.json`。進入某個練習或情境時才下載該份 JSON，並留在記憶體裡。選「全部單元」才會一次載入全部字表，畫面上會先顯示「載入中…」。

每個練習都有自己的網址，可以收藏，重新整理後還在同一頁，瀏覽器的上一頁也回到上一頁：

- `#/unit/12`：練習12 的練習方式
- `#/unit/12/flashcard`：練習12 的字卡。其他模式是 `quiz`、`spell`、`listen`、`cloze`、`list`、`phrases`、`phrase-quiz`
- `#/unit/all/flashcard`：全部單元
- `#/dialogue/airport`：機場對話。登機是 `#/dialogue/boarding`

`sw.js` 會快取靜態檔，讓第二次開啟少等網路。更新網站時把 `sw.js` 裡的 `CACHE` 名稱改掉，舊快取會在新的 service worker 啟用時清掉。單字、片語和對話的進度仍放在原來的 localStorage 鍵。

## 怎麼加一個單元

1. 新增 `data/unit-02.json`，格式比照 `data/unit-01.json`。
2. 在 `data/units.json` 的 `units` 陣列加一筆。`file` 只能是檔名，例如 `unit-02.json`。
3. 每個單字必填 `id`、`word`、`pos`、`zh`、`example`、`exampleZh`。
4. `id` 全站不可重複。建議加上單元前綴，例如 `u02-offer`。
5. `example` 必須包含字頭，或一般字尾變化：`-s`、`-es`、`-ed`、`-ing`、去詞尾 e 再加 ing／ed，或像 deferred 這種重複最後一個子音。例句填空靠這些形式找到要挖空的字。
6. `notes` 和 `related` 可以省略。`related` 的每一項要有 `word`、`pos`、`zh`。

```json
{
  "id": "u02-offer",
  "word": "offer",
  "pos": "n.",
  "zh": "要約；出價",
  "example": "We sent a written offer before the meeting.",
  "exampleZh": "我們在會議前送出了書面要約。",
  "notes": "make an offer 是提出要約。",
  "related": [
    { "word": "counteroffer", "pos": "n.", "zh": "反要約" }
  ]
}
```

介面文字用繁體中文（台灣用語）。路徑都是相對的，所以放在 GitHub Pages 的 `/english-vocab-practice/` 底下也能運作，不需要建置。

## 怎麼加一個情境對話

1. 新增 `data/dialogues/airport.json` 這種檔案。一個情境可以有多個 Part、角色、對白（英文與中文）、舞台說明、重點單字片語和句型。
2. 在 `data/dialogues/index.json` 的 `dialogues` 陣列加一筆。`file` 只能是檔名，例如 `airport.json`。
3. 角色要有 `id`、`name`、`zh`。對白的 `role` 必須是其中一個 `id`。舞台說明用 `"kind": "stage"` 和 `text`。
4. 首頁和「情境對話」清單會自動出現新情境。練習紀錄存在 `evp.dialogue-progress.v1`，和單字的 `evp.progress.v1`、片語的 `evp.phrase-progress.v1` 分開。

## 資料來源

字表依使用者自己的學習用書，只供個人學習。練習1 對應該書 Unit 1「談判與簽約」（Track 0001–0070），練習2 對應 Unit 2「市場行銷」（Track 0071–0151），練習3 對應 Unit 3「併購與轉讓」（Track 0152–0227）。練習4 對應書中「工廠與生產」（Track 0228–0312），練習5 對應「產品研發」（Track 0313–0391），練習6 對應書中標成 Unit 3「品質控管」的字表（Track 0392–0465）。練習7 對應書中 Unit 4「組裝作業」（Track 0466–0546），練習8 對應 Unit 1「銀行與金融服務」（Track 0547–0620），練習9 對應 Unit 2「投資理財」（Track 0621–0692，含 unfavorable 到 volatility），練習10 對應 Unit 3「稅務與會計」（Track 0693–0776）。練習11 對應書中 Unit 1「辦公用品」，目前只收這次頁面上的字：bookcase 到 knob（Track 0777–0809）以及 shelf 到 wastepaper（Track 0827–0852）。Track 0810–0826，以及 bookcase 之前的字，等頁面補上再加。練習12 對應書中 Unit 2「電話與傳真」（Track 0855–0931，absentminded 到 wireless）。Track 0853–0854 這次沒有頁面，先不收。練習13 對應書中 Unit 3「會議安排」（Track 0932–1011，absent 到 vote）。練習14 對應書中 Unit 4「電子郵件」（Track 1012–1094，activate 到 write）。練習15 對應書中 Unit 1「詢價與報價」（Track 1095–1167，abundant 到 worthy）。練習16 對應書中 Unit 2「訂單與出貨」（Track 1168–1245，average 到 waterproof）。練習17 對應書中 Unit 3「發票與付款」（Track 1246–1319，allocate 到 waybill）。練習18 對應書中 Unit 4「投訴與理賠」（Track 1320–1396，accountable 到 warranty）。練習19 對應書中 Unit 1「建築與材料」（Track 1397–1476，alloy 到 wood）。練習20 對應書中 Unit 2「租賃房屋」（Track 1477–1553，admirable 到 widespread）。練習21 對應書中 Unit 1「音樂與愛好」（Track 1554–1630，ability 到 violin）。練習22 對應書中 Unit 2「電影與影視」（Track 1631–1712，acting 到 watchful）。練習23 對應書中 Unit 3「劇場演出」（Track 1713–1784，aisle 到 viewless）。練習24 對應書中 Unit 4「新聞媒體」（Track 1785–1861，affair 到 trim）。練習25 對應書中 Unit 1「疾病與症狀」（Track 1862–1954，abdomen 到 virus）。練習26 對應書中 Unit 2「藥品與功效」（Track 1955–2023，abnormal 到 withstand）。練習27 對應書中 Unit 3「醫療人員」（Track 2024–2097，adhere 到 weight；重疊頁的 jog 到 owe 只收一次）。練習28 對應書中 Unit 4「醫院與療程」（Track 2098–2173，acute 到 wheelchair）。練習29 對應書中 Unit 1「電子與資訊科技」（Track 2174–2249，accordingly 到 version）。練習30 對應書中 Unit 2「電腦操作」（Track 2250–2323，access 到 website）。練習31 對應書中 Unit 3「實驗室與研發環境」（Track 2324–2404，achieve 到 weight）。網站介面只顯示練習1 到練習31，不顯示書本單元名稱。順序、字頭、詞性與簡短中文對應該書。例句、中文翻譯和用法筆記是另行撰寫的，不是書中原文。練習29 到練習31 的片語英文和中文依該書片語表，放在 `data/phrases-29.json`、`data/phrases-30.json`、`data/phrases-31.json`，並在 `data/units.json` 用 `phrases` 欄位登記。首頁選好單元後，點「片語字卡」或「片語選擇」即可練習。
