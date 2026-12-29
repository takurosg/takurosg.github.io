# takurosg.github.io

## つづく（`fit/`）

自分専用の運動記録アプリ。`https://takurosg.github.io/fit/` をスマホで開き、ホーム画面に追加して使う。

- 記録はスマホのブラウザ内（localStorage の `fit.v1`）にだけ保存され、このリポジトリにもサーバーにも送られない
- Mi Fitness から書き出した `hlth_center_sport_record.csv` を取り込める
- 書き出したCSVやバックアップのJSONは個人の健康データなので、このリポジトリに置かない
- `fit/` のファイルを変えたら `fit/sw.js` の `VERSION` を上げる（上げないとスマホに古い版が残る）
- テスト: `node --test fit/logic.test.mjs`

### iPhoneのウィジェットとヘルスケア連携

無料アプリの Scriptable と Actions を使う。手順は `fit/setup.html`。
計算は `logic.js`（運動・週の目標）と `body.js`（心拍・睡眠・GPSルート）と `plan.js`（摂取カロリーや歩数の目安）、見た目は `app.js` と `bodyui.js`・`planui.js`。
`fit/` の画面や計算、`scriptable/main.src.js` を変えたら `node fit/build.mjs` で `fit/scriptable/` の2ファイルを作り直す。

`ios/` は専用アプリ版（Xcodeプロジェクト）。まだ動作確認が済んでおらず、使っていない。
