// @ts-check
'use strict';
// 龍神の巫女（#527）と二列勝利（#526）。共有の道具は ../testkit.js
const { assert, e, test } = require('../testkit');
const objectsMod = require('../shared/objects');

const five = (...chars) => e.newGame({ chars, rng: e.makeRng(7), size: 5 });
const at = (r, c) => r * 5 + c;
const build = (s, i, p = '💙') => { s.board[i] = objectsMod.newObject(p, 'fort'); };
const CORNER = [at(0, 3), at(1, 2), at(2, 1), at(3, 0)];

test('龍神の巫女: 4つ目の建造物を置くと覚醒し、結んだ範囲と建造物が消えて N が決まる（四隅なら全マス）', () => {
    const s = five('dragonMiko', 'you');
    s.turn = 0;
    const corners = [at(0, 0), at(0, 4), at(4, 0), at(4, 4)];
    corners.slice(0, 3).forEach((i) => build(s, i));
    s.board[at(2, 2)] = { player: '⭕', bind: 3, effects: [] };
    s.objectPlacing = 'fort';
    assert.strictEqual(e.placeMove(s, corners[3]), true);
    assert.strictEqual(s.dragon[0].form, 'dragon');
    assert.strictEqual(s.dragon[0].n, 25, '盤の全マス');
    assert.strictEqual(s.board[at(2, 2)].player, undefined, '結んだ範囲の敵コマは消える');
    assert.strictEqual(s.board[corners[0]].object, undefined, '建造物も消える');
});

test('龍神の巫女: 盤の端は壁にしない。角を斜めに切る並び（結ぶ線の上にマスが無い）では N=4', () => {
    const s = five('dragonMiko', 'you');
    s.turn = 0;
    CORNER.slice(0, 3).forEach((i) => build(s, i));
    s.board[at(0, 0)] = { player: '⭕', bind: 3, effects: [] };
    s.objectPlacing = 'fort';
    assert.strictEqual(e.placeMove(s, CORNER[3]), true);
    assert.strictEqual(s.dragon[0].n, 4);
    assert.strictEqual(s.board[at(0, 0)].player, '⭕', '範囲の外のコマは消えない');
});

test('龍神の巫女: 覚醒前の建造物は3つまでなら巫女のまま', () => {
    const s = five('dragonMiko', 'you');
    s.turn = 0;
    CORNER.slice(0, 2).forEach((i) => build(s, i));
    s.objectPlacing = 'fort';
    e.placeMove(s, CORNER[2]);
    assert.strictEqual(s.dragon[0].form, 'miko');
});

test('龍神の巫女: 龍になると手番開始の魔力が N 増え、ライフ平均は 3+N', () => {
    const s = five('dragonMiko', 'you');
    s.dragon[0] = { form: 'dragon', n: 6 };
    s.turn = 1;
    const before = s.magic[0];
    s.board = s.board.map(() => ({ player: undefined, bind: 0, effects: [] }));
    e.advanceTurn(s); // 席0へ
    assert.strictEqual(s.turn, 0);
    assert.ok(s.magic[0] - before >= 6 + 1, '+1 に加えて N=6');
});

test('龍神の巫女: 龍の防壁。相手が列を揃えたら、その列と自陣のコマが消えて巫女に戻る', () => {
    const s = five('dragonMiko', 'you');
    s.dragon[0] = { form: 'dragon', n: 6 };
    [0, 1, 2, 3].forEach((c) => { s.board[at(4, c)] = { player: '⭕', bind: 3, effects: [] }; });
    s.board[at(0, 0)] = { player: '💙', bind: 3, effects: [] };
    e.settleWinner(s);
    assert.strictEqual(s.winner, undefined, '勝ちにならない');
    assert.strictEqual(s.dragon[0].form, 'miko');
    assert.strictEqual(s.board[at(4, 0)].player, undefined, '揃った列は消える');
    assert.strictEqual(s.board[at(0, 0)].player, undefined, '自陣のコマも消える');
});

test('龍神の巫女: 巫女のあいだは防壁が無く、相手の1本で負ける', () => {
    const s = five('dragonMiko', 'you');
    [0, 1, 2, 3].forEach((c) => { s.board[at(4, c)] = { player: '⭕', bind: 3, effects: [] }; });
    e.settleWinner(s);
    assert.strictEqual(s.winner, '⭕');
});

