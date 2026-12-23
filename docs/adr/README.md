# ADR（設計判断の記録）

このアプリの設計判断と、その理由を記録しています。1つの判断につき1ファイルです。

| No. | タイトル | ステータス |
|---|---|---|
| [0001](0001-single-file-static-app.md) | 単一HTMLファイルのビルドなし静的アプリにする | 置き換え（0014） |
| [0002](0002-github-pages-branch-deploy.md) | GitHub Pagesで `main` ブランチから公開する | 採用（公開方法を0015で置き換え） |
| [0003](0003-web-audio-lookahead-scheduler.md) | Web Audio APIの先読みスケジューリングで音を鳴らす | 採用（0017で追加） |
| [0004](0004-mobile-first-ui.md) | スマホ優先の1画面UIにする | 採用（ボタン名を0012で変更、0013で追加、テーマを0016で置き換え） |
| [0005](0005-hide-bpm-mode.md) | BPMを隠すモードの仕様 | 採用（0010で拡張） |
| [0006](0006-random-bpm-tab.md) | ランダムBPMをタブとボタン1つで提供する | 採用（一部を0009・0012で置き換え） |
| [0007](0007-background-audio-recovery.md) | バックグラウンドから戻ったときに音を復旧する | 採用 |
| [0008](0008-settings-in-localstorage.md) | 設定を端末のブラウザに保存する | 採用 |
| [0009](0009-separate-bpm-per-tab.md) | BPMをタブごとに別々に持つ | 採用（一部を0011で置き換え） |
| [0010](0010-press-feedback-while-hidden.md) | BPMを隠しているときも、押したことが分かるようにする | 採用 |
| [0011](0011-stop-on-tab-switch.md) | タブを切り替えたら再生を止める | 採用 |
| [0012](0012-random-button-label.md) | ランダムタブのボタン名を「ランダムにBPM変更」にする | 採用 |
| [0013](0013-ten-step-buttons.md) | 通常タブに＋10／−10ボタンを追加する | 採用 |
| [0014](0014-tailwind-css-v4-build.md) | Tailwind CSS v4 を使い、CSSをビルドする | 採用 |
| [0015](0015-github-actions-deploy.md) | GitHub Actionsでビルドして公開する | 採用 |
| [0016](0016-color-themes.md) | 3つの配色テーマを用意する（レッド・ステージ・ライト） | 採用 |
| [0017](0017-bluetooth-keep-alive.md) | Bluetoothイヤホンで音が消えないように、ごく小さなノイズを流し続ける | 採用（ノイズの大きさを0018で置き換え） |
| [0018](0018-lower-keep-alive-noise.md) | Bluetooth対策のノイズを約 −83 dBFS に下げる | 採用 |

## 書き方
- ファイル名は `連番-英語の短い名前.md` にします。
- 見出しは「ステータス・日付」「背景」「決定」「検討した選択肢」「結果」です。
- 判断を変えるときは元のADRを書き換えず、新しいADRを追加します。元のADRのステータスは「置き換え（ADR-xxxx）」に更新します。
