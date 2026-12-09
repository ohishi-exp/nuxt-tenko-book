# nuxt-tenko-book

点呼簿アプリの front (大石運輸倉庫・北海大運だけが使う)。back は rust-tenko-book-worker の `/api/tenko-book/*`。
決定事項 (画面・データの出どころ・権限など) は ohishi-exp/nuxt-tenko-book#1 を参照。下敷きは nuxt-leave。

## 構成
- Nuxt 4 + @nuxt/ui、SPA (`ssr: false`)、Cloudflare Workers (`cloudflare_module`)
- API は `$fetch('/api/proxy/api/...')` → `server/api/proxy` → auth-worker `/alc-proxy` (service binding `AUTH_WORKER`) → `/api/tenko-book/*` は rust-tenko-book-worker
- 型と呼び出しは `app/utils/tenko-book-api.ts` に集約 (Bearer を載せ 401 で /login へ戻す `createAuthedFetcher` も)。画面は `useTenkoBookApi()` (`$fetch`・`navigateTo`・`useAuth` を渡すだけ)
- 運行の型・時刻の表示・一覧取得の失敗文は `@ohishi-exp/dtako-kit` (nuxt-dtako-admin の `packages/dtako-kit`)。自動 import されないので明示 import
- 画面: `/` は 1 日分の点呼簿 (大石運輸倉庫の「点呼記録簿」の様式: 会社名・タイトル・押印欄・日付・本日の伝達事項・注意書き + 乗務前始業 / 中間電話 / 乗務後終業の列。`/api/tenko-book/vehicle-book?date=` 1 本を `app/utils/tenko-book-table.ts` で営業所ごとの車両の表 + 所属未確定の表に組む。表と上部は `app/components/BookTable.vue`、丸で囲む「1・2・3」「有・無」は `ChoiceMarks.vue`)。1 行 = 車両 × 乗務員 (運行の無い車両も載せる)。点呼の無い欄は空 (手書き用)。中間の欄は `others` (無い版の worker では `normal`) のうち電話点呼だけ、残りは「他 N 件」→ 営業所ごとの「点呼一覧」モーダル (`TenkoListModal.vue`。全部の点呼を時刻順に)。印刷は `main.css` の `@media print` (A4 横・営業所ごとに改ページ、上部も営業所ごとに)
- 点呼の手借り: デジタコの行 (`source: "dtako"`・運行NO あり) の乗務前・乗務後の時刻欄が空なら「借りる」(印刷に出さない) → `BorrowTenkoModal.vue` (候補は `borrowCandidates`: その営業所 + 所属未確定のその乗務員の点呼)。保存は `POST /tenko-links` (書き込みの保存は 3 画面とも `useBookWrite`: 変えた人はヘッダーと同じ利用者名、403 / 400 は `linkErrorMessage` で日本語)。借りた欄 (`pre_link` / `post_link`) は時刻の横に「※1」(営業所の表の中で上から順、`markRows`) → 押すと `TenkoLinkHistoryModal.vue` (`GET /tenko-links` の履歴と「借りるのをやめる」= `tenko_record_id: null`)。組み立ては `app/utils/tenko-links.ts`
- 点呼の場所の登録: 点呼一覧で場所が空 (補った値 `location_derived` を含む) の点呼に「場所を登録」、登録済み (`location_registered`) は「場所を変更」(履歴 `GET /tenko-locations` と「登録をやめる」= `office_id: null`) → `TenkoLocationModal.vue`。点呼簿の上に「場所が空の点呼が N 件」と「端末の営業所でまとめて登録」(`BulkLocationModal.vue` → `POST /tenko-locations/bulk`)。組み立ては `app/utils/tenko-locations.ts`
- 手書き: 営業所の表の各行 (`row_key`。運行の無い車両は `vehicle:<cd>`。所属未確定は書けない) の乗務員・運行状況・乗務前・乗務後に「書く」、中間に「追加」(entry_key は画面が UUID) → `EntryEditModal.vue` → `POST /entries`。手書きがある欄は手書きを優先して出し (自動の値は出さない。借りた点呼の ※ も付けない)、背景色 (`.book-manual`) で分かるようにする。欄を押すと `EntryHistoryModal.vue` (履歴・直す・消す = `content: null`)。中間は自動 (電話点呼) と手書きを時刻順 (`midCells`)。印刷では色付けを既定で出さず、「手書きの欄に色を付けて印刷」(localStorage) で出す。組み立ては `app/utils/tenko-book-entries.ts` と `tenko-book-table.ts` の `bookRow`
- 同じ口 (`POST /entries`・slot `status`・`{text}`) で営業所ごとの「本日の伝達事項」(row_key `notice:<office_id>`。枠を押すと書く / 履歴。所属未確定の表には出さない) と、手で足す車両の行 (表の下の「行を追加」で車番を書く = 定義 `added-row:<office_id>:<uuid>`。行の欄は `added:<office_id>:<uuid>`、車番の欄を押すと定義の履歴で直す・消す = 行を消す)。足した行はその日だけ・車両の行の後ろに足した順 (`/vehicle-book` の `added_rows`)、欄は手書きだけで借りるも ※ も無い。uuid は `crypto.randomUUID()` (worker はハイフン付き小文字だけ通す)。鍵と見出しは `tenko-book-entries.ts` (`entryField` / `entryCellName`)、行は `tenko-book-table.ts` の `addedBookRow`
- 表の下の「備考」(印刷にも出す): ※ の番号の順に 1 行ずつ。※ は営業所の表の上から 1 本の番号 (行の中は運行状況 → 乗務前 → 乗務後、`markRows`)。借りた点呼は「※1 3834 乗務前: 3829 の 7:05 の点呼を参照 (理由: …)」(車番は `vehicleNumber` の 4 桁)。同じ乗務員のデジタコの行が 2 行以上の行と、まとめた行 (`operations` が 2 件以上) は運行状況の文字の後ろに ※ (手書きの運行状況でも付ける) を付け、備考は ※ 1 つに 1 行「※2 大石 一郎: デジタコ 3829 13:08〜13:27」(出庫・帰庫は壁時計、`dtakoShiftNote`。まとめた行は運行を「 + 」でつなぐ)
- 運行のまとめ: 運行状況の ※ を押すと `MergeRowsModal.vue` で「前の行とまとめる」(同じ乗務員・同じ車両の前の行がある行) /「次の行とまとめる」(その 1 行目) /「分ける」(まとめた行)。保存は手書きの口 (`POST /entries`・row_key `merge:<後ろの運行の運行NO>`・slot `status`・`{"text":"merge"}`、分けるは 2 つ目以降の運行それぞれに `null`)。まとめは worker の `/vehicle-book` が効かせる (効かせない古い worker では行は分かれたまま)。まとめた行の点呼の借りる (と借りた ※ の履歴) は乗務前 = 先頭・乗務後 = 最後の運行NO (`crewSlots`)。選べることは `tenko-book-table.ts` の `mergeActions` (`markRows` で入れる)、body と履歴は `tenko-book-entries.ts` の `mergeBodies` / `mergeHistoryItems`
- IT 点呼は点呼簿では対面と同じ (①に丸・点呼者は空欄・「IT」の文字を出さない。点呼一覧の方法も「対面」)
- 点呼簿・運行の確認は営業所で絞れる (`?office=<office_id>` / `unassigned`、最後の選択は localStorage。`app/utils/office-filter.ts` + `useOfficeFilter`)。営業所が決まらない車両の注意は「すべて」のときだけ
- `/operations` は運行の確認 (同じ `/vehicle-book` を `app/utils/operations-table.ts` で車両ごとの出庫・帰庫 (デジタコの壁時計)・運行の様子 (一番星) に組む)。運行の様子 (点呼簿の運行状況も) は `formatTrips` 1 か所: `trips` の `kind` で積み (無い古い worker も) は「発地→着地」、間の日 `transit` は「<着地>向走行中」、降し `unload` は「<着地>降し」(同じ日の最初の積みと組にして全角空白でつなぐ 1 行)。並びは降し → 積み → 走行中 (worker のメールと同じ文言)。日付の操作と取得は `useVehicleBook` + `DayPicker.vue` で 2 画面共通
- `/mail-recipients` は毎朝 7 時の点呼簿のメールの宛先 (notify のグループ「点呼簿」。口は notify-worker の `/api/notify/alert-mail?group=tenko-book` で nuxt-notify の宛先画面と同じ: 一覧・追加 (POST)・宛先にする / 外す (PUT `member`))。点呼簿の上の「メールの見本」は `GET /api/tenko-book/mail-preview?date=` の件名と HTML を `MailPreviewModal.vue` の sandbox の iframe (`srcdoc`) に出す。その下の「今すぐ送る」は確認の段を 1 回挟んで `POST /api/tenko-book/mail-send?date=` (`{sent, failed}`。409 `no_recipients` は宛先の画面へのリンク)。検査と失敗・結果の文言は `app/utils/mail-recipients.ts`
- 開けるのは運行管理者だけ: `layouts/default.vue` が `useManagerGate` で `/me` を 1 回読み (ログインが変われば読み直す)、`allowed === false` なら中身を出さずに理由 (社員に結び付かない → いまのログイン + ログアウトの案内 / 役割が無い → 氏名)。`allowed` が無い古い worker は開ける。どの口でも 403 `not_manager` なら `createAuthedFetcher` の `onNotManager` で同じ表示 (`linkErrorMessage` も同じ文)。文は `app/utils/manager-gate.ts`
- 点呼簿の上の「？」(`aria-label`「編集のしかた」) は `HelpModal.vue` で編集のしかたの手引き。文は `app/utils/help.ts` の `HELP_SECTIONS` (見出し + 1〜3 行)。**画面の動き (押す所・ボタンの名前・印刷・メール) を変えたら手引きの文も直す**。見出しごとの画面イメージは `public/help/*.webp` (`image`)。本番を auth-worker MCP の `verify_eval` (Browser Run の Chrome、`screenshot: true`) で開き、乗務員・点呼執行者の名前とログイン名をページの中で仮名に置き換えてから撮って切り抜く (public repo なので実名を載せない)。見た目が変われば撮り直す
- `/office-sources` は営業所の対応表 (一番星の部門・デジタコの営業所 → 点呼の営業所)。組み立ては `app/utils/office-sources.ts`、選び直した行だけ PUT / DELETE

