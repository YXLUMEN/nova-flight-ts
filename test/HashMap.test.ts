/**
 * HashMap 实现单元测试
 *
 * 覆盖两套实现:
 *   - HashBucketMap: 数组分桶 + 冲突链 + 负载因子扩容
 *   - WrapperMap: Map<hashCode, 冲突链> 的轻量包装
 *
 * 契约按 HashMap / Map 语义验证: set / get / has / delete / clear / size、
 * 迭代器与 forEach、setAll, 以及两套实现都额外提供的
 * getOrInsert / getOrInsertComputed.键使用 Comparable 的 hashCode + equals
 * 语义, 并显式覆盖哈希冲突、负 hash、扩容；随机用例以原生 Map 为参照对拍.
 */

import {assert, describe, it} from "vitest";

import type {Comparable} from "../src/type/Comparable.ts";
import type {HashMap} from "../src/utils/collection/HashMap.ts";
import {HashBucketMap} from "../src/utils/collection/HashBucketMap.ts";
import {WrapperMap} from "../src/utils/collection/WrapperMap.ts";
import {randomXor32} from "./support/general.ts";

// ---------------------------------------------------------------------------
// 夹具
// ---------------------------------------------------------------------------

/** 测试键: equals 只看 id, hashCode 可单独指定, 用来构造哈希冲突. */
class Key implements Comparable {
    public readonly id: number;
    private readonly hash: number;

    public constructor(id: number, hash: number = id) {
        this.id = id;
        this.hash = hash;
    }

    public equals(other: unknown): boolean {
        return other instanceof Key && other.id === this.id;
    }

    public hashCode(): number {
        return this.hash;
    }
}

function key(id: number, hash: number = id): Key {
    return new Key(id, hash);
}

/** 把 id 散到 32 位空间, 避免扩容用例全挤在少数桶里. */
function spreadHash(id: number): number {
    return Math.imul(id, 0x9e37_79b1) | 0;
}

function collect<T>(iterable: Iterable<T>): T[] {
    const result: T[] = [];
    for (const item of iterable) result.push(item);
    return result;
}

function sortedIds(values: Iterable<Key>): number[] {
    return collect(values).map(value => value.id).sort((a, b) => a - b);
}

/** HashMap 契约 + 两套实现都提供的扩展方法. */
interface TestMap extends HashMap<Key, string | undefined> {
    getOrInsert(key: Key, defaultValue: string | undefined): string | undefined;

    getOrInsertComputed(key: Key, callback: (key: Key) => string | undefined): string | undefined;
}

type MapFactory = (capacity?: number) => TestMap;

interface Impl {
    readonly label: string;
    readonly make: MapFactory;
}

const IMPLS: readonly Impl[] = [
    {label: "HashBucketMap", make: capacity => new HashBucketMap<Key, string | undefined>(capacity)},
    {label: "WrapperMap", make: () => new WrapperMap<Key, string | undefined>()},
];

// ---------------------------------------------------------------------------
// 两种实现共用的契约
// ---------------------------------------------------------------------------

