import { SquareInfo } from '../../types/SquareInfo';
import { CharacterId } from '../../types/Character';
import { awakenPlan, applyAwaken, enclosedCells, roar, roarVictims, destroyedOwnObjectCells, dragonLifeBonus, dragonMagicBonus, MIKO_LIFE_MEAN, DRAGON_LIFETIME, tickDragonAge, expireDragonObjects } from './dragon';
import { OBJECT_LIFE } from './objects';

const E = (): SquareInfo => ({ player: undefined, bind: 0, effects: [] });
const mk = (size: number): SquareInfo[] => Array.from({ length: size * size }, E);
const at = (size: number, r: number, c: number): number => r * size + c;
const build = (b: SquareInfo[], i: number, p: '💙' | '⭕' = '💙'): void => { b[i] = { player: p, bind: OBJECT_LIFE, effects: [], object: 'fort' }; };
const piece = (b: SquareInfo[], i: number, p: '💙' | '⭕', bind = 3): void => { b[i] = { player: p, bind, effects: [] }; };
const chars: CharacterId[] = ['dragonMiko', 'you'];

describe('龍神の巫女（#527）', () => {
    it('壁が無ければ囲まれた範囲は無い', () => {
        expect(enclosedCells(mk(5), '💙')).toEqual([]);
    });

    it('盤の端は壁にしない: 角を斜めに切るだけでは何も囲めない（一直線に隣り合う4つは結ぶ線の上にマスが無い）', () => {
        const b = mk(5);
        [at(5, 0, 3), at(5, 1, 2), at(5, 2, 1), at(5, 3, 0)].forEach((i) => build(b, i));
        expect(enclosedCells(b, '💙')).toEqual([]);
        expect(awakenPlan(b, '💙')?.n).toBe(4); // 建造物4つだけ
    });

    it('四隅に建造物を置くと、結んだ範囲＝盤の全マスが対象', () => {
        const b = mk(4);
        [at(4, 0, 0), at(4, 0, 3), at(4, 3, 0), at(4, 3, 3)].forEach((i) => build(b, i));
        expect(enclosedCells(b, '💙').length).toBe(12);
        expect(awakenPlan(b, '💙')?.n).toBe(16);
    });

    it('一直線に並べたときは、結んだ線の上のマスだけが対象', () => {
        const b = mk(5);
        [at(5, 0, 0), at(5, 0, 1), at(5, 0, 3), at(5, 0, 4)].forEach((i) => build(b, i));
        piece(b, at(5, 0, 2), '⭕');
        piece(b, at(5, 1, 2), '⭕');
        expect(enclosedCells(b, '💙')).toEqual([at(5, 0, 2)]);
    });

    it('3点が作る三角形の内側（線の上を含む）が対象で、4つ目が内側にあっても凸包で決まる', () => {
        const b = mk(5);
        [at(5, 0, 0), at(5, 0, 4), at(5, 4, 0), at(5, 1, 1)].forEach((i) => build(b, i));
        const cells = enclosedCells(b, '💙');
        expect(cells).toContain(at(5, 0, 2)); // 上辺の線の上
        expect(cells).toContain(at(5, 2, 2)); // 斜辺の線の上
        expect(cells).not.toContain(at(5, 4, 4)); // 三角形の外
        expect(cells).not.toContain(at(5, 1, 1)); // 建造物自身は含まない
    });

    it('菱形に囲むと中心の1マス', () => {
        const b = mk(5);
        [at(5, 1, 2), at(5, 3, 2), at(5, 2, 1), at(5, 2, 3)].forEach((i) => build(b, i));
        expect(enclosedCells(b, '💙')).toEqual([at(5, 2, 2)]);
    });

    it('敵の建造物は壁にならない', () => {
        const b = mk(5);
        [at(5, 1, 2), at(5, 3, 2), at(5, 2, 1), at(5, 2, 3)].forEach((i) => build(b, i, '⭕'));
        expect(enclosedCells(b, '💙')).toEqual([]);
    });

    it('建造物が3つ以下なら覚醒しない', () => {
        const b = mk(5);
        [0, 1, 2].forEach((i) => build(b, i));
        expect(awakenPlan(b, '💙')).toBeNull();
    });

    it('覚醒で結んだ範囲の敵コマ（ロック付きでも）と自陣の建造物が消える', () => {
        const b = mk(5);
        [at(5, 0, 0), at(5, 0, 4), at(5, 4, 0), at(5, 4, 4)].forEach((i) => build(b, i));
        piece(b, at(5, 2, 2), '⭕');
        b[at(5, 1, 1)] = { player: '⭕', bind: 9, effects: [{ effect: '🔑', value: 5 }] };
        const n = applyAwaken(b, awakenPlan(b, '💙')!);
        expect(n).toBe(25);
        expect(b[at(5, 2, 2)].player).toBeUndefined();
        expect(b[at(5, 1, 1)].player).toBeUndefined();
        expect(b[at(5, 0, 0)].object).toBeUndefined();
    });

    it('龍のライフ・魔力の加算', () => {
        expect(dragonLifeBonus({ form: 'miko', n: 0 })).toBe(0);
        // 巫女3 → 龍は 3+N
        expect(MIKO_LIFE_MEAN + dragonLifeBonus({ form: 'dragon', n: 6 })).toBe(3 + 6);
        expect(dragonMagicBonus({ form: 'dragon', n: 6 })).toBe(6);
        expect(dragonMagicBonus({ form: 'miko', n: 6 })).toBe(0);
    });

    it('自陣のオブジェクトの破壊: 空きマスになったマスだけ。乗っ取り・他人のオブジェクト・コマは含まない', () => {
        const mk = (): SquareInfo[] => Array.from({ length: 16 }, () => ({ player: undefined, bind: 0, effects: [] } as SquareInfo));
        const prev = mk();
        prev[0] = { player: '💙', bind: 5, effects: [], object: 'fort' };
        prev[1] = { player: '💙', bind: 5, effects: [], object: 'bigTree' };
        prev[2] = { player: '⭕', bind: 5, effects: [], object: 'fort' };
        prev[3] = { player: '💙', bind: 3, effects: [] };
        const next = prev.slice();
        next[0] = { player: undefined, bind: 0, effects: [] }; // 破壊
        next[1] = { ...prev[1], player: '⭕' }; // 乗っ取り
        next[2] = { player: undefined, bind: 0, effects: [] }; // 他人のオブジェクト
        next[3] = { player: undefined, bind: 0, effects: [] }; // 通常のコマ
        expect(destroyedOwnObjectCells(prev, next, '💙')).toEqual([0]);
        expect(destroyedOwnObjectCells(prev, prev, '💙')).toEqual([]);
    });

    it('咆哮: 自陣のオブジェクトの周囲8マスの敵コマを破壊し、そのあと自陣のオブジェクト全てに⚡', () => {
        const b = mk(5);
        build(b, at(5, 2, 2));
        build(b, at(5, 0, 0));
        piece(b, at(5, 1, 1), '⭕');
        piece(b, at(5, 2, 3), '⭕');
        piece(b, at(5, 4, 4), '⭕'); // 範囲外
        piece(b, at(5, 3, 3), '💙'); // 自陣は壊さない
        expect(roarVictims(b, '💙')).toEqual([at(5, 1, 1), at(5, 2, 3)]);
        const r = roar(b, '💙', chars);
        expect(r.destroyed).toBe(2);
        expect(b[at(5, 1, 1)].player).toBeUndefined();
        expect(b[at(5, 4, 4)].player).toBe('⭕');
        expect(b[at(5, 3, 3)].player).toBe('💙');
        expect(r.charged.sort((a, c) => a - c)).toEqual([at(5, 0, 0), at(5, 2, 2)]);
        // ⚡の着地ダメージは例外なくオブジェクトにも入る（ライフ5 → 3）
        expect(b[at(5, 2, 2)].bind).toBe(OBJECT_LIFE - 2);
        expect(b[at(5, 2, 2)].effects.some((e) => e.effect === '⚡')).toBe(true);
    });

    it('氷結中の敵コマは壊れず❄が1つ減るだけ', () => {
        const b = mk(5);
        build(b, at(5, 2, 2));
        b[at(5, 2, 3)] = { player: '⭕', bind: 3, effects: [{ effect: '❄' }] };
        const r = roar(b, '💙', chars);
        expect(r.blocked).toEqual([at(5, 2, 3)]);
        expect(r.destroyed).toBe(0);
        expect(b[at(5, 2, 3)].player).toBe('⭕');
    });
    it('10ターン経過: 龍の手番の終わりに数え、10ターン目で自陣のオブジェクトをすべて破壊する（敵のものと通常のコマは残る）', () => {
        let st = { form: 'dragon' as const, n: 6 };
        for (let i = 1; i < DRAGON_LIFETIME; i++) {
            const t = tickDragonAge(st);
            expect(t.expired).toBe(false);
            st = t.state as typeof st;
        }
        expect(tickDragonAge(st).expired).toBe(true);
        expect(tickDragonAge({ form: 'miko', n: 0 }).expired).toBe(false);
        const b = mk(5);
        build(b, at(5, 0, 0));
        build(b, at(5, 2, 2));
        build(b, at(5, 4, 4), '⭕');
        piece(b, at(5, 1, 1), '💙');
        expect(expireDragonObjects(b, '💙').sort((a, c) => a - c)).toEqual([at(5, 0, 0), at(5, 2, 2)]);
        expect(b[at(5, 0, 0)].object).toBeUndefined();
        expect(b[at(5, 4, 4)].object).toBe('fort');
        expect(b[at(5, 1, 1)].player).toBe('💙');
    });
});
