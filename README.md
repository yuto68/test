# サラリーファイト

社員を採用・育成し、会社を経営しながら対戦するブラウザーゲームです。

[ゲームを遊ぶ](https://yuto68.github.io/test/salary.html)

## 2026年12月14日：終盤の目標と強敵

9人で挑む企業対抗リーグ、地方・海底・宇宙の支社開発、5枠の編成保存、終盤の決算ボーナス調整を追加しました。

- [今回の更新内容](docs/ENDGAME_RELEASE_20261214.md)
- [リーグの仕様と実戦検証](docs/LEAGUE_RELEASE_20261214.md)
- [支社開発の仕様](docs/BRANCH_DEVELOPMENT_20261214.md)
- [資金バランスの検証](docs/ENDGAME_ECONOMY_20261214.md)
- [架空の会社で動作を試す](https://yuto68.github.io/test/docs/endgame-preview.html)

動作確認ページは保存先を分離しており、本編の保存データを使用しません。

## 検証

Node.jsで実行できます。テストと試算はゲーム本体の関数を読み込み、実際のプレイヤーデータを使用しません。

```sh
node --test tests/*.test.cjs
node scripts/simulate-league.cjs --write
node scripts/simulate-endgame-economy.cjs
```
