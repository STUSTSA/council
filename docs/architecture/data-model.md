# 資料模型

全部是 Cloud Firestore（Native mode）頂層集合，資料庫位置建議 `asia-east1`（台灣，建立後不能改）。分級代號見 [permissions.md](permissions.md)：L0 公開、L1 內部（02A：任何已登入的 Google 帳號）、L2 部門、L3 秘書處授權、L4 會長室；「本人」＝文件屬於登入者自己。

## 1. 共用約定

| 項目 | 約定 |
|---|---|
| 文件 ID | 遷移來的資料用 `{deptId}__{舊ID}`（決定性，重跑覆寫同一份）。02D：看板（`firestore` 模式）新建的卡片、時間事件、議題、週報、標籤也用 `{deptId}__{畫面上的 ID}`（畫面上的 ID 是 `uid()` 產生的隨機字串；讀回來拿掉前綴，畫面上的 ID 不變）。邀請、申請等其他新資料用 SDK 產生的隨機 ID |
| 時間 | 一律存 Firestore `Timestamp`。使用者輸入的日期時間以 `Asia/Taipei` 解讀（台灣沒有日光節約時間）。只有日期的欄位另存 `allDay: true` |
| 日期、時刻的文字欄位 | 保留使用者原本輸入的文字的欄位（議題的 `start`／`end`／`doneAt`、處理紀錄的 `date`、週報的 `date`、時間標記的 `startRaw`／`endRaw`、卡片的 `roundAt`／`touchedAt`／`touched[]`）只有三種格式：日期 `YYYY-MM-DD`、月份 `YYYY-MM`（`range`）、時刻 `YYYY-MM-DD` 或 `YYYY-MM-DD[T 或空白]HH:MM[:SS]`。規則（04，permissions.md 第 5.1i 節）與網頁讀取（`store-map.js` 的 `tidy`）都照這一組 |
| 伺服器時間 | `createdAt`、`updatedAt`、稽核時間用 `serverTimestamp()`，規則要求 `== request.time`〔已驗證 P5〕 |
| 操作者 | `createdBy`、`updatedBy` 存 UID，規則要求 `== request.auth.uid`。畫面上的名字從 `profiles` 查，不在每份文件重複存信箱 |
| 版本號 | 受保護的文件有 `rev`（整數，每次寫入加 1），與稽核紀錄鏈結，見 [invitations-roles-audit.md](invitations-roles-audit.md) 第 3 節 |
| 部門代號 | 沿用 `dept/config.js` 的代號：`rights`（權益部，舊檔 `data.json`）、`events`、`affairs`、`president`、`secretariat`、`marketing`、`pr`、`finance`、`works`、`fruit`（已對照 `dept/config.js`） |
| 刪除 | 02A 修正：卡片的刪除是**永久刪除**，連同版本與時間事件一起移除，沒有軟刪除、不能復原（流程見 [permissions.md](permissions.md) 第 5.1 節）。其他一般資料的刪除照各集合的規則 |
| 欄位白名單 | 每個集合的可寫欄位在規則裡用 `keys().hasOnly([...])` 限制〔待驗證〕 |

## 2. 組織、部門、使用者

### `departments/{deptId}`：L0 公開
| 欄位 | 型別 | 說明 |
|---|---|---|
| `name` | string | 部門名稱（例「權益部」） |
| `short` | string | 簡稱 |
| `order` | int | 總覽排序 |
| `color`、`icon` | string | 總覽卡片外觀（對應 `dept/config.js`） |
| `active` | bool | 是否顯示在總覽 |
寫入：L4。這是唯一不登入就讀得到的部門資訊。