test('龍神の巫女: 二列勝利。1本では勝たず、別々の2本で勝つ', () => {
    const s = five('dragonMiko', 'you');
    [0, 1, 2, 3].forEach((c) => { s.board[at(0, c)] = { player: '💙', bind: 3, effects: [] }; });
    e.settleWinner(s);
    assert.strictEqual(s.winner, undefined);
    [0, 1, 2, 3].forEach((c) => { s.board[at(2, c)] = { player: '💙', bind: 3, effects: [] }; });
    e.settleWinner(s);
    assert.strictEqual(s.winner, '💙');
});

test('龍の咆哮: 周囲の敵コマを破壊し、自陣のオブジェクトに⚡（着地ダメージも例外なく入る）。ターンが終わる', () => {
    const s = five('dragonMiko', 'you');
    s.turn = 0;
    s.dragon[0] = { form: 'dragon', n: 6 };
    s.magic[0] = 20;
    build(s, at(2, 2));
    s.board[at(2, 3)] = { player: '⭕', bind: 3, effects: [] };
    assert.strictEqual(e.SKILLS.roar !== undefined, true);
    e.SKILLS.roar(s);
    assert.strictEqual(s.board[at(2, 3)].player, undefined);
    assert.ok(s.board[at(2, 2)].effects.some((x) => x.effect === '⚡'));
    assert.strictEqual(s.board[at(2, 2)].bind, objectsMod.OBJECT_LIFE - 2);
    assert.strictEqual(s.turn, 1, 'ターン終了');
    assert.strictEqual(s.magic[0], 20 - e.skillCosts.onClickRoar);
});

test('八百万の祈り: デッキ内の建造物から1つ引いて設置待ちになる。中身のコストは払わない', () => {
    const s = e.newGame({ chars: ['dragonMiko', 'you'], rng: e.makeRng(7), size: 5, decks: true });
    s.turn = 0;
    s.magic[0] = 20;
    e.SKILLS.prayer(s);
    assert.ok(s.objectPlacing, '設置する種類が決まる');
    assert.strictEqual(s.magic[0], 20 - e.skillCosts.onClickPrayer);
    assert.strictEqual(e.placeMove(s, at(2, 2)), true);
    assert.strictEqual(s.board[at(2, 2)].object, s.objectPlacing === null ? s.board[at(2, 2)].object : undefined);
    assert.ok(s.board[at(2, 2)].object, '建造物が置かれる');
});

test('瓦礫の礎: 自分以外の手番に壊された自陣の建造物の位置に、大岩が置かれて魔力+1', () => {
    const s = e.newGame({ chars: ['dragonMiko', 'you'], rng: e.makeRng(7), size: 5, gears: [['rubbleBase'], []] });
    build(s, at(2, 2));
    s.turn = 1; // 相手の手番
    e.advanceTurn(s); // 頭の盤面を記録（建造物がある状態）
    // 相手の手番中に建造物が壊される → 次の advanceTurn で大岩になる
    const m = s.magic[0];
    s.board[at(2, 2)] = { player: undefined, bind: 0, effects: [] };
    s.turn = 1;
    e.advanceTurn(s);
    assert.strictEqual(s.board[at(2, 2)].object, 'boulder');
    assert.strictEqual(s.board[at(2, 2)].player, '💙');
    assert.ok(s.magic[0] >= m + 1, '魔力+1（手番開始の分も加わる）');
});

test('瓦礫の礎: 自分の手番に消えた建造物（覚醒）は対象外', () => {
    const s = e.newGame({ chars: ['dragonMiko', 'you'], rng: e.makeRng(7), size: 5, gears: [['rubbleBase'], []] });
    s.turn = 0;
    CORNER.slice(0, 3).forEach((i) => build(s, i));
    e.advanceTurn(s); // 記録
    s.turn = 0;
    s.objectPlacing = 'fort';
    e.placeMove(s, CORNER[3]); // 覚醒で建造物が消える（自分の手番）
    assert.strictEqual(s.dragon[0].form, 'dragon');
    e.advanceTurn(s);
    assert.ok(s.board.every((q) => q.object !== 'boulder'), '大岩は置かれない');
});

