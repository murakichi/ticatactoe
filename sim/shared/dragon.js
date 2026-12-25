// 自動生成: src/components/game/dragon.ts (node scripts/gen-sim-shared.js)。手で編集しない。
"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.destroyedOwnObjectCells = exports.dragonBulwarkHolder = exports.applyBulwark = exports.pickPrayerKind = exports.prayerUsable = exports.prayerKinds = exports.roarUsable = exports.roar = exports.roarVictims = exports.dragonMagicBonus = exports.dragonLifeBonus = exports.applyAwaken = exports.awakenPlan = exports.enclosedCells = exports.ownBuildingCells = exports.isDragonMiko = exports.expireDragonObjects = exports.tickDragonAge = exports.DRAGON_LIFETIME = exports.newDragonState = exports.DRAGON_N_CAP = exports.DRAGON_LIFE_BASE = exports.MIKO_LIFE_MEAN = exports.AWAKEN_BUILDINGS = void 0;
const ObjectKind_1 = require("./ObjectKind");
const boardGeometry_1 = require("./boardGeometry");
const charge_1 = require("./charge");
const thermal_1 = require("./thermal");
const objects_1 = require("./objects");
/** 覚醒に必要な自陣の建造物の数 */
exports.AWAKEN_BUILDINGS = 4;
/** 巫女のライフ平均（通常5から-2）。util.ts の LIFE_MEANS.dragonMiko と同値 */
exports.MIKO_LIFE_MEAN = 3;
/** 龍のライフ平均 = この値 + N（巫女の MIKO_LIFE_MEAN と同じ 3 から、覚醒で消したマス数ぶん上がる） */
exports.DRAGON_LIFE_BASE = 3;
/** 覚醒の N の上限（暫定: 上限なし。測定してから決める。#527 の数値の懸念） */
exports.DRAGON_N_CAP = Infinity;
const newDragonState = () => ({ form: 'miko', n: 0 });
exports.newDragonState = newDragonState;
/** 龍でいられる自分の手番の数。覚醒した手番を1ターン目と数え、この数に達した手番の終わりに、自陣のオブジェクトをすべて破壊して巫女に戻る */
exports.DRAGON_LIFETIME = 10;
/** 龍の手番が1つ終わったときの経過。10ターン目なら expired（呼び出し側が expireDragonObjects で盤面を直し、巫女に戻す）。巫女なら変化なし */
const tickDragonAge = (state, lifetime = exports.DRAGON_LIFETIME) => {
    var _a;
    if (state.form !== 'dragon')
        return { state, expired: false };
    const age = ((_a = state.age) !== null && _a !== void 0 ? _a : 0) + 1;
    return { state: { ...state, age }, expired: age >= lifetime };
};
exports.tickDragonAge = tickDragonAge;
/** 期限切れ: 自陣のオブジェクトをすべて破壊して空きマスにする（式神を含む。board を直接書き換える）。壊したマスを返す */
const expireDragonObjects = (board, player) => {
    const cells = [];
    board.forEach((sq, i) => {
        if (sq.object !== undefined && sq.player === player) {
            board[i] = empty();
            cells.push(i);
        }
    });
    return cells;
};
exports.expireDragonObjects = expireDragonObjects;
const isDragonMiko = (c) => c === 'dragonMiko';
exports.isDragonMiko = isDragonMiko;
const empty = () => ({ player: undefined, bind: 0, effects: [] });
/** 自陣の建造物のマス（昇順） */
const ownBuildingCells = (board, player) => board.map((sq, i) => ((0, ObjectKind_1.isBuilding)(sq) && sq.player === player ? i : -1)).filter((i) => i !== -1);
exports.ownBuildingCells = ownBuildingCells;
const cross = (o, a, b) => (a.r - o.r) * (b.c - o.c) - (a.c - o.c) * (b.r - o.r);
/** 点の凸包（反時計回り。一直線に並ぶ点は端の2点だけが残る）。点が2つ以下ならそのまま返す */
const convexHull = (points) => {
    const pts = [...points].sort((x, y) => x.r - y.r || x.c - y.c);
    if (pts.length <= 2)
        return pts;
    const half = (list) => {
        const h = [];
        for (const p of list) {
            while (h.length >= 2 && cross(h[h.length - 2], h[h.length - 1], p) <= 0)
                h.pop();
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
const enclosedCells = (board, player) => {
    const size = Math.round(Math.sqrt(board.length));
    const own = (0, exports.ownBuildingCells)(board, player);
    if (own.length < 2)
        return [];
    const pt = (i) => ({ r: Math.floor(i / size), c: i % size });
    const hull = convexHull(own.map(pt));
    const inside = (p) => {
        if (hull.length === 2) {
            const [a, b] = hull;
            return cross(a, b, p) === 0 && p.r >= Math.min(a.r, b.r) && p.r <= Math.max(a.r, b.r) && p.c >= Math.min(a.c, b.c) && p.c <= Math.max(a.c, b.c);
        }
        return hull.every((h, k) => cross(h, hull[(k + 1) % hull.length], p) >= 0);
    };
    const wall = new Set(own);
    const out = [];
    for (let i = 0; i < board.length; i++)
        if (!wall.has(i) && inside(pt(i)))
            out.push(i);
    return out;
};
exports.enclosedCells = enclosedCells;
/** 覚醒できるか（自陣の建造物が4つ以上）。できるなら消すマスの計画を返す */
const awakenPlan = (board, player) => {
    const buildings = (0, exports.ownBuildingCells)(board, player);
    if (buildings.length < exports.AWAKEN_BUILDINGS)
        return null;
    const enclosed = (0, exports.enclosedCells)(board, player);
    return { enclosed, buildings, n: Math.min(exports.DRAGON_N_CAP, enclosed.length + buildings.length) };
};
exports.awakenPlan = awakenPlan;
/** 覚醒の消滅を適用する（board を直接書き換える。『消滅』なのでロック・氷結・エフェクトを無視して空きマスにする）。消したマスの数 N を返す */
const applyAwaken = (board, plan) => {
    for (const i of plan.enclosed)
        board[i] = empty();
    for (const i of plan.buildings)
        board[i] = empty();
    return plan.n;
};
exports.applyAwaken = applyAwaken;
/** 龍のライフ平均の加算分（巫女のライフ平均 MIKO_LIFE_MEAN に対して、龍は DRAGON_LIFE_BASE+N） */
const dragonLifeBonus = (state) => state.form === 'dragon' ? exports.DRAGON_LIFE_BASE + state.n - exports.MIKO_LIFE_MEAN : 0;
exports.dragonLifeBonus = dragonLifeBonus;
/** 龍の手番開始時の魔力加算 */
const dragonMagicBonus = (state) => (state.form === 'dragon' ? state.n : 0);
exports.dragonMagicBonus = dragonMagicBonus;
/** 咆哮の対象: 自陣のオブジェクト全ての周囲8マスにある敵のコマ（オブジェクトを含む）。昇順 */
const roarVictims = (board, player) => {
    const geo = (0, boardGeometry_1.geometryForCells)(board.length);
    const set = new Set();
    for (let i = 0; i < board.length; i++) {
        if (!board[i].object || board[i].player !== player)
            continue;
        for (const j of geo.surroundRange(i))
            if (board[j].player && board[j].player !== player)
                set.add(j);
    }
    return Array.from(set).sort((a, b) => a - b);
};
exports.roarVictims = roarVictims;
/**
 * 龍の咆哮。自陣のオブジェクト全ての周囲8マスの敵コマを破壊し（氷結は身代わり）、そのあと自陣のオブジェクト全てに⚡を設置する。
 * ⚡の着地ダメージは通常どおり入る（オブジェクトも例外にしない）。board を直接書き換える。
 */
const roar = (board, player, chars) => {
    const range = (0, exports.roarVictims)(board, player);
    let destroyed = 0;
    const blocked = [];
    for (const i of range) {
        const guard = (0, thermal_1.absorbDestroy)(board[i]);
        if (guard.blocked) {
            board[i] = guard.sq;
            blocked.push(i);
            continue;
        }
        destroyed++;
        board[i] = empty();
    }
    const charged = [];
    for (let i = 0; i < board.length; i++) {
        if (!board[i].object || board[i].player !== player || (0, charge_1.chargeStacks)(board[i]) > 0)
            continue;
        board[i] = (0, charge_1.addCharge)(board[i], chars);
        charged.push(i);
    }
    return { destroyed, blocked, charged, range };
};
exports.roar = roar;
/** 咆哮を撃てるか（自陣のオブジェクトがある） */
const roarUsable = (board, player) => board.some((sq) => sq.object !== undefined && sq.player === player);
exports.roarUsable = roarUsable;
/** 八百万の祈りが引ける建造物の種類: デッキの中のオブジェクト設置スキル（deck が無ければ全種類） */
const prayerKinds = (deck) => objects_1.OBJECT_KINDS.filter((k) => !deck || deck.includes(objects_1.OBJECT_DEFS[k].idx));
exports.prayerKinds = prayerKinds;
/** 祈りを使えるか（引ける種類があり、置ける空きマスがある） */
const prayerUsable = (board, deck) => (0, exports.prayerKinds)(deck).length > 0 && (0, objects_1.objectLandableCells)(board).length > 0;
exports.prayerUsable = prayerUsable;
/** 祈りで引く種類を抽選する。rng は [0,1) */
const pickPrayerKind = (deck, rng) => {
    const kinds = (0, exports.prayerKinds)(deck);
    return kinds.length ? kinds[Math.floor(rng() * kinds.length)] : undefined;
};
exports.pickPrayerKind = pickPrayerKind;
/**
 * 龍の防壁。相手 winner が列を揃えたとき、揃った列のマスと龍の持ち主 holder の自陣のコマをすべて消滅させる
 * （土壇場の防壁と同じ処理。ロック・氷結を貫通）。board を直接書き換える。ほかの席への永続ボーナスは付けない。
 */
const applyBulwark = (board, winner, holder) => {
    for (const line of (0, boardGeometry_1.geometryForCells)(board.length).winLines) {
        if (line.every((idx) => !board[idx].object && board[idx].player === winner))
            for (const idx of line)
                board[idx] = empty();
    }
    for (let idx = 0; idx < board.length; idx++)
        if (board[idx].player === holder)
            board[idx] = empty();
};
exports.applyBulwark = applyBulwark;
/** 龍の防壁を持つ席（龍の形態の龍神の巫女で、勝者 winner 以外）。いなければ -1 */
const dragonBulwarkHolder = (characters, dragon, symbols, winner) => characters.findIndex((c, seat) => { var _a; return c === 'dragonMiko' && ((_a = dragon[seat]) === null || _a === void 0 ? void 0 : _a.form) === 'dragon' && symbols[seat] !== winner; });
exports.dragonBulwarkHolder = dragonBulwarkHolder;
/**
 * 自陣のオブジェクトが破壊されたマス（prev にあった自陣のオブジェクトが、next では空きマスになっている）。
 * 乗っ取られたマス（持ち主が変わってオブジェクトが残る）は含まない。龍の形態はこれが1つでもあると巫女に戻る。
 * 比べる区間に自分の手番を含めない（覚醒や期限切れで自分から消すオブジェクトは、壊されたことに数えない）。
 */
const destroyedOwnObjectCells = (prev, next, player) => prev.map((sq, i) => (sq.object !== undefined && sq.player === player && next[i].player === undefined && !next[i].object ? i : -1)).filter((i) => i !== -1);
exports.destroyedOwnObjectCells = destroyedOwnObjectCells;