### `deptSettings/{deptId}`：L1 讀、該部門管理員寫
| 欄位 | 說明（舊欄位） |
|---|---|
| `title` | 看板標題（`title`） |
| `range` | `{start, end}` 時間軸範圍（`range`） |
| `reportBase` | `{date, issues}` 週報基準（`reportBase`） |
| `follows` | `[{id, dept, kind, ref}]`，`ref`＝文件 ID，≤ 100 筆。`president`＝會長室追蹤（收藏）清單；其他部門（2026-12-25）＝學期資料裡勾了保留的自己的項目（`dept`＝自己，`kind`＝`done` 卡片／`issue` 議題／`week` 週報），過了開學日還要讀進現行畫面的就是這幾筆 |
| `docs` | 會長室文件連結 `[{id, name, url}]`（`docs[]`） |
| `rev`、`updatedAt`、`updatedBy` | |

02D：看板每次改部門設定都同批寫 `auditLogs/deptSettings_{deptId}_{rev}`（`action: 'update'`、`after.fields`＝改了哪些欄位）。

### `org/config`：L0 讀、L4 寫
`yearLabel`、`termStart`、`semester`（來源：秘書處檔）。`termStart`（2026-12-25 起）可以是一個日期，或每學期一個日期的陣列（總管理員在「開學日」改過之後）；讀的時候一律經 `core/js/term.js`，資料檔格式（備份、匯出）仍是一個日期＝現在這個學期的。過了下一個開學日，看板只讀這學期的卡片、週報、時間事件，見 [讀取量.md](讀取量.md)。

### `users/{uid}`：本人與 L4
| 欄位 | 說明 |
|---|---|
| `email` | 規則要求 `== request.auth.token.email` |
| `createdAt`、`lastLoginAt` | |
本人建立與更新（只能改 `lastLoginAt`）。**信箱只放這裡**，不出現在其他 L1 可讀的文件。

### `profiles/{uid}`：L1 讀、本人寫
`displayName`（1～40 字）、`photoURL`（null 或 https 網址，最多 500 字；04）、`updatedAt`。卡片的負責人、版本歷史的修改者都用這裡的名字顯示。

### `roles/{uid}`：本人讀自己、L4 讀全部；寫入見 [invitations-roles-audit.md](invitations-roles-audit.md)
| 欄位 | 型別 | 說明 |
|---|---|---|
| `super` | bool | 會長室總管理員 |
| `depts` | map | `{deptId: 'admin' \| 'editor'}` |
| `rev` | int | 版本號（稽核鏈） |
| `lastVia` | string | `invite` \| `request` \| `manual` \| `revoke` |
| `lastRef` | string | 邀請雜湊或申請 ID |
| `updatedAt`、`updatedBy` | | |
沒有 `roles` 文件、或 `super` 不是 true 且 `depts` 為空的登入者＝一般登入者：讀得到 L0、L1，不能寫，可以申請部門角色（02A 定案；01A-R 的 `viewer` 欄位取消，規則不接受這個欄位）。

### `deptMembers/{deptId}__{uid}`：專員名單（03 F3）；同部門的編輯者、管理員與總管理員讀，本人或總管理員寫

`{deptId, uid, at}`，沒有其他欄位（沒有信箱、角色等級、名字）。用途：選專員時列出同部門全部有角色的人，名字照舊從 `profiles` 讀。為什麼另外一份：`roles/{uid}` 裡有 `super`、其他部門、`lastRef`（邀請雜湊）等不能給別人看的欄位，規則不能只開放其中一個欄位，所以改用只含部門與 uid 的名單（使用者 2026-11-17：只開放名稱，不開放信箱與其他欄位）。
- 誰寫：本人登入時替自己有角色的部門補上（`fb-account.js` 的 `rosterSelf`；建立時規則用 `getAfter(roles/本人)` 確認真的有那個部門的編輯者／管理員）；總管理員改角色、核准申請、撤權之後替那個人對齊，打開「人員」時整份對齊（`rosterSync`）。
- 誰刪：總管理員、本人；同部門的人可以刪「已經沒有這個部門角色」的那份（過期）。不能改。
- 誰讀：`isEditor(deptId) || isSuper()`，查詢一定要帶 `deptId ==`；自己那一份（ID 結尾是自己的 uid）不論存不存在都可以 `get`（登入時先查有沒有再補）。別部門的成員、沒有角色的登入者、未登入都讀不到（rules-03-roster M-01～M-07）。
- 已知限制：名單跟角色在不同的寫入裡對齊（不是同一批），撤權後如果對齊那一批沒寫成，被撤的人會留在名單上直到總管理員下次打開「人員」；只影響同部門的人看到的名字，不影響任何權限（權限只看 `roles`）。

