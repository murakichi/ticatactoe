import './App.css';
import React, { useEffect, useState } from 'react';
import { Game, PlayerConfig } from './components/game/Game';
import { boardSizeFor, MIN_BOARD_SIZE, MAX_BOARD_SIZE } from './components/game/boardGeometry';
import { CharacterId } from './types/Character';
import { PLAYER_SYMBOLS, MAX_PLAYERS } from './types/Player';
import { LIFE_MEANS, range } from './util';
import { GEARS, GearId, gearSlotsFor, gearDefOf, randomGears, pickRecommendedGears, recommendedGearsAgainst, counterGearsFor } from './components/game/gear';
import {
    DECK_SIZE,
    CUSTOM_SKILL_IDX,
    SKILL_CATALOG,
    CATEGORY_ORDER,
    MAX_SAVED_DECKS,
    SavedDeck,
    deleteSavedDeck,
    describeSkill,
    CATEGORY_HELP,
    isValidDeck,
    loadSavedDecks,
    randomDeck,
    recommendedDeck,
    saveDeck,
    pickRecommendedDeck,
    recommendedDeckAgainst,
} from './components/game/deck';
import { SimPanel } from './components/SimPanel';
import { CustomSkillCreator } from './components/CustomSkillCreator';
import { CustomSkillSpec, clearCustomSkill, customIcon, customSkillCost, describeCustom, loadCustomSkill, saveCustomSkill } from './components/game/customSkill';
import styles from './App.module.css';

type CharacterDef = {
    id: CharacterId;
    name: string;
    icon: string;
    passive: string;
};

// 説明文の書き方は docs/description-guidelines.md。ライフ平均は util.ts の LIFE_MEANS を参照して埋め込む（数値のズレを防ぐ / issue #13）
const L = LIFE_MEANS;
const CHARACTERS: CharacterDef[] = [
    { id: 'you', name: 'あなた', icon: '🧑', passive: `補正も固有スキルもない基準のキャラ。ライフ平均${L.default}` },
    { id: 'tactician', name: '軍師', icon: '🎖️', passive: `トークン系スキルのコスト-1、他のスキルのコスト+2。置くトークンのライフ6。固有: 全軍突撃` },
    { id: 'magician', name: '魔法使い', icon: '🧙', passive: `毎ターンのマジック+1、自陣のバッズ1つにつきさらに+2。ライフ平均${L.magician}。固有: 審判の日` },
    { id: 'giant', name: '巨人', icon: '👹', passive: `ライフ平均${L.giant}。5ターンに1回休み。固有: ストンプ` },
    {
        id: 'yinYangMaster',
        name: '陰陽師',
        icon: '☯️',
        passive: `陰と陽を切り替えて戦う。陽=ライフ平均${L.yinYangMaster_yang}・全スキルのコスト+1、陰=ライフ平均${L.yinYangMaster_ying}・毎ターンのマジック+1。固有: 式神設置・式神爆破`,
    },
    { id: 'necromancer', name: 'ネクロマンサー', icon: '💀', passive: `コマが消えるたびに墓地+1、蘇生が強化。墓地1つにつき蘇生以外のスキルのコスト-1（最大-3）。ライフ平均${L.default}。固有: 蘇生` },
    { id: 'poisoner', name: '毒使い', icon: '🧪', passive: `毒スキルのコスト-1、他のスキルのコスト+1。自陣の毒1つにつきライフ+1、毒の付いた自分のコマのライフ1.5倍。毒で尽きたコマ1つにつきマジック+1。固有: ミアズマ` },
    {
        id: 'electrician',
        name: '雷霆の巫',
        icon: '⛩️',
        passive: `⚡の付いた自陣のコマは敵から触れられず、⚡のダメージも受けない。ライフ平均${L.electrician}。固有: 帯電拡散`,
    },
    {
        id: 'cryomancer',
        name: '氷室の番人',
        icon: '🧊',
        passive: `ロックの代わりに氷結を使う。毎ターンのマジック+2。ライフ平均${L.cryomancer}。固有: 絶対零度`,
    },
    {
        id: 'pyromancer',
        name: '煉獄の鍛冶師',
        icon: '🔥',
        passive: `🔥を付与するスキルのコスト-1。🔥を受けた敵に毎ターン追加で1ダメージ。ライフ平均${L.pyromancer}。固有: 業火・火遁`,
    },
    {
        id: 'witch',
        name: '凩の魔女',
        icon: '🍂',
        passive: `毎ターンのマジック+2。盤面の🍂1枚につきスキルのコスト-1。ライフ平均${L.witch}。固有: 虎落笛`,
    },
    {
        id: 'keysmith',
        name: '鍵師',
        icon: '🗝️',
        passive: `ロック系スキルのコスト-1、手番の最初のロック系スキルは無料。空きマスのロックを無視して設置可能。ライフ平均${L.keysmith}。固有: 封鎖の断`,
    },
    {
        id: 'dragonMiko',
        name: '龍神の巫女',
        icon: '🐉',
        passive: '勝利に4連が2本必要。巫女はライフ-2で、八百万の祈りで建造物を置く。建造物4つで龍に覚醒し、4つを直線で結んだ範囲を消して強化（自陣のオブジェクトが破壊されるか、10ターン経つと自陣のオブジェクトをすべて壊して巫女に戻る）。固有: 八百万の祈り / 龍の咆哮',
    },
];

