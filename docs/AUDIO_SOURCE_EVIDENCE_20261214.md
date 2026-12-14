# 追加音声の配布元・ライセンス確認記録

確認日：2026年12月14日。対象は `audio/assets.json` に記録した追加10音源のみ。

配布元ページと配布アーカイブの表示を直接確認した記録です。ファイル名や検索結果だけからライセンスを推定していません。OpenGameArt のライセンス欄のHTML、ページのSHA-256、作者、配布ファイル名は [source-evidence.json](../audio/licenses/source-evidence.json) に保存しています。

## 企業リーグBGM

- 配布ページ：[Hard Battle 2](https://opengameart.org/content/hard-battle-2)
- 作者欄：MintoDog
- ページのライセンス欄：`License(s): CC0`
- ライセンス欄のリンク先：[CC0 1.0](https://creativecommons.org/publicdomain/zero/1.0/)
- 配布ファイル：[hard_battle_2_bpm140.mp3](https://opengameart.org/sites/default/files/hard_battle_2_bpm140.mp3)
- 配布者は説明欄でループ対応と明記しています。実装用ファイルは原音源全体を保持し、区間の切り貼りやフェードを加えていません。

## 会長戦BGM

- 配布ページ：[Boss Battle Theme](https://opengameart.org/content/boss-battle-theme)
- 投稿者欄：CleytonKauffman。帰属欄に記載された表記は Cleyton Kauffman。
- ページのライセンス欄：`License(s): CC0`
- ライセンス欄のリンク先：[CC0 1.0](https://creativecommons.org/publicdomain/zero/1.0/)
- 配布ファイル：[CleytonRX - Battle RPG Theme_1.mp3](https://opengameart.org/sites/default/files/CleytonRX%20-%20Battle%20RPG%20Theme_1.mp3)
- 帰属欄に掲載された作者リンク：[Cleyton Kauffman](https://soundcloud.com/cleytonkauffman)
- 配布者は説明欄でループ対応と明記しています。MP3版を使用し、別アレンジのOGG版とは区別して記録しました。

## イベント用ジングル8種

- 公式配布ページ：[Music Jingles · Kenney](https://kenney.nl/assets/music-jingles)
- 公式ページに85ファイル、Creative Commons CC0と記載。
- 配布ZIPに同梱された `License.txt` を [kenney-music-jingles.txt](../audio/licenses/kenney-music-jingles.txt) に原文のまま保存。
- 同梱文書の作者表記：Kenney Vleugels (Kenney.nl)。ライセンスはCreative Commons Zero、個人・商用プロジェクトで使用可能と明記されています。
- 利用した8ファイルのZIP内パス、原本と変換後のSHA-256、バイト数は [assets.json](../audio/assets.json) に記録しています。

## 記録と検証の範囲

音量調整・MP3変換を行っています。加工内容と数値は音源ごとにmanifestの `processing` と `verification` を参照してください。デコード後のサンプル数が原本と一致することも確認しました。MP3コンテナの時間にはフレームの余白を含むため、`durationSeconds` と `decodedDurationSeconds` は区別して記録しています。

この記録は配布元の表示とファイルの機械的検証についてのものです。耳による試聴、実機スピーカーでの音質確認を済ませたことは示しません。

既存の魔王魂のBGMと効果音ラボの効果音は、このCC0素材一覧の対象外です。従来の配布元・クレジット・利用条件を維持します。

## 既存BGMとの音量比較

同じFFmpegのラウドネス測定で比較しました。既存2曲は測定のみで、再変換していません。

| ファイル | Integrated LUFS | True peak dBTP |
|---|---:|---:|
| 既存 `bgm/home.mp3` | -10.17 | +0.43 |
| 既存 `bgm/battle.mp3` | -8.62 | +0.54 |
| 追加 `bgm/league.mp3` | -14.37 | -3.30 |
| 追加 `bgm/chairman.mp3` | -14.39 | -1.61 |

新曲2曲の差は0.02 LU、既存の最も大きい曲との差は最大5.77 LUです。MP3圧縮後のピークも再測定しており、目標値と圧縮後の実測値を区別しています。短いSE8種のRMSは-23.46〜-23.40 dBFS、サンプルピークは-13.53〜-8.49 dBFSです。
