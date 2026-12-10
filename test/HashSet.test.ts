/**
 * HashSet 实现单元测试
 *
 * 当前实现为 WrapperSet: Map<hashCode, 冲突链> + equals 去重.
 *
 * 覆盖: 构造 / add / has / delete / clear / size / 迭代器 / forEach / addAll,
 * ES2025 集合运算 (union / intersection / difference / symmetricDifference /
 * isSubsetOf / isSupersetOf / isDisjointFrom), 以及哈希冲突、负 hash、
 * 大集合增删和以原生 Set 为参照的随机对拍.
 */

import {assert, describe, it} from "vitest";

import type {Comparable} from "../src/type/Comparable.ts";
import {WrapperSet} from "../src/utils/collection/WrapperSet.ts";
import {randomXor32} from "./support/general.ts";

// ---------------------------------------------------------------------------
// 夹具
// ---------------------------------------------------------------------------

/** 测试元素: equals 只看 id, hashCode 可单独指定, 用来构造哈希冲突. */
class Item implements Comparable {
    public readonly id: number;
    private readonly hash: number;

    public constructor(id: number, hash: number = id) {
        this.id = id;
        this.hash = hash;
    }

    public equals(other: unknown): boolean {
        return other instanceof Item && other.id === this.id;
    }

    public hashCode(): number {
        return this.hash;
    }
}

function item(id: number, hash: number = id): Item {
    return new Item(id, hash);
}

function collect<T>(iterable: Iterable<T>): T[] {
    const result: T[] = [];
    for (const entry of iterable) result.push(entry);
    return result;
}

function sortedIds(values: Iterable<Item>): number[] {
    return collect(values).map(value => value.id).sort((a, b) => a - b);
}

// ---------------------------------------------------------------------------
// 基础语义
// ---------------------------------------------------------------------------