describe.each(IMPLS)("$label - HashMap 语义", ({make}: Impl) => {
    it("set / get / has / delete / size 基本语义", () => {
        const map = make();

        assert.equal(map.size, 0);
        assert.equal(map.get(key(1)), undefined);
        assert.equal(map.has(key(1)), false);
        assert.equal(map.delete(key(1)), false, "删除不存在的键返回 false");

        assert.strictEqual(map.set(key(1), "one"), map, "set 返回自身以支持链式调用");
        assert.equal(map.size, 1);
        assert.equal(map.get(key(1)), "one");
        assert.equal(map.has(key(1)), true);
        assert.equal(map.get(key(2)), undefined);
        assert.equal(map.has(key(2)), false);

        assert.equal(map.delete(key(1)), true);
        assert.equal(map.size, 0);
        assert.equal(map.get(key(1)), undefined);
        assert.equal(map.delete(key(1)), false, "重复删除返回 false");

        map.set(key(1), "again");
        assert.equal(map.size, 1, "删除后可以重新插入同一逻辑键");
        assert.equal(map.get(key(1)), "again");
    });

    it("null / undefined 键不被支持, 插入会抛错", () => {
        const map = make();

        assert.throws(() => map.set(null as unknown as Key, "x"));
        assert.throws(() => map.set(undefined as unknown as Key, "x"));
        assert.equal(map.size, 0, "失败的插入不应改变 size");
    });

    it("等值异体键覆盖旧值且不增加 size", () => {
        const map = make();

        map.set(key(1), "first");
        map.set(key(1), "second");
        assert.equal(map.size, 1);
        assert.equal(map.get(key(1)), "second");

        for (let index = 0; index < 10; index++) map.set(key(1), `v${index}`);
        assert.equal(map.size, 1, "反复覆盖同一逻辑键不应增长");
        assert.equal(map.get(key(1)), "v9");
    });

    it("哈希冲突的不同键互不覆盖, 删除只影响目标键", () => {
        const map = make();
        const hash = 0x5a5a5a5a;
        for (let id = 0; id < 8; id++) map.set(key(id, hash), `v${id}`);

        assert.equal(map.size, 8);
        for (let id = 0; id < 8; id++) {
            assert.equal(map.get(key(id, hash)), `v${id}`);
            assert.equal(map.has(key(id, hash)), true);
        }

        assert.equal(map.delete(key(3, hash)), true);
        assert.equal(map.size, 7);
        assert.equal(map.has(key(3, hash)), false);
        for (let id = 0; id < 8; id++) {
            if (id === 3) continue;
            assert.equal(map.get(key(id, hash)), `v${id}`, `删除 id=3 不应影响 id=${id}`);
        }
    });

    it("负 hash 与 0 hash 均可正确定位", () => {
        const map = make(1);
        const hashes = [0, -1, -16, -0x80000000];

        hashes.forEach((hash, id) => map.set(key(id, hash), `v${id}`));
        assert.equal(map.size, hashes.length);

        hashes.forEach((hash, id) => {
            assert.equal(map.get(key(id, hash)), `v${id}`, `hash=${hash}`);
            assert.equal(map.has(key(id, hash)), true, `hash=${hash}`);
        });
    });

    it("大量插入触发扩容后所有键仍可读, 删除一半后 size 与内容同步", () => {
        const map = make(1);
        const total = 512;

        for (let id = 0; id < total; id++) map.set(key(id, spreadHash(id)), `v${id}`);
        assert.equal(map.size, total);

        for (let id = 0; id < total; id++) {
            assert.equal(map.get(key(id, spreadHash(id))), `v${id}`, `扩容后 id=${id} 读取失败`);
        }

        for (let id = 0; id < total; id += 2) {
            assert.equal(map.delete(key(id, spreadHash(id))), true, `删除 id=${id} 失败`);
        }

        assert.equal(map.size, total / 2);
        for (let id = 0; id < total; id++) {
            const expected = id % 2 === 0 ? undefined : `v${id}`;
            assert.equal(map.get(key(id, spreadHash(id))), expected, `id=${id}`);
        }
        assert.equal(collect(map.entries()).length, total / 2);
    });

    it("clear 清空内容且实例可继续使用", () => {
        const map = make(1);
        for (let id = 0; id < 100; id++) map.set(key(id, id % 7), `v${id}`);

        map.clear();
        assert.equal(map.size, 0);
        assert.equal(map.has(key(0, 0)), false);
        assert.equal(map.get(key(1, 1)), undefined);
        assert.deepEqual(collect(map.entries()), []);
        assert.deepEqual(collect(map.keys()), []);
        assert.deepEqual(collect(map.values()), []);

        map.clear(); // 空表再次 clear
        map.set(key(1), "after");
        assert.equal(map.size, 1);
        assert.equal(map.get(key(1)), "after");
    });

    it("entries / keys / values / Symbol.iterator 与内容一致", () => {
        const map = make(1);
        const expected = new Map<number, string>([
            [10, "a"],
            [20, "b"],
            [30, "c"],
            [40, "d"],
            [50, "e"],
        ]);
        // id % 3 让 10/40、20/50 落进同一冲突链, 覆盖冲突链的迭代.
        for (const [id, value] of expected) map.set(key(id, id % 3), value);

        const entries = collect(map.entries());
        assert.equal(entries.length, expected.size);

        const seen = new Map<number, string | undefined>();
        for (const [entryKey, value] of entries) {
            assert.equal(seen.has(entryKey.id), false, `迭代结果出现重复 key=${entryKey.id}`);
            seen.set(entryKey.id, value);
            assert.equal(value, expected.get(entryKey.id), `key=${entryKey.id} 的 value 不一致`);
        }
        assert.deepEqual(
            [...seen.keys()].sort((a, b) => a - b),
            [...expected.keys()].sort((a, b) => a - b),
        );

        assert.deepEqual(sortedIds(map.keys()), [...expected.keys()].sort((a, b) => a - b));
        assert.deepEqual(collect(map.values()).sort(), [...expected.values()].sort());

        const spread = collect(map);
        assert.deepEqual(
            spread.map(([entryKey, value]) => [entryKey.id, value]),
            entries.map(([entryKey, value]) => [entryKey.id, value]),
            "Symbol.iterator 应与 entries() 一致",
        );

        // 每次取迭代器都应从头开始, 互不共享游标.
        const first = map.entries().next();
        assert.equal(first.done, false);
        const second = map[Symbol.iterator]().next();
        assert.equal(second.done, false);
        assert.equal(second.value![0].id, first.value![0].id);
        assert.equal(second.value![1], first.value![1]);
    });

    it("forEach 传入 (value, key, map) 并绑定 thisArg", () => {
        const map = make();
        map.set(key(1), "a");
        map.set(key(2), "b");
        const expected = new Map([[1, "a"], [2, "b"]]);

        const context = {tag: "context"};
        let count = 0;
        map.forEach(function (this: unknown, value, entryKey, owner) {
            assert.strictEqual(this, context);
            assert.strictEqual(owner, map);
            assert.equal(value, expected.get(entryKey.id));
            count++;
        }, context);

        assert.equal(count, expected.size);
    });

    it("getOrInsert 仅在缺失时写入默认值", () => {
        const map = make();

        assert.equal(map.getOrInsert(key(1), "default"), "default");
        assert.equal(map.size, 1);
        assert.equal(map.get(key(1)), "default");

        assert.equal(map.getOrInsert(key(1), "ignored"), "default");
        assert.equal(map.size, 1, "命中已有键时不应增长");
        assert.equal(map.get(key(1)), "default");
    });

    it("getOrInsertComputed 只在缺失时求值一次", () => {
        const map = make();
        let calls = 0;

        const computed = map.getOrInsertComputed(key(7), entryKey => {
            calls++;
            assert.equal(entryKey.id, 7);
            return `computed:${entryKey.id}`;
        });
        assert.equal(computed, "computed:7");
        assert.equal(calls, 1);
        assert.equal(map.size, 1);

        const again = map.getOrInsertComputed(key(7), () => {
            calls++;
            return "unexpected";
        });
        assert.equal(again, "computed:7");
        assert.equal(calls, 1, "命中已有键时不得调用回调");
        assert.equal(map.size, 1);
    });

    it("值为 undefined 时仍按“键存在”处理", () => {
        const map = make();
        map.set(key(1), undefined);
        assert.equal(map.size, 1);
        assert.equal(map.has(key(1)), true, "值为 undefined 的键仍然存在");
        assert.equal(map.has(key(2)), false, "键不存在");
        assert.equal(map.get(key(1)), undefined);

        assert.equal(map.getOrInsert(key(1), "fallback"), undefined, "不得用默认值覆盖已存在的 undefined");
        assert.equal(map.size, 1);
        assert.equal(map.get(key(1)), undefined);

        let calls = 0;
        const computed = map.getOrInsertComputed(key(1), () => {
            calls++;
            return "computed";
        });
        assert.equal(computed, undefined);
        assert.equal(calls, 0, "值为 undefined 时不应调用计算回调");
        assert.equal(map.size, 1);

        const entries = collect(map.entries());
        assert.equal(entries.length, 1);
        assert.equal(entries[0][0].id, 1);
        assert.equal(entries[0][1], undefined);

        assert.equal(map.delete(key(1)), true);
        assert.equal(map.size, 0);
        assert.equal(map.has(key(1)), false);
    });

    it("setAll 批量写入、覆盖并返回自身", () => {
        const map = make();
        const entries: [Key, string][] = [
            [key(1), "a"],
            [key(2), "b"],
            [key(1), "c"],
        ];

        assert.strictEqual(map.setAll(entries), map);
        assert.equal(map.size, 2);
        assert.equal(map.get(key(1)), "c");

        map.setAll([]);
        assert.equal(map.size, 2);

        function* more(): Generator<readonly [Key, string]> {
            yield [key(3), "d"] as const;
            yield [key(2), "e"] as const;
        }

        map.setAll(more());
        assert.equal(map.size, 3);
        assert.equal(map.get(key(3)), "d");
        assert.equal(map.get(key(2)), "e");
    });

    it("随机 set/delete 与原生 Map 参照一致(含扩容与冲突)", () => {
        const map = make(1);
        const oracle = new Map<number, string>();
        const hashOf = (id: number) => id % 5 - 2;
        const keyOf = (id: number) => key(id, hashOf(id));
        const random = randomXor32(0x2545_f491);

        for (let step = 0; step < 3000; step++) {
            const id = random() % 80;
            if (random() & 1) {
                const value = `v${step}`;
                assert.strictEqual(map.set(keyOf(id), value), map);
                oracle.set(id, value);
            } else {
                assert.equal(map.delete(keyOf(id)), oracle.delete(id), `step=${step}, id=${id}`);
            }

            assert.equal(map.size, oracle.size, `step=${step} 后 size 不一致`);
            assert.equal(map.get(keyOf(id)), oracle.get(id), `step=${step}, id=${id} 读取不一致`);
            assert.equal(map.has(keyOf(id)), oracle.has(id), `step=${step}, id=${id} has 不一致`);
        }

        assert.deepEqual(sortedIds(map.keys()), [...oracle.keys()].sort((a, b) => a - b));
        assert.equal(collect(map.entries()).length, oracle.size);

        for (const [id, value] of oracle) {
            assert.equal(map.get(keyOf(id)), value, `遗漏 id=${id}`);
        }
        for (const [entryKey, value] of map) {
            assert.equal(oracle.get(entryKey.id), value, `迭代到参照中不存在的 key=${entryKey.id}`);
        }
    });
});

// ---------------------------------------------------------------------------
// HashBucketMap 专属: 构造容量规整
// ---------------------------------------------------------------------------

describe("HashBucketMap 构造容量", () => {
    it("容量规整到 2 的幂, 0 / 1 等边界也能正常扩容", () => {
        for (const capacity of [0, 1, 2, 3, 5, 17, 100]) {
            const map = new HashBucketMap<Key, string>(capacity);
            for (let id = 0; id < 64; id++) map.set(key(id), `v${id}`);

            assert.equal(map.size, 64, `capacity=${capacity}`);
            for (let id = 0; id < 64; id++) {
                assert.equal(map.get(key(id)), `v${id}`, `capacity=${capacity}, id=${id}`);
            }
        }
    });
});