const MIN_PLAYERS = 2;
const DEFAULT_PLAYERS: PlayerConfig[] = PLAYER_SYMBOLS.map((_, seat) => ({ character: 'you', isAI: seat !== 0, gears: [] }));

export const App = () => {
    // 8席ぶんの設定を保持し、人数を変えても入力済みの内容を失わない。実際に使うのは先頭 playerCount 席
    const [players, setPlayers] = useState<PlayerConfig[]>(DEFAULT_PLAYERS);
    const [playerCount, setPlayerCount] = useState<number>(MIN_PLAYERS);
    // 盤面サイズ: 'auto'=人数に応じた既定(おまかせ) / 数値=人数に関わらずその一辺のマス数
    const [boardSizeChoice, setBoardSizeChoice] = useState<'auto' | number>('auto');
    const [isGameStarted, setIsGameStarted] = useState<boolean>(false);
    const [isSimOpen, setIsSimOpen] = useState<boolean>(false);
    // 対戦開始時に確定した席の設定（AIのデッキのランダム入れ替えは開始時に1回だけ決める）
    const [startedPlayers, setStartedPlayers] = useState<PlayerConfig[]>([]);
    // 作成したオリジナルスキル（ブラウザに1枚だけ保存。人間席のデッキに1枚まで入れられる）
    const [customSkill, setCustomSkill] = useState<CustomSkillSpec | undefined>(() => loadCustomSkill());
    // オリジナルスキルの編集サブウィンドウ（デッキ編集の最下部のボタンから開く）
    const [isCustomOpen, setIsCustomOpen] = useState<boolean>(false);
    useEffect(() => {
        if (!isCustomOpen) return;
        const onKey = (e: KeyboardEvent) => e.key === 'Escape' && setIsCustomOpen(false);
        window.addEventListener('keydown', onKey);
        return () => window.removeEventListener('keydown', onKey);
    }, [isCustomOpen]);

    const updatePlayer = (seat: number, patch: Partial<PlayerConfig>) =>
        setPlayers((prev) =>
            prev.map((p, i) => {
                if (i !== seat) return p;
                const next = { ...p, ...patch };
                // キャラを変えて枠数が減ったとき（「あなた」3枠 → 他2枠）は、はみ出したギアを外す
                return { ...next, gears: (next.gears ?? []).slice(0, gearSlotsFor(next.character)) };
            })
        );
    const randomizeGears = (seat: number) => updatePlayer(seat, { gears: randomGears(gearSlotsFor(players[seat].character)) });
    const randomizeAllGears = () =>
        setPlayers((prev) => prev.map((p, seat) => (seat < playerCount ? { ...p, gears: randomGears(gearSlotsFor(p.character)) } : p)));
    const boardSize = boardSizeChoice === 'auto' ? boardSizeFor(playerCount) : boardSizeChoice;
    // AI席のキャラを「あなた」以外からランダムに決め直す（人間の席は触らない。重複あり）
    const randomizeAICharacters = () =>
        setPlayers((prev) =>
            prev.map((p, seat) => {
                if (seat >= playerCount || !p.isAI) return p;
                const pool = CHARACTERS.filter((c) => c.id !== 'you');
                return { ...p, character: pool[Math.floor(Math.random() * pool.length)].id };
            })
        );
    // 開始時に席の設定を確定する。ギアを選んでいないAI席は、キャラに合うギアを自分で選ぶ（人間が選んだギアはそのまま）。
    // デッキを指定していない席は推奨デッキ。AI席は推奨デッキの主案と別案(複数パターン)からひとつ選ぶだけで、カードをランダムに入れ替えない
    const buildGamePlayers = (): PlayerConfig[] =>
        players.slice(0, playerCount).map((p, seat, all) => {
            const others = all.filter((_, i) => i !== seat).map((q) => q.character);
            const aiGears = () => counterGearsFor(p.character, others) ?? (p.character === 'you' ? recommendedGearsAgainst(p.character, others) : pickRecommendedGears(p.character));
            const withGears = p.isAI && (p.gears ?? []).length === 0 ? { ...p, gears: aiGears() } : p;
            // オリジナルスキルは人間席だけ。AI席のデッキに入っていたら推奨デッキに戻す
            const hasCustom = !!p.deck?.includes(CUSTOM_SKILL_IDX);
            if (hasCustom && (p.isAI || !customSkill)) return { ...withGears, deck: p.isAI ? pickRecommendedDeck(p.character) : recommendedDeck(p.character) };
            if (hasCustom) return { ...withGears, customSkill };
            if (isValidDeck(p.deck)) return withGears;
            if (p.character === 'you') return { ...withGears, deck: recommendedDeckAgainst(p.character, others) };
            return { ...withGears, deck: p.isAI ? pickRecommendedDeck(p.character) : recommendedDeck(p.character) };
        });
    // デッキを自分で組んだ席が不正（12枚でない）なら開始できない
    const invalidDeckSeat = players.slice(0, playerCount).findIndex((p) => p.deck !== undefined && !isValidDeck(p.deck));
    const hasAISeat = players.slice(0, playerCount).some((p) => p.isAI);

    return (
        <div className='App'>
            {isSimOpen ? (
                <SimPanel
                    names={Object.fromEntries(CHARACTERS.map((c) => [c.id, `${c.icon} ${c.name}`]))}
                    initialPlayers={playerCount}
                    initialBoardSize={boardSizeChoice}
                    onBack={() => setIsSimOpen(false)}
                />
            ) : isGameStarted ? (
                <div className='App-game'>
                    <Game players={startedPlayers} boardSize={boardSize} onBackToSetup={() => setIsGameStarted(false)} />
                </div>
            ) : (
                <div className={styles.prep}>
                    <header className={styles.hero}>
                        <div className={styles.heroText}>
                            <h1 className={styles.title}>戦術四目並べ</h1>
                            <div className={styles.subtitle}>人数・キャラクター・操作を選んで対戦開始</div>
                        </div>
                        <MiniBoard />
                    </header>
                    <section className={styles.rules} aria-label='対戦ルール'>
                        <div className={styles.countRow}>
                            <span className={styles.countLabel}>人数</span>
                            <div className={styles.seg} role='group' aria-label='人数'>
                                {range(MIN_PLAYERS, MAX_PLAYERS - MIN_PLAYERS + 1).map((n) => (
                                    <button
                                        key={n}
                                        className={`${styles.segBtn} ${playerCount === n ? styles.segBtnActive : ''}`}
                                        onClick={() => setPlayerCount(n)}
                                    >
                                        {n}人
                                    </button>
                                ))}
                            </div>
                            <span className={styles.boardSizeNote}>
                                盤面 {boardSize}x{boardSize}・4マス並べで勝ち
                            </span>
                        </div>
                        <div className={styles.countRow}>
                            <span className={styles.countLabel}>マス数</span>
                            <div className={styles.seg} role='group' aria-label='マス数'>
                                <button
                                    className={`${styles.segBtn} ${boardSizeChoice === 'auto' ? styles.segBtnActive : ''}`}
                                    onClick={() => setBoardSizeChoice('auto')}
                                    title='人数に応じて自動で決めます（2人=4x4 / 3〜4人=5x5 / 5〜6人=6x6 / 7〜8人=7x7）'
                                >
                                    おまかせ
                                </button>
                                {range(MIN_BOARD_SIZE, MAX_BOARD_SIZE - MIN_BOARD_SIZE + 1).map((n) => (
                                    <button
                                        key={n}
                                        className={`${styles.segBtn} ${boardSizeChoice === n ? styles.segBtnActive : ''}`}
                                        onClick={() => setBoardSizeChoice(n)}
                                    >
                                        {n}x{n}
                                    </button>
                                ))}
                            </div>
                        </div>
                        <div className={styles.randomRow}>
                            <button className={styles.randomBtn} onClick={randomizeAICharacters} disabled={!hasAISeat}>
                                🎲 AI席のキャラをランダムに決める（あなた以外）
                            </button>
                            <button className={styles.randomBtn} onClick={randomizeAllGears}>
                                🎲 全員のギアをランダムに決める
                            </button>
                        </div>
                    </section>
                    <div className={styles.players}>
                        {range(0, playerCount).map((seat) => (
                            <PlayerSetting
                                key={seat}
                                seat={seat}
                                compact={playerCount > 2}
                                checkedCharacter={players[seat].character}
                                onCheckCharacter={(character) => updatePlayer(seat, { character })}
                                isAI={players[seat].isAI}
                                onToggleAI={(isAI) => updatePlayer(seat, { isAI })}
                                gears={players[seat].gears ?? []}
                                onChangeGears={(gears) => updatePlayer(seat, { gears })}
                                onRandomGears={() => randomizeGears(seat)}
                                deck={players[seat].deck}
                                customSkill={customSkill}
                                onEditCustom={() => setIsCustomOpen(true)}
                                onChangeDeck={(deck) => updatePlayer(seat, { deck })}
                            />
                        ))}
                    </div>
                    {invalidDeckSeat >= 0 && (
                        <div className={styles.deckWarn}>
                            プレイヤー{invalidDeckSeat + 1}のデッキが{DECK_SIZE}枚ではありません（「推奨」に戻すか、{DECK_SIZE}枚に調整してください）
                        </div>
                    )}
                    {isCustomOpen && (
                        <div className={styles.modalBackdrop} onClick={() => setIsCustomOpen(false)}>
                            <div className={styles.modal} role='dialog' aria-modal='true' aria-label='オリジナルスキルの編集' onClick={(e) => e.stopPropagation()}>
                                <div className={styles.modalHead}>
                                    <span>🛠 オリジナルスキル{customSkill ? `（保存済み: ${customSkill.name}）` : '（未作成）'}</span>
                                    <button className={styles.gearMiniBtn} onClick={() => setIsCustomOpen(false)} aria-label='閉じる'>
                                        ✕ 閉じる
                                    </button>
                                </div>
                                <CustomSkillCreator
                                    key={customSkill ? 'saved' : 'new'}
                                    initial={customSkill}
                                    onSave={(spec) => {
                                        const saved = saveCustomSkill(spec);
                                        if (saved) setCustomSkill(saved);
                                        return !!saved;
                                    }}
                                    onDelete={() => {
                                        clearCustomSkill();
                                        setCustomSkill(undefined);
                                    }}
                                />
                            </div>
                        </div>
                    )}
                    <div className={styles.startBar}>
                        <span className={styles.startSummary}>
                            {playerCount}人で対戦（{players.slice(0, playerCount).filter((p) => !p.isAI).length}人が操作）
                        </span>
                        <button className={styles.randomBtn} onClick={() => setIsSimOpen(true)}>
                            📊 シミュレーション
                        </button>
                        <button
                            className={styles.start}
                            disabled={invalidDeckSeat >= 0}
                            onClick={() => {
                                setStartedPlayers(buildGamePlayers());
                                setIsGameStarted(true);
                            }}
                        >
                            ⚔️ 対戦スタート
                        </button>
                    </div>
                </div>
            )}
        </div>
    );
};