describe("WrapperSet 基础语义", () => {
    it("构造: 空集合与可迭代对象 (重复项只保留一个)", () => {
        const empty = new WrapperSet<Item>();
        assert.equal(empty.size, 0);
        assert.equal(empty.has(item(1)), false);

        const fromArray = new WrapperSet([item(1), item(2), item(1)]);
        assert.equal(fromArray.size, 2);
        assert.ok(fromArray.has(item(1)));
        assert.ok(fromArray.has(item(2)));

        const fromNull = new WrapperSet<Item>(null);
        assert.equal(fromNull.size, 0);

        const fromSet = new WrapperSet(new Set([item(1), item(2)]));
        assert.equal(fromSet.size, 2);
    });

    it("add 按 hashCode + equals 去重并返回自身", () => {
        const set = new WrapperSet<Item>();

        assert.strictEqual(set.add(item(1)), set);
        assert.equal(set.size, 1);

        set.add(item(1));
        set.add(item(1));
        assert.equal(set.size, 1, "等值异体重复添加不应增长");

        assert.strictEqual(set.add(item(2)), set);
        assert.equal(set.size, 2);
        assert.ok(set.has(item(1)));
        assert.ok(set.has(item(2)));
        assert.equal(set.has(item(3)), false);
    });

    it("null / undefined 元素不被支持, add 会抛错", () => {
        const set = new WrapperSet<Item>();

        assert.throws(() => set.add(null as unknown as Item));
        assert.throws(() => set.add(undefined as unknown as Item));
        assert.equal(set.size, 0, "失败的插入不应改变 size");
    });

    it("哈希冲突的不同元素可共存, 删除只影响目标元素", () => {
        const set = new WrapperSet<Item>();
        const hash = 0x5a5a5a5a;
        for (let id = 0; id < 8; id++) set.add(item(id, hash));

        assert.equal(set.size, 8);
        for (let id = 0; id < 8; id++) assert.ok(set.has(item(id, hash)), `id=${id}`);

        assert.equal(set.delete(item(3, hash)), true);
        assert.equal(set.size, 7);
        assert.equal(set.has(item(3, hash)), false);
        for (let id = 0; id < 8; id++) {
            if (id === 3) continue;
            assert.ok(set.has(item(id, hash)), `删除 id=3 不应影响 id=${id}`);
        }

        set.add(item(4, hash));
        assert.equal(set.size, 7, "同桶内重复添加等值元素不应增长");
    });

    it("负 hash 与 0 hash 均可正确定位", () => {
        const set = new WrapperSet<Item>();
        const hashes = [0, -1, -16, -0x80000000];

        hashes.forEach((hash, id) => set.add(item(id, hash)));
        assert.equal(set.size, hashes.length);

        hashes.forEach((hash, id) => {
            assert.ok(set.has(item(id, hash)), `hash=${hash}`);
            assert.equal(set.delete(item(id, hash)), true, `hash=${hash}`);
        });
        assert.equal(set.size, 0);
    });

    it("delete: 不存在与重复删除返回 false, 删除后可重新添加", () => {
        const set = new WrapperSet<Item>();

        assert.equal(set.delete(item(1)), false, "从未添加 → false");
        set.add(item(1));
        assert.equal(set.delete(item(1)), true);
        assert.equal(set.delete(item(1)), false, "已删除 → false");
        assert.equal(set.size, 0);
        assert.equal(set.has(item(1)), false);

        set.add(item(1));
        assert.equal(set.size, 1);
        assert.ok(set.has(item(1)));
    });

    it("clear 清空内容且实例可继续使用", () => {
        const set = new WrapperSet<Item>();
        for (let id = 0; id < 100; id++) set.add(item(id, id % 7));

        set.clear();
        assert.equal(set.size, 0);
        assert.equal(set.has(item(0, 0)), false);
        assert.deepEqual(collect(set.entries()), []);
        assert.deepEqual(collect(set.values()), []);

        set.clear(); // 空表再次 clear
        set.add(item(1));
        assert.equal(set.size, 1);
        assert.ok(set.has(item(1)));
    });

    it("addAll 接受任意 Iterable 并返回自身", () => {
        const set = new WrapperSet<Item>();

        assert.strictEqual(set.addAll([item(1), item(2), item(1)]), set);
        assert.equal(set.size, 2);

        set.addAll(new Set([item(2), item(3)]));
        assert.equal(set.size, 3, "与已有等值元素重复的项不应增长");

        set.addAll([]);
        assert.equal(set.size, 3);

        function* more(): Generator<Item> {
            yield item(4);
            yield item(1);
        }

        set.addAll(more());
        assert.equal(set.size, 4);
        assert.deepEqual(sortedIds(set), [1, 2, 3, 4]);
    });
});

// ---------------------------------------------------------------------------
// 迭代
// ---------------------------------------------------------------------------

describe("WrapperSet 迭代", () => {
    it("entries / keys / values / Symbol.iterator 与内容一致", () => {
        const set = new WrapperSet([item(3, 1), item(1, 1), item(2, 0)]);
        const entries = collect(set.entries());
        assert.equal(entries.length, 3);

        const seen = new Set<number>();
        for (const [first, second] of entries) {
            assert.strictEqual(first, second, "Set 的 entries 应产出 [value, value]");
            assert.equal(seen.has(first.id), false, `迭代结果重复 id=${first.id}`);
            seen.add(first.id);
        }
        assert.deepEqual([...seen].sort((a, b) => a - b), [1, 2, 3]);

        assert.deepEqual(sortedIds(set.keys()), [1, 2, 3]);
        assert.deepEqual(sortedIds(set.values()), [1, 2, 3]);
        assert.deepEqual(sortedIds(set), [1, 2, 3]);

        // 每次取迭代器都应从头开始, 互不共享游标.
        const first = set.values().next();
        const second = set.values().next();
        assert.equal(first.done, false);
        assert.equal(second.done, false);
        assert.strictEqual(first.value, second.value);
    });

    it("forEach 传入 (value, value, set) 并绑定 thisArg", () => {
        const set = new WrapperSet([item(1), item(2)]);
        const context = {tag: "context"};
        const visited: number[] = [];

        set.forEach(function (this: unknown, value, second, owner) {
            assert.strictEqual(this, context);
            assert.strictEqual(second, value);
            assert.strictEqual(owner, set);
            visited.push(value.id);
        }, context);

        assert.deepEqual(visited.sort((a, b) => a - b), [1, 2]);
    });
});