### `roleRequests/{uid}_{deptId}`：本人與 L4
04 起每人每個部門一份（[invitations-roles-audit.md](invitations-roles-audit.md) 第 9.7 節）；04 之前的文件 ID 是 SDK 亂數，照舊讀得到、能決定。
`uid`、`deptId`、`role`（`admin`｜`editor`；02A 拿掉 `viewer`）、`note`、`legacyRef`（選填，要認領的舊身分）、`status`（`pending`｜`approved`｜`rejected`｜`cancelled`）、`createdAt`、`decidedBy`、`decidedAt`、`rev`。

### `invitations/{sha256(token) 小寫十六進位}`：L4 讀寫；核銷者只能 `get`
`deptId`、`role`（`admin`｜`editor`；02A 拿掉 `viewer`）、`legacyRef`、`boundEmail`（選填）、`note`、`status`（`active`｜`used`｜`revoked`）、`createdBy`、`createdAt`、`expiresAt`（預設與上限都是建立後 10 分鐘，01A-R）、`usedBy`、`usedAt`、`token`（核銷時才寫入）、`revokedBy`、`revokedAt`、`rev`。詳見 [invitations-roles-audit.md](invitations-roles-audit.md)。

### `legacyIdentities/{deptId}__{舊身分ID}`：L1 讀、L4 寫（核銷時本人可認領）
新建時規則檢查（2026-11-20）：文件 ID 的部門前綴等於 `deptId`、舊身分 ID 是英數、底線、連字號（最多 80 字）、`name` 最多 60 字、`oldRole` 只有 `admin`／`member`。
`deptId`、`name`、`oldRole`（`admin`｜`member`）、`createdAt`（原字串）、`claimedBy`（UID 或 null）、`claimedAt`、`rev`。**不搬** `kdf`、`tok`。

### `auditLogs/{集合}_{文件ID}_{rev}`：L4 讀；只能新增
`col`、`docId`、`rev`、`action`、`actor`、`at`、`before`、`after`、`ref`。詳見 [invitations-roles-audit.md](invitations-roles-audit.md) 第 3 節。
02B：卡片刪除紀錄 `auditLogs/cards_{卡片ID}_purge_{亂數}`（`col: 'cards'`、`action: 'purge'`、`rev`＝卡片版本號、`before: {title, deptId, state}`、`after: {state: 'purging'}`、`ref`＝亂數），見 [permissions.md](permissions.md) 第 5.1c 節。

## 3. 看板內容（L1 讀；該部門管理員／編輯者寫）

