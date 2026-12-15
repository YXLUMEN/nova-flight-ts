import {afterEach, describe, expect, it, vi} from "vitest";
import {LangManager} from "../src/i18n/LangManager.ts";
import {MAX_TRANSLATION_DEPTH, TranslatableText, type TranslatableTextArg,} from "../src/i18n/TranslatableText.ts";
import {TranslatableTextS2CPacket} from "../src/network/packet/s2c/TranslatableTextS2CPacket.ts";
import {BinaryWriter} from "../src/serialization/BinaryWriter.ts";
import {BinaryReader} from "../src/serialization/BinaryReader.ts";

vi.mock("../src/i18n/LangManager.ts", () => ({
    LangManager: {
        getText: vi.fn(),
        currentLang: vi.fn(),
    },
}));

vi.mock("../src/utils/Log.ts", () => ({
    Log: {
        info: vi.fn(),
        warn: vi.fn(),
        error: vi.fn(),
        message: vi.fn(),
    },
}));

function mockLang(entries: Record<string, string>): void {
    vi.mocked(LangManager.getText).mockImplementation(key => entries[key]);
    vi.mocked(LangManager.currentLang).mockReturnValue("test");
}

function chain(nodes: number): TranslatableText {
    let text = TranslatableText.of("leaf");
    for (let i = 1; i < nodes; i++) {
        text = new TranslatableText("wrap", [text]);
    }
    return text;
}

function serializeArg(arg: TranslatableTextArg): unknown {
    if (typeof arg === "string") return arg;
    return {
        key: arg.key,
        args: (arg.args ?? []).map(serializeArg),
    };
}

afterEach(() => {
    vi.restoreAllMocks();
});

describe("TranslatableText 嵌套翻译", () => {
    it("逐层解析嵌套参数", () => {
        mockLang({
            "msg.outer": "Player {} joined {}",
            "name": "{} [{}]",
            "role": "role {}",
            "rank": "VIP",
        });

        const text = new TranslatableText("msg.outer", [
            new TranslatableText("name", [
                "Steve",
                new TranslatableText("role", ["Admin"]),
            ]),
            TranslatableText.of("rank"),
        ]);

        expect(text.asString()).toBe("Player Steve [role Admin] joined VIP");
        expect(text.toString()).toBe("Player Steve [role Admin] joined VIP");
    });

    it("达到最大深度时允许解析, 超过时拒绝", () => {
        mockLang({
            "root": "{}",
            "wrap": "({})",
            "leaf": "leaf",
        });

        const allowed = new TranslatableText("root", [chain(MAX_TRANSLATION_DEPTH)]);
        expect(() => allowed.asString()).not.toThrow();

        const tooDeep = new TranslatableText("root", [chain(MAX_TRANSLATION_DEPTH + 1)]);
        expect(() => tooDeep.asString()).toThrow(RangeError);
    });
});

describe("TranslatableTextS2CPacket 嵌套翻译编解码", () => {
    it("保留字符串与嵌套翻译参数", () => {
        const packet = new TranslatableTextS2CPacket("chat.outer", [
            "literal",
            new TranslatableText("chat.inner", [
                "arg",
                new TranslatableText("chat.deep", []),
            ]),
        ]);

        const writer = new BinaryWriter();
        TranslatableTextS2CPacket.CODEC.encode(writer, packet);

        const reader = new BinaryReader(writer.toUint8Array());
        const decoded = TranslatableTextS2CPacket.CODEC.decode(reader);

        expect(reader.bytesRemaining()).toBe(0);
        expect(decoded.key).toBe(packet.key);
        expect(decoded.args.map(serializeArg)).toEqual(packet.args.map(serializeArg));
    });

    it("最大深度以内的嵌套翻译可以往返", () => {
        const packet = new TranslatableTextS2CPacket("root", [chain(MAX_TRANSLATION_DEPTH)]);

        const writer = new BinaryWriter();
        TranslatableTextS2CPacket.CODEC.encode(writer, packet);

        const decoded = TranslatableTextS2CPacket.CODEC.decode(new BinaryReader(writer.toUint8Array()));
        expect(decoded.args.map(serializeArg)).toEqual(packet.args.map(serializeArg));
    });

    it("编码超过最大深度的嵌套翻译时拒绝", () => {
        const packet = new TranslatableTextS2CPacket("root", [chain(MAX_TRANSLATION_DEPTH + 1)]);
        expect(() => TranslatableTextS2CPacket.CODEC.encode(new BinaryWriter(), packet)).toThrow(RangeError);
    });

    it("解码超过最大深度的嵌套翻译时拒绝", () => {
        const writer = new BinaryWriter();
        writer.writeString("root");
        writer.writeVarUint(1);
        for (let i = 0; i < MAX_TRANSLATION_DEPTH; i++) {
            writer.writeBoolean(true);
            writer.writeString("wrap");
            writer.writeVarUint(1);
        }
        writer.writeBoolean(true);
        writer.writeString("leaf");
        writer.writeVarUint(0);

        const reader = new BinaryReader(writer.toUint8Array());
        expect(() => TranslatableTextS2CPacket.CODEC.decode(reader)).toThrow(RangeError);
    });
});
