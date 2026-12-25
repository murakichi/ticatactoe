import AIPlayer from './AIPlayer';
import { SquareInfo } from '../../types/SquareInfo';
import { awakenPlan } from './dragon';
import { OBJECT_LIFE } from './objects';

const E = (): SquareInfo => ({ player: undefined, bind: 0, effects: [] });
const mk = (n: number): SquareInfo[] => Array.from({ length: n * n }, E);
const at = (r: number, c: number): number => r * 5 + c;
const fort = (): SquareInfo => ({ player: '💙', bind: OBJECT_LIFE, effects: [], object: 'fort' });

describe('龍神の巫女のAI（#527）', () => {
    const ai = () => {
        const a = new AIPlayer('💙', 'dragonMiko', ['⭕'], ['dragonMiko', 'you'], undefined, false, false, [3, 11, 12, 28, 52, 92, 5, 8, 108, 127, 128, 136]);
        return a;
    };

    it('覚醒する4つ目の置き先は、結んだ範囲で消える敵が多く自分のコマが少ない（評価が最大の）マスを選ぶ', () => {
        const b = mk(5);
        [at(0, 0), at(0, 4), at(4, 0)].forEach((i) => { b[i] = fort(); });
        b[at(3, 3)] = { player: '💙', bind: 3, effects: [] }; // 自分のコマ
        b[at(1, 1)] = { player: '⭕', bind: 3, effects: [] }; // 敵のコマ
        b[at(1, 2)] = { player: '⭕', bind: 3, effects: [] };
        const score = (i: number): number | null => {
            const plan = awakenPlan(b.map((sq, j) => (j === i ? fort() : sq)), '💙');
            if (!plan) return null;
            const enemyGone = plan.enclosed.filter((j) => b[j].player === '⭕').length;
            const ownLost = plan.enclosed.filter((j) => b[j].player === '💙' && !b[j].object).length;
            return plan.n + 2 * enemyGone - 4 * ownLost;
        };
        const cell = ai().mikoBuildCell(b, '💙');
        expect(cell).not.toBeNull();
        const best = Math.max(...b.map((sq, i) => (sq.player || sq.object ? -Infinity : (score(i) ?? -Infinity))));
        expect(score(cell as number)).toBe(best);
    });

    it('建造物が3つ未満のときは、すでにある建造物から遠いマス（最初は盤の角）へ置いて結ぶ範囲を広げる', () => {
        const none = mk(5);
        expect([at(0, 0), at(0, 4), at(4, 0), at(4, 4)]).toContain(ai().mikoBuildCell(none, '💙'));
        const b = mk(5);
        b[at(0, 0)] = fort();
        expect(ai().mikoBuildCell(b, '💙')).toBe(at(4, 4));
    });

    it('龍は空きマスが少ないと、祈りで建造物を増やさない（盤が建造物で埋まって決着しない膠着の対策）', () => {
        const { skillCosts } = require('./skillCosts');
        const run = (emptyCells: number[]) => {
            const b = mk(4);
            for (let i = 0; i < 16; i++) b[i] = { player: ((i >> 1) + (i >> 3)) % 2 ? '💙' : '⭕', bind: 3, effects: [{ effect: '🔑' as const }] };
            emptyCells.forEach((i) => { b[i] = E(); });
            const a = ai();
            a.dragonForm = 'dragon';
            return a.makeMove(b, 5, skillCosts, 2, 5, [3, 11, 12, 28, 52, 92, 5, 8, 108, 127, 128, 136], false);
        };
        const prayed = (r: any) => (r.chargeClicks ?? []).some((c: any) => c.skill === 'onClickPrayer');
        expect(prayed(run([1, 6, 11, 12]))).toBe(false); // 空き4以下: 祈らない
        expect(prayed(run([1, 6, 11, 12, 2, 7]))).toBe(true); // 空きが多ければ祈る
    });

    it('氷室の番人・鍵師・巨人が相手のときだけ、サイレンスを手札に固定する', () => {
        const mkAi = (opp: string) => new AIPlayer('💙', 'dragonMiko', ['⭕'], ['dragonMiko', opp as never], undefined, false, false, [3, 11, 12, 28, 52, 92, 5, 8, 108, 127, 128, 136]);
        const b = mk(4);
        expect(mkAi('cryomancer').chooseLocks(b, 5, 3, [28, 3, 5])).toEqual([28]);
        expect(mkAi('keysmith').chooseLocks(b, 5, 3, [28, 3, 5])).toEqual([28]);
        expect(mkAi('giant').chooseLocks(b, 5, 3, [28, 3, 5])).toEqual([28]);
        expect(mkAi('necromancer').chooseLocks(b, 5, 3, [28, 3, 5])).not.toEqual([28]);
        expect(mkAi('cryomancer').chooseLocks(b, 5, 3, [3, 5, 8])).not.toEqual([28]);
    });
});