### `cards/{id}`：即時回報卡
| 欄位 | 說明（舊欄位） |
|---|---|
| `deptId` | 建立後不能改 |
| `title` | 名稱（`name`） |
| `blocks` | 逐行內容（03 定稿）：四個一樣長的陣列 `{id: [], text: [], check: [], time: []}`，第 n 行＝四個陣列的第 n 個。`id`＝行 ID（`safeId`、同一張卡片裡不重複；插入、刪除一行時勾選與時間跟著 ID 走）；`text`＝文字（每行最多 1000 字、不能有換行）；`check`＝`null`（純文字）、`false`／`true`（核取，沒勾／勾了）；`time`＝`null` 或這張卡片 `timeIds` 裡的一個時間事件 ID（時間＋核取；那份事件的 `blockId` 指回這一行）。最多 50 行。遷移的舊卡片由 `desc` 依換行切開，每行一個純文字行（`{卡片ID}_L{序號}`）。不用「每行一個物件的陣列」：規則沒有迴圈，逐行檢查形狀的運算式數量跟行數成正比，模擬器實測十行就超過每個請求 1000 個運算式的上限；四個陣列可以整欄一次檢查（`firestore.rules` 的 `blocksOk`）。02D 遷移寫的是 `[{id, text, check: null, timeId: null}]`：網頁讀得到，改內容時換成新格式（規則接受舊格式原樣留著，改了 `blocks` 就要是新格式）。不記勾選的人與時間（版本歷史有誰在何時改過）；生成週報要知道「這七天勾了哪些行」時，拿這段期間開始前的最後一版跟現在比（`store-firestore.js` 的 `checkedBefore`，查詢 Q9＋每張卡片多讀一份版本） |
| `timeIds` | 這張卡片的**全部**時間事件 ID（`times[]` 搬到 `events` 後的 ID；行層級的也列在這裡，`blocks.time[n]` 指向其中一個）。02A：規則要求屬於卡片的時間事件一定列在這裡，永久刪除靠它確認全部刪光 |
| `issueId` | 母議題（`issueId`，改新 ID） |
| `staff` | 負責人：UID 或 `legacy:{deptId}__{舊身分ID}`（`staff[]`） |
| `labels` | 標籤 ID（`labels[]`，改新 ID） |
| `links` | 連結（`links[]`）＝`[{id, name, url, color}]`。03 審查：最多 10 個、`color` 只能是 `#rrggbb`（規則 `linksOk`，改了超連結才檢查；[permissions.md](permissions.md) 第 5.1f 節） |
| `report` | 會議要報告（`report`） |
| `reportAt` | 標記報告當下的台灣時間 `YYYY-MM-DD HH:mm`（05）；只有 `report` 為 true 才有；每週三 00:00（台灣）前的標記失效 |
| `state` | `open` \| `done` \| `purging`（02A：永久刪除進行中，不可逆；拿掉 `deleted`） |
| `doneAt`、`deletedAt`、`deletedBy` | （`doneAt`）；`deletedAt`、`deletedBy`＝開始永久刪除的時間與人 |
| `purgeLog` | 02B：開始永久刪除時寫入的亂數，指向刪除紀錄 `auditLogs/cards_{id}_purge_{purgeLog}`；新建、一般編輯都不能帶（[permissions.md](permissions.md) 第 5.1c 節） |
| `order` | 排序值 |
| `round`、`roundAt`、`touched`、`touchedAt`、`fromEv` | 燈號與舊分段紀錄，原樣保留 |
| `version` | 每次內容修改加 1，與 `cards/{id}/versions/{version}` 對應 |
| `createdAt`、`createdBy`、`updatedAt`、`updatedBy` | （`createdAt` 舊字串轉時間） |
| `legacyDesc` | 遷移時的原始說明全文（回復與比對用；03 之後不再寫入） |
| `importBatch` | 遷移批次 ID（只有遷移資料有） |
單一文件上限 1 MiB〔文件〕；以目前最長的說明估算遠低於上限〔推論〕。

### `cards/{cardId}/versions/{version}`：跟母卡片同一個讀取條件；只能新增，只能隨永久刪除刪掉
（01A-R：從頂層 `cardVersions/{cardId}_{version}` 改成子集合，讀取條件跟著母卡片。02A：永久刪除時由新往舊一起刪掉，見 [permissions.md](permissions.md) 第 5.1 節。）
`cardId`、`deptId`、`version`、`title`、`blocks`、`times`（當時的時間值快照）、`state`、`by`、`at`、`imported`（遷移產生的第 1 版為 true）、`importBatch`（只有遷移產生的第 1 版有，等於母卡片的批次；01B R1）。`title`、`blocks`、`state`、`deptId`、`by`、`at` 由規則比對批次後的卡片；03 起 `blocks` 也照卡片的 `blocksOk` 檢查形狀。

