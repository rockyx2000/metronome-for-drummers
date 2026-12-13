# ADR-0015: GitHub Actionsでビルドして公開する

- ステータス: 採用
- 日付: 2026-12-13
- [ADR-0002](0002-github-pages-branch-deploy.md) の公開方法（`main` ブランチのルートをそのまま公開、`.nojekyll`）を置き換える。カスタムドメインとドメインの所有確認はADR-0002のまま

## 背景
- Tailwind CSSをビルドするようにした（[ADR-0014](0014-tailwind-css-v4-build.md)）。
- 公開するには、ビルドしたCSSが必要になる。

## 決定
- `.github/workflows/pages.yml` で、`main` へのpush（または手動実行）のたびに、次の手順を実行する。
  1. `npm ci`
  2. `npm run build`
  3. `site/` フォルダをGitHub Pagesに公開する
- 使うアクション: `actions/checkout@v7`、`actions/setup-node@v7`（Node.js 22、npmのキャッシュあり）、`actions/configure-pages@v6`、`actions/upload-pages-artifact@v5`、`actions/deploy-pages@v5`。
- 権限は、公開に必要なもの（`contents: read`、`pages: write`、`id-token: write`）だけにする。
- 公開は同時に1つだけ実行する。実行中の公開は取り消さない。
- リポジトリの Settings → Pages の Source を「GitHub Actions」にする。この切り替えはリポジトリの管理者が画面で行う。
- 不要になった `.nojekyll` とルートの `index.html` は削除する。`CNAME` ファイルは、この方式では使われないが、元の方式に戻すときのために残す。カスタムドメインはPagesの設定で管理する。

## 検討した選択肢
- **ビルドしたCSSをリポジトリに入れて、今のブランチ公開を続ける**: ADR-0014を参照。

## 結果
- ビルドし忘れて古い見た目が公開されることがない。
- Publicリポジトリなので、GitHub Actionsの実行時間に費用はかからない。
- 切り替えの順番に注意が必要。
  - Sourceを「GitHub Actions」に切り替える前に新しい構成を `main` に入れると、ブランチ公開がルートを公開しようとする。ルートに `index.html` がないので、サイトが表示されなくなる。
  - そのため、先にSourceを切り替えてから `main` に反映する。
