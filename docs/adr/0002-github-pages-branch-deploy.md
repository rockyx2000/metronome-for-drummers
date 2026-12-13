# ADR-0002: GitHub Pagesで `main` ブランチから公開する

- ステータス: 採用（公開方法は [ADR-0015](0015-github-actions-deploy.md) で置き換え。カスタムドメインの部分は有効）
- 日付: 2026-12-12

## 背景
- 静的ファイル1つ（[ADR-0001](0001-single-file-static-app.md)）を、費用をかけずに公開したい。
- GitHubの無料プランでは、Pagesを使えるのはPublicのリポジトリだけ。

## 決定
- リポジトリはPublicにする。
- Pagesの公開方法は「Deploy from a branch」で、`main` ブランチのルート（`/`）を公開する。GitHub Actionsのワークフローファイルは置かない。
- `.nojekyll` を置き、Jekyllによる変換をさせずにファイルをそのまま公開する。
- カスタムドメインは `metronome.rkapp.net`（サブドメイン）。
  - DNSにはCNAMEレコードを設定し、`rockyx2000.github.io` に向ける。
  - リポジトリ直下の `CNAME` ファイルは、Pagesの設定画面でドメインを保存したときにGitHubが自動で作ったもの。
  - ドメイン `rkapp.net` は、アカウント設定のPagesで所有確認済み（TXTレコード `_github-pages-challenge-rockyx2000`）。乗っ取り対策のため。
  - HTTPSを強制する。
- 作業はブランチで行い、`main` に反映した時点で公開される。

## 検討した選択肢
- **GitHub Actionsのワークフローで公開する**: 柔軟だが、ワークフローファイルの管理が増える。ファイル1つをそのまま置くだけなら要らない。
- **Vercel・Netlify・Cloudflare Pagesなど**: 別サービスのアカウントと設定が増える。この用途ではGitHub Pagesに比べた利点がない。

## 結果
- `main` にpushすると、1〜2分で公開サイトに反映される。ブラウザのキャッシュのため、最大10分ほど古い版が表示されることがある。
- 次のことを守る必要がある。
  - 無料プランのままなら、リポジトリをPrivateにしない（Pagesが使えなくなる）。
  - `CNAME` ファイルを消さない（カスタムドメインが外れる）。
  - DNSの所有確認用TXTレコードを消さない。
- Pagesの使用量の上限（サイトは1GBまで、転送量は月100GBが目安、ビルドは1時間10回が目安）と、商用利用の制限（ネットショップやSaaSには使えない）に従う。使った量に応じた課金はない。