## テスト
- 純粋な変換・検証は `app/utils/*.ts` に置き、`tests/utils/` で単体テスト → `coverage_100.toml` に登録 (100%)
- `.vue` は登録しない。`v8 ignore` は使わない
- `npm test` / `npm run typecheck`

## 本番
- merge (auto-merge) で出るのは staging まで (本番には出ない)。本番は Tag Release (workflow_dispatch、入力なし) を手で打つ

## 罠
- `@ippoan/*`・`@ohishi-exp/*` は GitHub Packages。ローカルで npm install が通らない (E401) ときは CI が初検証。lock は `regen-lockfile` workflow が作る
- `@nuxt/schema` が二重に入ると nuxt.config の `nitro.preset` が型エラーになる (nuxt と @nuxt/ui の版を揃える)
- wrangler.toml の named env は binding を継承しない → env ごとに再宣言。`[secrets] required = []` も各 env で。`INTERNAL_SHARED_SECRET` を `required` に書かない (deploy が落ちる)
- Secrets Store binding 名に `NUXT_PUBLIC_` を付けない (起動時 crash)
- `.ippoan-dev.yaml` は置かない (dev-proxy の registry 未登録だと CI が落ちる)
- no-traffic deploy は既存 Worker 前提。初回は `staging_no_traffic` / `release_no_traffic` を false にしてある (Worker ができた後に true へ戻すかは別に判断)
- back と auth-worker の振り分けが本番に出る前に Tag Release しない