/** タイトル横の小さな盤。4つ並べると勝ち、を見せるだけの飾り(一度だけ対角線が金に光る) */
const MINI_BLUE = [0, 5, 10, 15];
const MINI_RED = [2, 4, 9, 13];
const MiniBoard = () => (
    <div className={styles.miniBoard} aria-hidden='true'>
        {range(0, 16).map((i) => {
            const blue = MINI_BLUE.indexOf(i);
            const red = MINI_RED.indexOf(i);
            return (
                <span
                    key={i}
                    className={`${styles.miniCell} ${blue >= 0 ? styles.miniWin : ''} ${red >= 0 ? styles.miniRed : ''}`}
                    style={blue >= 0 ? { ['--d' as string]: `${300 + blue * 260}ms` } : red >= 0 ? { ['--d' as string]: `${150 + red * 260}ms` } : undefined}
                />
            );
        })}
    </div>
);

type PlayerSettingProps = {
    seat: number;
    /** 3人以上のときは説明文を省いて、選択中のキャラの説明だけ下に出す */
    compact: boolean;
    checkedCharacter: CharacterId;
    onCheckCharacter: (id: CharacterId) => void;
    isAI: boolean;
    onToggleAI: (isAI: boolean) => void;
    gears: GearId[];
    onChangeGears: (gears: GearId[]) => void;
    onRandomGears: () => void;
    /** 組んだデッキ（未指定なら推奨デッキ） */
    deck: number[] | undefined;
    customSkill: CustomSkillSpec | undefined;
    onEditCustom: () => void;
    onChangeDeck: (deck: number[] | undefined) => void;
};