// ---------------------------------------------------------------------------
// 集合运算
// ---------------------------------------------------------------------------

describe("WrapperSet 集合运算", () => {
    it("union: 合并去重且不修改原集合", () => {
        const one = item(1);
        const two = item(2);
        const three = item(3);
        const left = new WrapperSet([one, two]);
        const right = new WrapperSet([two, three]);

        const union = left.union(right);
        assert.deepEqual(sortedIds(union), [1, 2, 3]);
        assert.equal(union.size, 3);
        assert.equal(left.size, 2, "union 不应修改原集合");
        assert.equal(right.size, 2, "union 不应修改原集合");
        assert.ok(union.has(two));

        // 与非 Comparable 的异构集合合并.
        const mixed = new WrapperSet([one]).union(new Set(["x", "y"]));
        assert.equal(mixed.size, 3);
        assert.ok(mixed.has(one));
        assert.ok(mixed.has("x"));
        assert.ok(mixed.has("y"));
    });

    it("intersection: 只保留交集, 含空集短路", () => {
        const two = item(2);
        const four = item(4);
        const left = new WrapperSet([item(1), two, item(3)]);
        const right = new WrapperSet([two, item(3), four]);

        const intersection = left.intersection(right);
        assert.deepEqual(sortedIds(intersection), [2, 3]);
        assert.equal(left.size, 3, "intersection 不应修改原集合");
        assert.equal(right.size, 3, "intersection 不应修改原集合");

        assert.equal(new WrapperSet<Item>().intersection(left).size, 0);
        assert.equal(left.intersection(new WrapperSet<Item>()).size, 0);

        // 原生 Set 使用同一批对象引用时按 SameValueZero 命中.
        assert.deepEqual(sortedIds(left.intersection(new Set([two, four]))), [2]);
    });

    it("difference: 移除另一集合中的元素", () => {
        const left = new WrapperSet([item(1), item(2), item(3)]);
        const right = new WrapperSet([item(2), item(4)]);

        const difference = left.difference(right);
        assert.deepEqual(sortedIds(difference), [1, 3]);
        assert.equal(left.size, 3, "difference 不应修改原集合");
        assert.deepEqual(sortedIds(new WrapperSet<Item>().difference(left)), []);
    });

    it("symmetricDifference: 保留单边元素", () => {
        const left = new WrapperSet([item(1), item(2), item(3)]);
        const right = new WrapperSet([item(2), item(3), item(4)]);

        const result = left.symmetricDifference(right);
        assert.deepEqual(sortedIds(result), [1, 4]);
        assert.equal(left.size, 3, "symmetricDifference 不应修改原集合");
        assert.equal(right.size, 3, "symmetricDifference 不应修改原集合");

        assert.deepEqual(sortedIds(left.symmetricDifference(new WrapperSet<Item>())), [1, 2, 3]);
        assert.deepEqual(sortedIds(new WrapperSet<Item>().symmetricDifference(left)), [1, 2, 3]);
    });

    it("isSubsetOf: 空集恒为真, 按 equals 判定", () => {
        const empty = new WrapperSet<Item>();
        const oneTwo = new WrapperSet([item(1), item(2)]);
        const oneTwoThree = new WrapperSet([item(1), item(2), item(3)]);

        assert.equal(empty.isSubsetOf(empty), true);
        assert.equal(empty.isSubsetOf(oneTwo), true);
        assert.equal(oneTwo.isSubsetOf(oneTwoThree), true);
        assert.equal(oneTwoThree.isSubsetOf(oneTwo), false, "size 更大时不可能是子集");
        assert.equal(new WrapperSet([item(1), item(4)]).isSubsetOf(oneTwoThree), false);

        const one = item(1);
        const two = item(2);
        assert.equal(new WrapperSet([one, two]).isSubsetOf(new Set([one, two])), true);
    });

    it("isSupersetOf: 空集被任何集合包含, 按 equals 判定", () => {
        const empty = new WrapperSet<Item>();
        const oneTwo = new WrapperSet([item(1), item(2)]);
        const oneTwoThree = new WrapperSet([item(1), item(2), item(3)]);

        assert.equal(oneTwoThree.isSupersetOf(oneTwo), true);
        assert.equal(oneTwo.isSupersetOf(oneTwoThree), false, "size 更小时不可能是超集");
        assert.equal(oneTwo.isSupersetOf(empty), true);
        assert.equal(empty.isSupersetOf(empty), true);
        assert.equal(empty.isSupersetOf(oneTwo), false);

        const one = item(1);
        assert.equal(new WrapperSet([one]).isSupersetOf(new Set([one])), true);
        assert.equal(new WrapperSet([one]).isSupersetOf(new Set(["x"])), false);
    });

    it("isDisjointFrom: 覆盖较小集合与较大集合两条扫描分支", () => {
        const empty = new WrapperSet<Item>();
        const big = new WrapperSet([item(1), item(2), item(3)]);
        const small = new WrapperSet([item(2)]);

        assert.equal(big.isDisjointFrom(small), false, "other 更小时扫描 other");
        assert.equal(small.isDisjointFrom(big), false, "other 更大时扫描自身");
        assert.equal(big.isDisjointFrom(new WrapperSet([item(4)])), true);
        assert.equal(empty.isDisjointFrom(big), true);
        assert.equal(big.isDisjointFrom(empty), true);

        const one = item(1);
        assert.equal(new WrapperSet([one]).isDisjointFrom(new Set([one])), false);
        assert.equal(new WrapperSet([one]).isDisjointFrom(new Set(["x"])), true);
    });
});

