// 龍神の巫女（#527）の純粋ロジック。Game.tsx・sim/engine.js・AIPlayer.ts が同じ関数を呼ぶ (#289)。
//  - 巫女: 自陣の建造物（isBuilding。式神を除く）が AWAKEN_BUILDINGS 個になると龍に覚醒する
//  - 覚醒: 自陣の建造物を直線で結んだ範囲（盤の端は壁にしない）と自陣の建造物をすべて消滅させ、消したマスの数 N を記録する
//  - 龍: ライフ平均 3+N、手番開始魔力 +N。防壁（相手が列を揃える勝ちを止める）を内蔵し、発動すると巫女に戻る。自陣のオブジェクトが破壊されても巫女に戻る
//  - 龍の咆哮: 自陣のオブジェクト全ての周囲8マスの敵コマを破壊し、そのあと自陣のオブジェクト全てに⚡を設置する
import { CharacterId } from '../../types/Character';
import { isBuilding } from '../../types/ObjectKind';
import { Player } from '../../types/Player';
import { SquareInfo } from '../../types/SquareInfo';
import { geometryForCells } from './boardGeometry';
import { addCharge, chargeStacks } from './charge';
import { absorbDestroy } from './thermal';
import { OBJECT_DEFS, OBJECT_KINDS, ObjectKind, objectLandableCells } from './objects';

/** 覚醒に必要な自陣の建造物の数 */
export const AWAKEN_BUILDINGS = 4;
/** 巫女のライフ平均（通常5から-2）。util.ts の LIFE_MEANS.dragonMiko と同値 */
export const MIKO_LIFE_MEAN = 3;
/** 龍のライフ平均 = この値 + N（巫女の MIKO_LIFE_MEAN と同じ 3 から、覚醒で消したマス数ぶん上がる） */
export const DRAGON_LIFE_BASE = 3;
/** 覚醒の N の上限（暫定: 上限なし。測定してから決める。#527 の数値の懸念） */
export const DRAGON_N_CAP = Infinity;

export type DragonForm = 'miko' | 'dragon';

/** 席ごとの形態。n は覚醒時に消したマスの数（巫女のときは 0） */
export type DragonState = { form: DragonForm; n: number; age?: number };
export const newDragonState = (): DragonState => ({ form: 'miko', n: 0 });

/** 龍でいられる自分の手番の数。覚醒した手番を1ターン目と数え、この数に達した手番の終わりに、自陣のオブジェクトをすべて破壊して巫女に戻る */
export const DRAGON_LIFETIME = 10;

/** 龍の手番が1つ終わったときの経過。10ターン目なら expired（呼び出し側が expireDragonObjects で盤面を直し、巫女に戻す）。巫女なら変化なし */
export const tickDragonAge = (state: DragonState, lifetime: number = DRAGON_LIFETIME): { state: DragonState; expired: boolean } => {
    if (state.form !== 'dragon') return { state, expired: false };
    const age = (state.age ?? 0) + 1;
    return { state: { ...state, age }, expired: age >= lifetime };
};

/** 期限切れ: 自陣のオブジェクトをすべて破壊して空きマスにする（式神を含む。board を直接書き換える）。壊したマスを返す */
export const expireDragonObjects = (board: SquareInfo[], player: Player): number[] => {
    const cells: number[] = [];
    board.forEach((sq, i) => {
        if (sq.object !== undefined && sq.player === player) {
            board[i] = empty();
            cells.push(i);
        }
    });
    return cells;
};

export const isDragonMiko = (c: CharacterId | undefined): boolean => c === 'dragonMiko';

const empty = (): SquareInfo => ({ player: undefined, bind: 0, effects: [] });

/** 自陣の建造物のマス（昇順） */
export const ownBuildingCells = (board: SquareInfo[], player: Player): number[] =>
    board.map((sq, i) => (isBuilding(sq) && sq.player === player ? i : -1)).filter((i) => i !== -1);

type Pt = { r: number; c: number };
const cross = (o: Pt, a: Pt, b: Pt): number => (a.r - o.r) * (b.c - o.c) - (a.c - o.c) * (b.r - o.r);

