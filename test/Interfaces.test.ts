import {assert, describe, it} from "vitest";

import {brandClass, createInterface, interfaces} from "../src/utils/interfaces.ts";

interface Alpha {
    alpha: number;
}

const Alpha = createInterface<Alpha>("Alpha");
const isAlpha = Alpha.is;

interface Beta {
    beta: string;
}

const Beta = createInterface<Beta>("Beta");
const isBeta = Beta.is;

interface Gamma {
    gamma: boolean;
}

const Gamma = createInterface<Gamma>("Gamma");

// 测试用与 @interfaces 等价的显式调用验证运行时行为
class Combined implements Alpha, Beta {
    public alpha = 1;
    public beta = "b";
}

interfaces(Alpha, Beta)(Combined);

function readAlphaWithGuard(value: unknown): number {
    return isAlpha(value) ? value.alpha : -1;
}

function readAlphaWithInstanceof(value: unknown): number {
    return value instanceof Alpha ? value.alpha : -1;
}

describe("interfaces - brand 与装饰器", () => {
    it("装饰器把 marker 挂到 prototype, 实例通过继承命中", () => {
        const instance = new Combined();
        const proto = Object.getPrototypeOf(instance) as object;

        assert.equal(Alpha.marker in instance, true);
        assert.equal(Beta.marker in instance, true);
        assert.equal(Gamma.marker in instance, false);

        assert.equal(Object.hasOwn(instance, Alpha.marker), false);
        assert.equal(Object.hasOwn(proto, Alpha.marker), true);
        assert.equal(Object.getOwnPropertySymbols(instance).includes(Alpha.marker), false);
        assert.equal(Object.getOwnPropertySymbols(proto).includes(Alpha.marker), true);
    });

    it("isXxx 检查 marker, 不检查结构", () => {
        const instance = new Combined();

        assert.equal(isAlpha(instance), true);
        assert.equal(isBeta(instance), true);
        assert.equal(isBeta(new Combined()), true);

        // 结构相同但没有被装饰器打标, 不算实现接口
        assert.equal(isAlpha({alpha: 1}), false);

        assert.equal(isAlpha(null), false);
        assert.equal(isAlpha(undefined), false);
        assert.equal(isAlpha(1), false);
        assert.equal(isAlpha("alpha"), false);
    });

    it("instanceof 与 isXxx 共用同一个 marker", () => {
        const instance = new Combined();

        assert.equal(instance instanceof Alpha, true);
        assert.equal(instance instanceof Beta, true);
        assert.equal(instance instanceof Gamma, false);

        assert.equal(readAlphaWithGuard(instance), 1);
        assert.equal(readAlphaWithInstanceof(instance), 1);
    });

    it("未装饰的类即使 implements 也不命中", () => {
        class Plain implements Alpha {
            public alpha = 1;
        }

        const plain = new Plain();
        assert.equal(isAlpha(plain), false);
        assert.equal(plain instanceof Alpha, false);
    });

    it("子类继承父类的 marker", () => {
        class Child extends Combined {
            public child = true;
        }

        const child = new Child();
        const childProto = Object.getPrototypeOf(child) as object;

        assert.equal(isAlpha(child), true);
        assert.equal(child instanceof Alpha, true);
        assert.equal(Object.hasOwn(childProto, Alpha.marker), false, "marker 来自父类原型");
    });

    it("手动调用装饰器函数也可以", () => {
        class Manual implements Alpha {
            public alpha = 2;
        }

        interfaces(Alpha)(Manual);

        const manual = new Manual();
        assert.equal(isAlpha(manual), true);
        assert.equal(manual instanceof Alpha, true);
    });

    it("brandClass / static block 也可以完成启动期打标", () => {
        class ViaBrandClass implements Alpha {
            public alpha = 3;
        }

        brandClass(ViaBrandClass, Alpha);
        assert.equal(isAlpha(new ViaBrandClass()), true);

        class ViaStaticBlock implements Alpha {
            public alpha = 4;

            static {
                brandClass(this, Alpha);
            }
        }

        assert.equal(isAlpha(new ViaStaticBlock()), true);
    });
});

describe("interfaces - marker 不可变", () => {
    it("descriptor 是 writable: false / enumerable: false / configurable: false", () => {
        const instance = new Combined();
        const proto = Object.getPrototypeOf(instance) as object;
        const descriptor = Object.getOwnPropertyDescriptor(proto, Alpha.marker);

        assert.ok(descriptor);
        assert.equal(descriptor!.value, true);
        assert.equal(descriptor!.writable, false);
        assert.equal(descriptor!.enumerable, false);
        assert.equal(descriptor!.configurable, false);
    });

    it("token 本身被冻结, 但原型不是 deep freeze", () => {
        assert.equal(Object.isFrozen(Alpha), true);
        assert.equal(Object.isFrozen(Alpha.marker), true);
        assert.equal(Object.isFrozen(Alpha.prototype), false);
        assert.equal(Object.isFrozen(Alpha.is), false);

        assert.throws(() => {
            (Alpha as any).extra = 1;
        }, TypeError);
    });

    it('token 调用或构造抛错', () => {
        // @ts-expect-error
        assert.throws(() => Alpha(), TypeError);
        // @ts-expect-error
        assert.throws(() => new Alpha(), TypeError);
    });

    it("不能删除、不能改值、不能重定义", () => {
        const proto = Object.getPrototypeOf(new Combined()) as object;

        assert.equal(Reflect.deleteProperty(proto, Alpha.marker), false);
        assert.throws(() => {
            (proto as any)[Alpha.marker] = false;
        }, TypeError);
        assert.throws(() => {
            Object.defineProperty(proto, Alpha.marker, {value: false});
        }, TypeError);
    });

    it("重复装饰不会改变已有 marker", () => {
        const before = Object.getOwnPropertyDescriptor(Combined.prototype, Alpha.marker);
        interfaces(Alpha, Beta)(Combined);
        const after = Object.getOwnPropertyDescriptor(Combined.prototype, Alpha.marker);

        assert.deepEqual(after, before);
    });

    it("Object.create(prototype) 也会命中, 因为 marker 在 prototype 上", () => {
        const fake = Object.create(Combined.prototype) as unknown;

        assert.equal(isAlpha(fake), true);
        assert.equal(fake instanceof Alpha, true);
    });
});
