# AI エージェント向けカスタム指示

## プロジェクト概要

このプロジェクトは **filter-feed-by-likes-action** - RSSフィードをはてなブックマーク件数などの「いいね」指標で評価し、閾値を超えた記事だけをフィルタリングして再配信するGitHub Actionです。

### 主な機能

- RSSフィードの取得と解析(Atom/RSS対応)
- はてなブックマークAPI経由での記事評価
- 閾値によるフィルタリング
- 配信済み記事のキャッシュ管理(重複配信防止)
- APIレート制限への配慮(バッチ処理、遅延制御)


## コーディング規約・スタイル

### 言語使用ルール

- **コメント、ドキュメント、会話**: 日本語を使用
- **コード**: 英語を使用

### TypeScript スタイル

- **async/await**: 非同期処理は Promise と async/await で書く
- **イミュータブル**: `readonly`配列、`ReadonlyMap`、`ReadonlySet`等を積極的に使用
- **型安全**: 明示的な型注釈、nullableは `T | undefined` で扱う
- **依存注入**: 外部I/O(HTTP取得、sleep、現在時刻)はコンストラクタ/引数で注入し、テストで差し替え可能にする
- **パラメータプロパティ禁止**: tsconfig の `erasableSyntaxOnly` により `constructor(private readonly x: T)` は使えない。フィールド宣言+代入で書く
- **副作用の分離**: 環境変数の読み取りなど副作用のないロジックは `src/config.ts` のように別モジュールへ切り出す(`index.ts` は import しただけで処理が走るため)