### `issues/{id}`：母議題
`deptId`、`title`、`cur`（目前階段）、`start`、`end`（原字串＋時間）、`note`、`tags`、`labels`、`links`、`staff`、`markers`（陣列，保留舊結構，`evId`／`tmId` 改新 ID）、`doneAt`、`order`、`rev`、`updatedAt`、`updatedBy`、`icon`（選填，2026-11-24：活動專案的圖示名稱，`core/js/icons.js` 的 `ICO_PICK` 其中一個；規則只收 24 字以內的小寫英數，畫面不認得的名稱當成沒有）。

### `weeks/{id}`：週報
`deptId`、`date`、`text`、`auto`、`createdAt`、`updatedBy`。

### `labels/{id}`：人事時地物標籤
`deptId`、`kind`、`name`。

### `events/{id}`：統一的時間事件
| 欄位 | 說明（舊欄位） |
|---|---|
| `deptId` | |
| `cardId`、`blockId` | 來源卡片與行（舊資料只有 `cardId`；03：時間＋核取那一行的行 ID，規則只檢查是 `null` 或 `safeId`）。02A：有 `cardId` 時必須列在那張卡片的 `timeIds`、跟卡片同部門；`cardId` 建立後不能改 |
| `label` | 標記名稱（`times[].label`） |
| `start`、`end` | Timestamp；`startRaw`、`endRaw` 原字串 |
| `allDay` | 只有日期 |
| `place` | 地點（`times[].place`） |
| `toIssue` | 也顯示在母議題（`times[].toIssue`） |
| `scope` | `dept` \| `all-activity`（全會活動，只有活動部能設）\| `all-meeting`（全會會議，只有秘書處能設） |
| `visibility` | `internal` \| `public`（公開活動，L0 可讀） |
| `title`、`summary` | 只有 `public` 時使用：對外顯示的標題與簡介 |
| `rev`、`updatedAt`、`updatedBy` | |
`visibility: 'public'` 的文件整份對外公開，所以規則要求這種文件只能有公開欄位（不放卡片內文）〔待驗證〕。

### `grants/meetingEdit`：L1 讀、L4 寫
`until`（Timestamp）、`by`、`at`、`rev`。秘書處跨部門修改的開關（舊 `meetGrant`）。

### `meetingMinutes/{YYYY-MM-DD}`：L3
舊 `minutes[]` 的結構原樣保留：`date`、`by`、`items[]`。會議資料放在同一份的 `agenda`（2026-12-25 起多一個選填的 `agenda.drive`＝`{id 雲端檔案, uid 建立那個檔的帳號, folder, folderName, at 最後一次存的時間, sig 那時紙上文字的檢查碼}`，存到 Google 雲端硬碟之後才有；只存 ID，連結在畫面上組，權杖不存）。

### `libFiles/{id}`：文件庫目錄（2026-12）；讀依 `vis`（all＝L1、dept＝該部門、lead＝會長室），寫＝該部門編輯者以上
`title`（1～120 字）、`cat`、`deptId`（部門或 `org`）、`year`（民國學年字串，8 月起算新學年）、`date`（YYYY-MM-DD）、`vis`（all／dept／lead）、`note`（≤1000）、
`versions`（1～30 筆 `{url, label, note, at, by}`，只能往後加）、`finalV`（定稿是第幾版，0＝沒有）、`rev`、`createdBy`、`createdAt`、`updatedBy`、`updatedAt`。ID＝網頁產生的 `f`＋20 個十六進位字。規則見 [permissions.md](permissions.md) 第 5.1m 節。

## 4. 預約（06）

見 [booking.md](booking.md)。集合：`calendars/{ownerId}`（L1 讀設定、管理者寫）、`openWindows/{id}`（L1）、`slots/{ownerId}_{格號}`（L1，只有忙／閒）、`bookings/{id}`（申請人本人與管理者）、`busyBlocks/{id}`（只有管理者；有 `status`、`rev`，不能硬刪）、`bookingQuota/{ownerId}_{uid}`（本人與管理者）。