test('龍神の巫女: 建造物の置き方に形は問わない（バラバラに4つでも覚醒。結んだ範囲ぶん N が増える）', () => {
    const s = five('dragonMiko', 'you');
    s.turn = 0;
    [at(0, 0), at(2, 4), at(4, 1), at(3, 3)].slice(0, 3).forEach((i) => build(s, i));
    s.objectPlacing = 'fort';
    assert.strictEqual(e.placeMove(s, at(3, 3)), true);
    assert.strictEqual(s.dragon[0].form, 'dragon');
    assert.ok(s.dragon[0].n > 4, '建造物4つ + 結んだ範囲のマス');
});

test('龍神の巫女: 設置以外の経路（敵のオブジェクトの乗っ取り）で4つになっても、手番の終わりに覚醒する', () => {
    const s = five('dragonMiko', 'you');
    s.turn = 0;
    [at(0, 0), at(2, 4), at(4, 1)].forEach((i) => build(s, i));
    build(s, at(3, 3), '⭕'); // 敵の建造物が、乗っ取りで自分のものになった想定
    s.board[at(3, 3)].player = '💙';
    e.advanceTurn(s);
    assert.strictEqual(s.dragon[0].form, 'dragon');
});

test('一言居士・お一人様限りの札でスキルが無視されても、AIの計画し直しが際限なく入れ子にならない（電気使い対龍神の巫女 seed100033）', () => {
    const d = require('../aiDriver');
    const s = e.newGame({ chars: ['electrician', 'dragonMiko'], rng: e.makeRng(100033), size: 4, decks: [null, [3, 11, 12, 28, 52, 92, 5, 8, 108, 127, 128, 136]], gears: [['budSeed', 'harvest'], ['buildMania', 'rubbleBase']] });
    let n = 0;
    while (!s.winner && n++ < 600) d.playTurn(s); // 以前は Maximum call stack size exceeded
    assert.ok(n > 10, '最後まで進む');
});

test('龍神の巫女: 龍のあいだに自陣のオブジェクトが自分以外の手番に破壊されたら巫女に戻る。乗っ取られただけでは戻らない', () => {
    const s = five('dragonMiko', 'you');
    s.dragon[0] = { form: 'dragon', n: 6 };
    build(s, at(2, 2));
    build(s, at(1, 1));
    s.turn = 1;
    e.advanceTurn(s); // 席1の手番が終わり、席0（龍）の手番の頭を記録
    assert.strictEqual(s.turn, 0);
    s.turn = 0;
    s.currentTurn++;
    e.advanceTurn(s); // 龍の手番が終わり、席1の手番の頭を記録
    assert.strictEqual(s.turn, 1);
    s.board[at(1, 1)] = { ...s.board[at(1, 1)], player: '⭕' }; // 乗っ取り: オブジェクトは残る
    s.currentTurn++;
    e.advanceTurn(s);
    assert.strictEqual(s.dragon[0].form, 'dragon', '乗っ取りは破壊ではない');
    s.turn = 1;
    s.board[at(2, 2)] = { player: undefined, bind: 0, effects: [] }; // 席1の手番に破壊された
    s.currentTurn++;
    e.advanceTurn(s);
    assert.strictEqual(s.dragon[0].form, 'miko', '巫女に戻る');
    assert.strictEqual(s.dragon[0].n, 0);
});

test('龍神の巫女: 龍になって10ターン目の手番の終わりに、自陣のオブジェクトをすべて破壊して巫女に戻る', () => {
    const s = five('dragonMiko', 'you');
    s.dragon[0] = { form: 'dragon', n: 6 };
    build(s, at(2, 2));
    build(s, at(1, 1));
    s.board[at(3, 3)] = { player: '⭕', bind: 5, effects: [], object: 'fort' }; // 敵のオブジェクトは残る
    for (let i = 1; i <= 10; i++) {
        s.turn = 0;
        s.currentTurn++;
        e.advanceTurn(s);
        if (i < 10) {
            assert.strictEqual(s.dragon[0].form, 'dragon', i + 'ターン目はまだ龍');
            assert.ok(s.board[at(2, 2)].object, '建造物は残る');
        }
    }
    assert.strictEqual(s.dragon[0].form, 'miko');
    assert.strictEqual(s.board[at(2, 2)].object, undefined);
    assert.strictEqual(s.board[at(1, 1)].object, undefined);
    assert.strictEqual(s.board[at(3, 3)].object, 'fort');
});
