# サラリーファイト 音声クレジット

このページは2026年12月14日に追加したBGM2曲・イベント用ジングル8種の出典と加工内容を記録しています。配布する実ファイルの一覧、原本と加工後のSHA-256、サイズ・再生時間は [assets.json](assets.json) にあります。

## 追加BGM

### 企業対抗リーグ：Hard Battle 2

- 作者：**MintoDog**
- 配布元：[Hard Battle 2 — OpenGameArt](https://opengameart.org/content/hard-battle-2)
- 原本：`hard_battle_2_bpm140.mp3`
- 使用ファイル：`bgm/league.mp3`
- ライセンス：[CC0 1.0 Universal](https://creativecommons.org/publicdomain/zero/1.0/)

### 会長室・再戦：Boss Battle Theme / Battle RPG Theme

- 作者：**Cleyton Kauffman**
- 作者ページ：[Cleyton Kauffman — SoundCloud](https://soundcloud.com/cleytonkauffman)
- 配布元：[Boss Battle Theme — OpenGameArt](https://opengameart.org/content/boss-battle-theme)
- 原本：`CleytonRX - Battle RPG Theme_1.mp3`
- 使用ファイル：`bgm/chairman.mp3`
- ライセンス：[CC0 1.0 Universal](https://creativecommons.org/publicdomain/zero/1.0/)
- 配布元の帰属表記：Music by Cleyton Kauffman - https://soundcloud.com/cleytonkauffman

## 追加ジングル

作者は **Kenney Vleugels (Kenney.nl)**、配布元は [Music Jingles](https://kenney.nl/assets/music-jingles) です。以下の8種を使用しています。ライセンスは [CC0 1.0 Universal](https://creativecommons.org/publicdomain/zero/1.0/)。同梱のライセンス文書を [licenses/kenney-music-jingles.txt](licenses/kenney-music-jingles.txt) に保存しています。

| 用途 | 配信ファイル | ZIP内の原本 |
|---|---|---|
| SR社員の採用 | `audio/se/hire-sr.mp3` | `Audio/Pizzicato jingles/jingles_PIZZI08.ogg` |
| SSR社員の採用 | `audio/se/hire-ssr.mp3` | `Audio/Pizzicato jingles/jingles_PIZZI10.ogg` |
| UR社員の採用 | `audio/se/hire-ur.mp3` | `Audio/Steel jingles/jingles_STEEL02.ogg` |
| 企業対抗リーグへの参加 | `audio/se/league-start.mp3` | `Audio/Sax jingles/jingles_SAX04.ogg` |
| 企業対抗リーグの制覇 | `audio/se/league-clear.mp3` | `Audio/Sax jingles/jingles_SAX10.ogg` |
| 支社の開設 | `audio/se/branch-open.mp3` | `Audio/Steel jingles/jingles_STEEL13.ogg` |
| 会長室・再戦の勝利 | `audio/se/chairman-win.mp3` | `Audio/Steel jingles/jingles_STEEL15.ogg` |
| 武器・持ち物の強化 | `audio/se/weapon-up.mp3` | `Audio/Pizzicato jingles/jingles_PIZZI04.ogg` |

## 加工内容

全10音源をFFmpeg 7.1.6で **MP3 / 96 kbps CBR / 44.1 kHz / ステレオ**へ変換しました。原本を最後まで保持し、曲や余韻の切り取り、つなぎ替え、フェード、無音の追加は行っていません。デコード後のサンプル数が原本と一致することを確認しています。

BGM2曲は既存BGMとの音量差を抑えるため、2パスのラウドネス調整で **-14 LUFS、最大-2 dBTP、LRA 11**を目標にしました。短いジングルは一定のゲイン調整で **RMS -23 dBFS**を目標とし、変換前のサンプルピークが-3 dBFSを超えない範囲に収めました。圧縮後に再測定した実際の数値はmanifestに記録しています。

デコード・音量・ハッシュは機械的に検証しています。試聴済み、あるいはすべての実機で音質確認済みという意味ではありません。

配布元で確認したライセンス欄や原本の対応関係は [一次情報の確認記録](../docs/AUDIO_SOURCE_EVIDENCE_20261214.md) を参照してください。

## 以前から使用している音声

- 既存BGMのクレジット：**[魔王魂](https://maou.audio/)**
- 既存効果音のクレジット：**[効果音ラボ](https://soundeffect-lab.info/)**
- 音源が読み込めない場合の合成音：サラリーファイトのオリジナル。

魔王魂と効果音ラボの素材は今回追加したCC0素材ではありません。従来のクレジットと各配布元の利用条件を維持します。このページやmanifestのCC0表記を、既存音源やゲーム全体のライセンスへ拡張しません。
