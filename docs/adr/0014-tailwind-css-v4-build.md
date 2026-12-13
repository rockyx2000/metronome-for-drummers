# ADR-0014: Tailwind CSS v4 を使い、CSSをビルドする

- ステータス: 採用
- 日付: 2026-12-13
- [ADR-0001](0001-single-file-static-app.md)（1ファイル・ビルドなし）を置き換える

## 背景
- 見た目を全体的にモダンにしたい、という要望があった。
- 普段はMaterial UIを使っているが、今回はTailwind CSSの最新版を試したい。
- 最新版は4.3.5（2026年11月公開）。

## 決定
- Tailwind CSS 4.3.5 を使う。`tailwindcss` と `@tailwindcss/cli` を、バージョンを固定してnpmの開発用パッケージとして入れる。
- 導入方法は、CLIでCSSをビルドする方式にする。
  - 元のCSS: `styles/app.css`
  - 出力先: `site/app.css`（ビルドで作るファイルなので、リポジトリには入れない）
- ファイル構成を分ける。
  - `site/index.html`: 画面
  - `site/main.js`: 動き
  - `styles/app.css`: Tailwindの元のCSS
- 色はすべて、`@theme` に定義したデザイントークン（`--color-band`、`--color-surface` など）を使う。テーマごとに値だけを差し替える（[ADR-0016](0016-color-themes.md)）。
- 画面の状態はクラスで表す。
  - `body` のクラス（`mr` = ランダムタブ、`hid` = BPMを隠している）は、`@custom-variant` で `mr:` `hid:` として使う。
  - ボタンの選択状態は `aria-pressed` / `aria-selected` を使い、Tailwindの `aria-*:` で見た目を変える。
- 拍のバーやスライダーのように、スクリプトが作る部品や状態の多い部品は、`@layer components` に普通のCSSで書く。
- JavaScriptの中で組み立てるボタンのクラス名も、省略せずに文字列で書く。Tailwindが `site/` の中のファイルからクラス名を読み取ってCSSを作るため。

## 検討した選択肢
- **CDN版（ブラウザ上で変換する）**: ビルドは不要。ただしTailwind公式は本番向けではないとしていて、スマホでは表示が遅くなる。
- **ビルドしたCSSをリポジトリに入れる**: Pagesの設定は変えずに済む。ただし変更のたびにビルドが必要で、忘れると見た目が古いままになる。
- **ユーザーが選んだ方式**: ビルドはGitHub Actionsで行う（[ADR-0015](0015-github-actions-deploy.md)）。

## 結果
- 開発には Node.js と `npm install` が必要になった。確認は `npm run dev` を動かしながら `site/index.html` を開いて行う。
- 生成されるCSSは約21KB（圧縮後）。
- 画面のIDと状態用のクラス（`.beat`、`.side`、`.sl` など）は変えていない。そのため、これまでの動作確認をそのまま使えて、すべて通った。