/** 点の凸包（反時計回り。一直線に並ぶ点は端の2点だけが残る）。点が2つ以下ならそのまま返す */
const convexHull = (points: Pt[]): Pt[] => {
    const pts = [...points].sort((x, y) => x.r - y.r || x.c - y.c);
    if (pts.length <= 2) return pts;
    const half = (list: Pt[]): Pt[] => {
        const h: Pt[] = [];
        for (const p of list) {
            while (h.length >= 2 && cross(h[h.length - 2], h[h.length - 1], p) <= 0) h.pop();
            h.push(p);
        }
        h.pop();
        return h;
    };
    return [...half(pts), ...half([...pts].reverse())];
};

/**
 * 自陣の建造物が囲んだマス（建造物自身は含まない）。
 * 自陣の建造物のマスの中心を直線で結んだ多角形（凸包）の、線の上と内側にあるマス。盤の端は壁にしない。
 * 一直線に並んだときは、結んだ線の上のマスだけ。
 */
export const enclosedCells = (board: SquareInfo[], player: Player): number[] => {
    const size = Math.round(Math.sqrt(board.length));
    const own = ownBuildingCells(board, player);
    if (own.length < 2) return [];
    const pt = (i: number): Pt => ({ r: Math.floor(i / size), c: i % size });
    const hull = convexHull(own.map(pt));
    const inside = (p: Pt): boolean => {
        if (hull.length === 2) {
            const [a, b] = hull;
            return cross(a, b, p) === 0 && p.r >= Math.min(a.r, b.r) && p.r <= Math.max(a.r, b.r) && p.c >= Math.min(a.c, b.c) && p.c <= Math.max(a.c, b.c);
        }
        return hull.every((h, k) => cross(h, hull[(k + 1) % hull.length], p) >= 0);
    };
    const wall = new Set(own);
    const out: number[] = [];
    for (let i = 0; i < board.length; i++) if (!wall.has(i) && inside(pt(i))) out.push(i);
    return out;
};

export type AwakenPlan = {
    /** 囲まれた範囲 */
    enclosed: number[];
    /** 自陣の建造物 */
    buildings: number[];
    /** 消すマスの数 N（囲まれた範囲＋建造物） */
    n: number;
};

/** 覚醒できるか（自陣の建造物が4つ以上）。できるなら消すマスの計画を返す */
export const awakenPlan = (board: SquareInfo[], player: Player): AwakenPlan | null => {
    const buildings = ownBuildingCells(board, player);
    if (buildings.length < AWAKEN_BUILDINGS) return null;
    const enclosed = enclosedCells(board, player);
    return { enclosed, buildings, n: Math.min(DRAGON_N_CAP, enclosed.length + buildings.length) };
};

/** 覚醒の消滅を適用する（board を直接書き換える。『消滅』なのでロック・氷結・エフェクトを無視して空きマスにする）。消したマスの数 N を返す */
export const applyAwaken = (board: SquareInfo[], plan: AwakenPlan): number => {
    for (const i of plan.enclosed) board[i] = empty();
    for (const i of plan.buildings) board[i] = empty();
    return plan.n;
};

/** 龍のライフ平均の加算分（巫女のライフ平均 MIKO_LIFE_MEAN に対して、龍は DRAGON_LIFE_BASE+N） */
export const dragonLifeBonus = (state: DragonState): number =>
    state.form === 'dragon' ? DRAGON_LIFE_BASE + state.n - MIKO_LIFE_MEAN : 0;

/** 龍の手番開始時の魔力加算 */
export const dragonMagicBonus = (state: DragonState): number => (state.form === 'dragon' ? state.n : 0);

/** 咆哮の対象: 自陣のオブジェクト全ての周囲8マスにある敵のコマ（オブジェクトを含む）。昇順 */
export const roarVictims = (board: SquareInfo[], player: Player): number[] => {
    const geo = geometryForCells(board.length);
    const set = new Set<number>();
    for (let i = 0; i < board.length; i++) {
        if (!board[i].object || board[i].player !== player) continue;
        for (const j of geo.surroundRange(i)) if (board[j].player && board[j].player !== player) set.add(j);
    }
    return Array.from(set).sort((a, b) => a - b);
};

export type RoarResult = {
    /** 壊したコマの数（墓地に積む数） */
    destroyed: number;
    /** 氷結が身代わりになって壊れなかったマス */
    blocked: number[];
    /** ⚡を設置した自陣のオブジェクトのマス */
    charged: number[];
    /** 破壊の対象だったマス（演出用） */
    range: number[];
};