// ---------------------------------------------------------------------------
// 压力与随机对拍
// ---------------------------------------------------------------------------

describe("WrapperSet 压力与随机对拍", () => {
    it("千级元素在冲突链中增删后不残留", () => {
        const set = new WrapperSet<Item>();
        const total = 1000;

        for (let id = 0; id < total; id++) set.add(item(id, id % 7 - 3));
        assert.equal(set.size, total);
        assert.equal(collect(set.keys()).length, total);

        for (let id = 0; id < total; id++) {
            assert.ok(set.has(item(id, id % 7 - 3)), `id=${id}`);
        }
        for (let id = 0; id < total; id++) {
            assert.equal(set.delete(item(id, id % 7 - 3)), true, `id=${id}`);
        }

        assert.equal(set.size, 0);
        assert.deepEqual(collect(set.values()), []);
    });

    it("随机 add/delete/has 与原生 Set 参照一致", () => {
        const set = new WrapperSet<Item>();
        const oracle = new Set<number>();
        const hashOf = (id: number) => id % 5 - 2;
        const itemOf = (id: number) => item(id, hashOf(id));
        const random = randomXor32(0x2545_f491);

        for (let step = 0; step < 3000; step++) {
            const id = random() % 80;
            if (random() & 1) {
                assert.strictEqual(set.add(itemOf(id)), set);
                oracle.add(id);
            } else {
                assert.equal(set.delete(itemOf(id)), oracle.delete(id), `step=${step}, id=${id}`);
            }

            assert.equal(set.size, oracle.size, `step=${step} 后 size 不一致`);
            assert.equal(set.has(itemOf(id)), oracle.has(id), `step=${step}, id=${id} has 不一致`);
        }

        assert.deepEqual(sortedIds(set), [...oracle].sort((a, b) => a - b));
        for (const value of set) {
            assert.ok(oracle.has(value.id), `迭代到参照中不存在的 id=${value.id}`);
        }
    });
});