## 5. 點名（07）

全部 L3（秘書處管理員／編輯者與總管理員；刪除只有總管理員）。欄位（07 第一個 PR 定稿）：
- `attendanceMembers/{id}`：`name`、`dept`（部門名稱）、`role`（職稱）、`active`、`updatedAt`、`updatedBy`。名冊由秘書處貼上匯入，不從帳號帶（會長室只能讀，2026-12-15）。會議資料的主席預設用 `role` 是「會長」（或「學生會會長」）、`active` 的那一位（2026-12-28；單欄查詢，不用另外建索引）。
- `attendanceSessions/{id}`：`title`（2026-12-06 起畫面沒有「場次」：第一次點人時自動建一筆，名稱固定「點名」；舊資料的名稱照舊）、`date`（YYYY-MM-DD，台灣時間）、`at`（那天 00:00 的時間戳，排序用）、`createdAt/By`、`updatedAt/By`。
- `attendanceRecords/{sessionId}_{memberId}`：`sessionId`、`memberId`、`status`（`present`｜`leave`｜`absent`｜`none`；沒有文件或 `none`＝還沒點。`none` 是 2026-12-06 加的「退回還沒點」，因為規則不讓秘書處刪文件；讀的時候一律當成沒有紀錄）、`sessionAt`（Q29 用）、`updatedAt/By`。決定性 ID，快速連點只會覆寫同一份。
規則目前只擋「誰能讀寫」，不檢查欄位形狀與紀錄 ID（待辦，另開規則 PR）。

## 5a. 氣墊樂園切結書（2026-12，`airpark/`）

`airparkWaivers/{id}`：活動參加者線上簽的切結書。ID 由前端隨機產生 20 碼英數（`^[A-Za-z0-9]{20}$`），確認碼＝前 6 碼大寫。
欄位：`v`（固定 2）、`name`（1～40）、`studentId`（系級／學號 0～40，選填：可以空白或不送，2026-12-08 起網站不送）、`phone`（電話：數字和 + - ( ) # 空白、+ 只能在最前面，數字 7～15 個、24 字以內；2026-12-08 起不限制固定碼數，外籍生的國際號碼也可以，之前是 `^09[0-9]{8}$`）、`birth`（`YYYY-MM-DD`）、`emgName`（1～40）、`emgRel`（關係／電話 1～60；2026-12-08 起網站紙上分「關係」「電話」兩格填，存成「關係 / 電話」，拆回兩格用 `airpark/waiver-name.js` 的 `waiverRel.split`，之前一格自由填的也拆得開）、`photoConsent`（bool）、`agree`（必須 true）、`minor`（bool，必須＝生日晚於 `2008-12-08`，也就是活動第一天 2026-12-08 還沒滿十八歲）、`sig`（PNG data URL，≤200000 字）、`status`（成年送出就是 `signed`；未成年送出是 `pending`）、`createdAt`（＝`request.time`）。
未成年送出時可以先帶 `guardianRel`（法定代理人的關係／電話 1～60，學生填，2026-12-08 起網站必填；成年不能帶；格式同 `emgRel`）。法定代理人簽名後多四欄：`guardianName`（1～40）、`guardianRel`（學生填的可以照用或改掉；學生沒填就在這時補上）、`guardianSig`（PNG data URL）、`guardianAt`（＝`request.time`），`status` 改成 `signed`。舊的 `v:1`（2026-12-07 第一版，代理人在學生的手機上一起簽）不再收；開發專案裡如果已經有，總管理員照樣讀得到。
`airparkWaiverStatus/{id}`（同一個 ID，只有未成年那份有）：`status`（`pending`｜`signed`）、`at`（＝`request.time`）。沒有個資：學生的入場憑證用 onSnapshot 即時看家長簽好了沒；家長打開已經簽過的連結時，靠它顯示「已經簽好了」。
權限（家長沒有帳號，所以連結裡的 20 碼 ID 就是鑰匙）：
- 新增：不用登入；欄位、型別、長度、伺服器時間全部檢查。未成年那份要同一批建狀態文件（`existsAfter`／`getAfter`）；狀態文件不能單獨建、不能幫已經存在的那份補建、成年那份不能有。
- 讀：全部只有總管理員（`get`／`list`）。未成年那份在 `pending` 而且送出 7 天內，任何拿到 ID 的人可以 `get`（不能 `list`，ID 猜不到）。狀態文件任何人可以 `get`、不能 `list`。
- 改：只有「法定代理人簽名」一種：`pending`、送出 7 天內、只能加上代理人四欄並把 `status` 改成 `signed`，同一批把狀態文件也從 `pending` 改成 `signed`（兩邊互相用 `get`／`getAfter` 檢查）。學生填的欄位、成年那份、已經簽好的那份都不能改。網站沒辦法確認簽的人真的是家長（跟紙本一樣），所以代理人要留關係／電話，可以抽查。
- 刪：只有總管理員（管理頁刪測試資料，切結書和狀態同一批刪）。
測試 `backend/tests/rules-airpark.test.js`（AP-01～AP-34）。網站目前寫進開發專案 `stustsa-council-dev`（`airpark/waiver-fs.js`），規則跟其他集合在同一份 `firestore.rules`。