/**
 * 龍の咆哮。自陣のオブジェクト全ての周囲8マスの敵コマを破壊し（氷結は身代わり）、そのあと自陣のオブジェクト全てに⚡を設置する。
 * ⚡の着地ダメージは通常どおり入る（オブジェクトも例外にしない）。board を直接書き換える。
 */
export const roar = (board: SquareInfo[], player: Player, chars: readonly (CharacterId | undefined)[]): RoarResult => {
    const range = roarVictims(board, player);
    let destroyed = 0;
    const blocked: number[] = [];
    for (const i of range) {
        const guard = absorbDestroy(board[i]);
        if (guard.blocked) {
            board[i] = guard.sq;
            blocked.push(i);
            continue;
        }
        destroyed++;
        board[i] = empty();
    }
    const charged: number[] = [];
    for (let i = 0; i < board.length; i++) {
        if (!board[i].object || board[i].player !== player || chargeStacks(board[i]) > 0) continue;
        board[i] = addCharge(board[i], chars);
        charged.push(i);
    }
    return { destroyed, blocked, charged, range };
};

/** 咆哮を撃てるか（自陣のオブジェクトがある） */
export const roarUsable = (board: SquareInfo[], player: Player): boolean =>
    board.some((sq) => sq.object !== undefined && sq.player === player);

/** 八百万の祈りが引ける建造物の種類: デッキの中のオブジェクト設置スキル（deck が無ければ全種類） */
export const prayerKinds = (deck?: readonly number[]): ObjectKind[] =>
    OBJECT_KINDS.filter((k) => !deck || deck.includes(OBJECT_DEFS[k].idx));

/** 祈りを使えるか（引ける種類があり、置ける空きマスがある） */
export const prayerUsable = (board: SquareInfo[], deck?: readonly number[]): boolean =>
    prayerKinds(deck).length > 0 && objectLandableCells(board).length > 0;

/** 祈りで引く種類を抽選する。rng は [0,1) */
export const pickPrayerKind = (deck: readonly number[] | undefined, rng: () => number): ObjectKind | undefined => {
    const kinds = prayerKinds(deck);
    return kinds.length ? kinds[Math.floor(rng() * kinds.length)] : undefined;
};

/**
 * 龍の防壁。相手 winner が列を揃えたとき、揃った列のマスと龍の持ち主 holder の自陣のコマをすべて消滅させる
 * （土壇場の防壁と同じ処理。ロック・氷結を貫通）。board を直接書き換える。ほかの席への永続ボーナスは付けない。
 */
export const applyBulwark = (board: SquareInfo[], winner: Player, holder: Player): void => {
    for (const line of geometryForCells(board.length).winLines) {
        if (line.every((idx) => !board[idx].object && board[idx].player === winner)) for (const idx of line) board[idx] = empty();
    }
    for (let idx = 0; idx < board.length; idx++) if (board[idx].player === holder) board[idx] = empty();
};

/** 龍の防壁を持つ席（龍の形態の龍神の巫女で、勝者 winner 以外）。いなければ -1 */
export const dragonBulwarkHolder = (characters: readonly CharacterId[], dragon: readonly DragonState[], symbols: readonly Player[], winner: Player): number =>
    characters.findIndex((c, seat) => c === 'dragonMiko' && dragon[seat]?.form === 'dragon' && symbols[seat] !== winner);

/**
 * 自陣のオブジェクトが破壊されたマス（prev にあった自陣のオブジェクトが、next では空きマスになっている）。
 * 乗っ取られたマス（持ち主が変わってオブジェクトが残る）は含まない。龍の形態はこれが1つでもあると巫女に戻る。
 * 比べる区間に自分の手番を含めない（覚醒や期限切れで自分から消すオブジェクトは、壊されたことに数えない）。
 */
export const destroyedOwnObjectCells = (prev: readonly SquareInfo[], next: readonly SquareInfo[], player: Player): number[] =>
    prev.map((sq, i) => (sq.object !== undefined && sq.player === player && next[i].player === undefined && !next[i].object ? i : -1)).filter((i) => i !== -1);