const PlayerSetting = (props: PlayerSettingProps) => {
    const selected = CHARACTERS.find((c) => c.id === props.checkedCharacter);
    const slots = gearSlotsFor(props.checkedCharacter);
    const toggleGear = (id: GearId) =>
        props.onChangeGears(props.gears.includes(id) ? props.gears.filter((g) => g !== id) : [...props.gears, id].slice(0, slots));
    return (
        <div
            className={`${styles.playerCard}${props.compact ? ` ${styles.playerCardCompact}` : ''}`}
            style={{ borderLeftColor: `var(--color-seat-${props.seat})`, ['--seat-color' as string]: `var(--color-seat-${props.seat})` }}
        >
            <div className={styles.playerHead}>
                <span>{PLAYER_SYMBOLS[props.seat]}</span>
                <span>プレイヤー{props.seat + 1}</span>
            </div>
            <div className={styles.seg}>
                <button
                    className={`${styles.segBtn} ${!props.isAI ? styles.segBtnActive : ''}`}
                    onClick={() => props.onToggleAI(false)}
                >
                    人間
                </button>
                <button
                    className={`${styles.segBtn} ${props.isAI ? styles.segBtnActive : ''}`}
                    onClick={() => props.onToggleAI(true)}
                >
                    AI
                </button>
            </div>
            <div className={styles.charGrid}>
                {CHARACTERS.map((c) => (
                    <button
                        key={c.id}
                        className={`${styles.charCard} ${props.checkedCharacter === c.id ? styles.charCardActive : ''}`}
                        onClick={() => props.onCheckCharacter(c.id)}
                    >
                        <span className={styles.charIcon}>{c.icon}</span>
                        <span>
                            <span className={styles.charName}>{c.name}</span>
                            {!props.compact && <span className={styles.charDesc}>{c.passive}</span>}
                        </span>
                    </button>
                ))}
            </div>
            {props.compact && selected && <div className={styles.charNote}>{selected.passive}</div>}
            <div className={styles.gearBox}>
                <div className={styles.gearHead}>
                    <span>
                        ギア {props.gears.length}/{slots}
                    </span>
                    <span>
                        <button className={styles.gearMiniBtn} onClick={props.onRandomGears} aria-label={`プレイヤー${props.seat + 1}のギアをランダムに`}>
                            🎲
                        </button>{' '}
                        <button className={styles.gearMiniBtn} onClick={() => props.onChangeGears([])} disabled={props.gears.length === 0}>
                            外す
                        </button>
                    </span>
                </div>
                <div className={styles.gearGrid}>
                    {GEARS.map((g) => {
                        const active = props.gears.includes(g.id);
                        return (
                            <button
                                key={g.id}
                                className={`${styles.gearChip} ${active ? styles.gearChipActive : ''}`}
                                onClick={() => toggleGear(g.id)}
                                disabled={!active && props.gears.length >= slots}
                                title={g.desc}
                                aria-pressed={active}
                            >
                                {g.icon} {g.name}
                            </button>
                        );
                    })}
                </div>
                <DeckBox
                    seat={props.seat}
                    character={props.checkedCharacter}
                    isAI={props.isAI}
                    deck={props.deck}
                    customSkill={props.customSkill}
                    onEditCustom={props.onEditCustom}
                    onChangeDeck={props.onChangeDeck}
                />
                {props.gears.length > 0 && (
                    <div className={styles.gearNote}>
                        {props.gears.map((id) => (
                            <div key={id}>
                                {gearDefOf(id).icon} {gearDefOf(id).name}: {gearDefOf(id).desc}
                            </div>
                        ))}
                    </div>
                )}
            </div>
        </div>
    );
};