## 5b. 推播代號（2026-12-21，每週五更新提醒）

`pushTokens/{id}`：一台裝置一份，ID＝推播代號（FCM token）的 SHA-256 小寫十六進位 64 碼。欄位只有 `uid`（＝寫入者自己）、`token`（20～4096 字）、`platform`（`web`｜`android`）、`at`（＝`request.time`）。
權限：有角色文件（部門成員或總管理員）的 Google 登入本人才能建立或覆寫，`uid` 只能是自己，文件 ID 必須等於 `token` 的 SHA-256（規則用 `hashing.sha256` 檢查，一台裝置只有一份、不能灌很多份；同一台裝置換帳號＝新帳號覆寫）；只有本人 `get`、`delete`；不能 `list`。每天的提醒（`backend/reminder/remind.js`，GitHub Actions，金鑰在只有 main 能用的 Environment `reminder`）用只讀的服務帳戶讀，只查有部門角色的 uid（`uid in`，每批 30），不讀整個集合。
規則測試 `backend/tests/rules-push.test.js`（PT-01～PT-09）；排程判斷 `backend/tests/reminder.test.js`。上線步驟 `docs/通知提醒設定.md`。

## 6. 遷移管理

`migrations/{batchId}`：L4。`status`（`running`｜`done`｜`failed`｜`rollingBack`｜`rolledBack`，01B R1）、`sourceCommit`、`fileHashes`、`counts`、`startedBy`、`startedAt`、`finishedAt`、`report`（摘要）。正在跑的批次讓總管理員可以寫入帶舊時間的文件，見 [migration.md](migration.md) 第 3 節。

## 7. 讀取量估算〔推論〕

| 動作 | 讀取次數 |
|---|---|
| 未登入開總覽 | `departments` 10＋公開活動（本月）約 0～20 |
| 登入開一個部門看板（進行中） | `deptSettings` 1＋進行中卡片約 5～15＋議題 0～5＋標籤＋本月 `events` 約 0～20 |
| 開「已完成」頁 | 每頁 20 筆，切過去才讀 |
| 全會行事曆 | `events` 依月份範圍查 |
| 即時監聽 | 只有變動的文件計讀取 |
以每天 300 次開啟估算低於 3 萬次讀取，在 Spark 每天 5 萬次讀取內〔文件：免費額度為每天 5 萬讀、2 萬寫、2 萬刪、1 GiB 儲存、每月 10 GiB 流出；每日在太平洋時間午夜重置；每次查詢至少算 1 次讀取〕。
