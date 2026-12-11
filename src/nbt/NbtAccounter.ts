import {IllegalArgumentError, NbtSizeValidationException} from "../type/errors.ts";
import {MAX_U32} from "../utils/math/numeric.ts";

// 64 * 1024 * 1024
const DEFAULT_QUOTA: number = 67_108_864;
const DEFAULT_MAX_DEPTH: number = 512;

/**
 * NBT 读取配额。统计的是解码后在 JS 引擎中的近似常驻内存:
 * - 每个标签对象 32B, 标量再加 1/2/4/8B;
 * - 字符串: 16B 头 + 2B/UTF-16 码元;
 * - compound: 64B (对象 32 + Map 32) + 每字段 32B (Map 槽) + 键字符串;
 * - 数组: 64B 头 + 每元素 1/2/4/8B, 引用数组每元素再加 32B 槽位.
 * 同一棵 NBT 在 binary / compact binary / SNBT 下的 usage 应当一致.
 * 引擎的实际内存布局无法精确建模: 缓存/单例对象(NbtInt8, NbtEnd 等)也统一按一个
 * 标签对象计, 偏高但简单, 不单独按指针大小优化.
 */
export class NbtAccounter {
    private readonly quota: number;
    private readonly maxDepth: number;
    private usage: number = 0;
    private depth: number = 0;

    public constructor(quota: number, maxDepth: number) {
        this.quota = quota
        this.maxDepth = maxDepth;
    }

    public static of(quota: number) {
        return new NbtAccounter(quota, DEFAULT_MAX_DEPTH);
    }

    public static defaultQuota() {
        return new NbtAccounter(DEFAULT_QUOTA, DEFAULT_MAX_DEPTH);
    }

    public static maxQuota() {
        return new NbtAccounter(MAX_U32, DEFAULT_MAX_DEPTH);
    }

    public account(bytes: number) {
        if (!(bytes >= 0)) {
            throw new IllegalArgumentError(`Tried to account NBT tag with negative size: ${bytes}`);
        }

        if (this.usage + bytes > this.quota) {
            throw new NbtSizeValidationException(
                `Tried to read NBT tag that was too big; tried to allocate: ${this.usage} + ${bytes} bytes where max allowed: ${this.quota}`
            );
        }

        this.usage += bytes;
    }

    public accountPer(perEntry: number, count: number) {
        this.account(perEntry * count);
    }

    /** Map 槽位(32) + 字符串头(16) + UTF-16 字符(2/char), 不含线上 2 字节长度前缀 */
    public accountKey(str: string) {
        this.account(48 + 2 * str.length);
    }

    public pushStack() {
        if (this.depth >= this.maxDepth) {
            throw new NbtSizeValidationException(`Tried to read NBT tag with too high complexity, depth > ${this.maxDepth}`);
        }
        this.depth++;
    }

    public popStack() {
        if (this.depth <= 0) {
            throw new NbtSizeValidationException("NBT-Accounter tried to pop stack-depth at top-level");
        }
        this.depth--;
    }

    /** use carefully */
    public resetTo(usage: number, depth: number) {
        this.usage = usage;
        this.depth = depth;
    }

    public getUsage() {
        return this.usage;
    }

    public getDepth() {
        return this.depth;
    }
}