type DeckBoxProps = {
    seat: number;
    character: CharacterId;
    isAI: boolean;
    deck: number[] | undefined;
    customSkill: CustomSkillSpec | undefined;
    onEditCustom: () => void;
    onChangeDeck: (deck: number[] | undefined) => void;
};

/** デッキ選び: 未指定は推奨デッキ（AI席は推奨をベースに数枚ランダムに入れ替わる）。自分で組むときは汎用スキルから12枚 */
const DeckBox = (props: DeckBoxProps) => {
    const custom = props.deck !== undefined;
    const shown = props.deck ?? recommendedDeck(props.character);
    // 効果を見るために指している（ホバー/フォーカス）スキル
    const [pointed, setPointed] = useState<number | null>(null);
    const [saved, setSaved] = useState<SavedDeck[]>(() => loadSavedDecks());
    const [name, setName] = useState<string>('');
    const [pick, setPick] = useState<string>('');
    const [message, setMessage] = useState<string>('');
    const toggle = (idx: number) => {
        const next = shown.includes(idx) ? shown.filter((x) => x !== idx) : [...shown, idx];
        if (next.length > DECK_SIZE) return;
        props.onChangeDeck(next.sort((a, b) => a - b));
    };
    const canSave = isValidDeck(shown) && name.trim() !== '';
    const onSave = () => {
        const next = saveDeck(name, shown);
        if (next === null) {
            setMessage(saved.length >= MAX_SAVED_DECKS && !saved.some((d) => d.name === name.trim()) ? `保存できるのは${MAX_SAVED_DECKS}個までです` : '保存できませんでした');
            return;
        }
        setSaved(next);
        setPick(name.trim().slice(0, 20));
        setMessage(`「${name.trim()}」を保存しました`);
    };
    const onLoad = () => {
        const found = saved.find((d) => d.name === pick);
        if (found) {
            props.onChangeDeck([...found.deck]);
            setMessage(`「${found.name}」を読み込みました`);
        }
    };
    const onDelete = () => {
        if (!pick) return;
        setSaved(deleteSavedDeck(pick));
        setMessage(`「${pick}」を削除しました`);
        setPick('');
    };
    return (
        <details className={styles.gearBox}>
            <summary className={styles.gearHead}>
                <span>
                    デッキ {shown.length}/{DECK_SIZE}（{custom ? 'カスタム' : props.isAI ? '推奨ベース・一部ランダム' : '推奨'}）
                </span>
            </summary>
            <div className={styles.gearHead}>
                <span>手札の3枠はこのデッキから引きます</span>
                <span>
                    <button className={styles.gearMiniBtn} onClick={() => props.onChangeDeck(undefined)} disabled={!custom}>
                        推奨
                    </button>{' '}
                    <button
                        className={styles.gearMiniBtn}
                        onClick={() => props.onChangeDeck(randomDeck())}
                        aria-label={`プレイヤー${props.seat + 1}のデッキをランダムに`}
                    >
                        🎲
                    </button>
                </span>
            </div>
            <div className={styles.deckInfo} aria-live='polite'>
                {pointed === null
                    ? 'スキルにカーソルを合わせる（タップ）と、効果と基礎コストが出ます'
                    : pointed === CUSTOM_SKILL_IDX && props.customSkill
                    ? `${props.customSkill.name}（基礎コスト${customSkillCost(props.customSkill)}）: ${describeCustom(props.customSkill)}`
                    : describeSkill(pointed)}
            </div>
            {CATEGORY_ORDER.map((cat) => {
                const entries = SKILL_CATALOG.filter((c) => c.category === cat.id);
                if (entries.length === 0) return null;
                return (
                    <div key={cat.id} className={styles.deckGroup}>
                        <div className={styles.deckGroupLabel} title={CATEGORY_HELP[cat.id]}>{cat.label}</div>
                        <div className={styles.gearGrid}>
                            {entries.map((c) => {
                                const active = shown.includes(c.idx);
                                return (
                                    <button
                                        key={c.idx}
                                        className={`${styles.gearChip} ${active ? styles.gearChipActive : ''}`}
                                        onClick={() => toggle(c.idx)}
                                        onMouseEnter={() => setPointed(c.idx)}
                                        onFocus={() => setPointed(c.idx)}
                                        disabled={!active && shown.length >= DECK_SIZE}
                                        aria-pressed={active}
                                        title={describeSkill(c.idx)}
                                    >
                                        {c.icon} {c.name}
                                    </button>
                                );
                            })}
                        </div>
                    </div>
                );
            })}
            <div className={styles.deckGroup}>
                <div className={styles.deckGroupLabel}>オリジナル（デッキに1枚まで・人間席のみ）</div>
                <div className={styles.gearGrid}>
                    <button
                        className={`${styles.gearChip} ${shown.includes(CUSTOM_SKILL_IDX) ? styles.gearChipActive : ''}`}
                        onClick={() => toggle(CUSTOM_SKILL_IDX)}
                        onMouseEnter={() => setPointed(CUSTOM_SKILL_IDX)}
                        onFocus={() => setPointed(CUSTOM_SKILL_IDX)}
                        disabled={(!shown.includes(CUSTOM_SKILL_IDX) && shown.length >= DECK_SIZE) || (!props.customSkill && !shown.includes(CUSTOM_SKILL_IDX)) || props.isAI}
                        aria-pressed={shown.includes(CUSTOM_SKILL_IDX)}
                        title={props.isAI ? 'AI席は使えません' : props.customSkill ? describeCustom(props.customSkill) : '先に右の「作成」でオリジナルスキルを作って保存してください'}
                    >
                        {props.customSkill ? `${customIcon(props.customSkill)} ${props.customSkill.name}` : '（未作成）'}
                    </button>
                    <button className={styles.gearMiniBtn} onClick={props.onEditCustom} aria-label={`プレイヤー${props.seat + 1}のオリジナルスキルを${props.customSkill ? '編集' : '作成'}`}>
                        🛠 {props.customSkill ? '編集' : '作成'}
                    </button>
                </div>
            </div>
            <div className={styles.deckSave}>
                <input
                    className={styles.deckInput}
                    value={name}
                    maxLength={20}
                    placeholder='デッキ名'
                    aria-label={`プレイヤー${props.seat + 1}のデッキ名`}
                    onChange={(e) => setName(e.target.value)}
                />
                <button className={styles.gearMiniBtn} onClick={onSave} disabled={!canSave}>
                    保存
                </button>
                <select
                    className={styles.deckInput}
                    value={pick}
                    aria-label={`プレイヤー${props.seat + 1}の保存済みデッキ`}
                    onChange={(e) => setPick(e.target.value)}
                    disabled={saved.length === 0}
                >
                    <option value=''>{saved.length === 0 ? '保存したデッキはありません' : '保存したデッキを選ぶ'}</option>
                    {saved.map((d) => (
                        <option key={d.name} value={d.name}>
                            {d.name}
                        </option>
                    ))}
                </select>
                <button className={styles.gearMiniBtn} onClick={onLoad} disabled={!pick}>
                    読み込む
                </button>
                <button className={styles.gearMiniBtn} onClick={onDelete} disabled={!pick}>
                    削除
                </button>
            </div>
            {message && <div className={styles.gearNote}>{message}</div>}
        </details>
    );
};
