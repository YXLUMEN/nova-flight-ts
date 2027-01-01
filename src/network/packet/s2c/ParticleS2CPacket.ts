import type {Payload} from "../../Payload.ts";
import {payloadType, type PayloadType} from "../../PayloadType.ts";
import type {BinaryReader} from "../../../serialization/BinaryReader.ts";
import type {BinaryWriter} from "../../../serialization/BinaryWriter.ts";
import {decodeColorToHex, decodeFromInt16, encodeColorHex, encodeToInt16,} from "../../../utils/net/net_util.ts";
import type {PacketCodec} from "../../codec/PacketCodec.ts";
import {PacketCodecs} from "../../codec/PacketCodecs.ts";
import type {ClientPlayHandler} from "../../../client/network/handler/ClientPlayHandler.ts";
import type {HexColor} from "../../../type/types.ts";

export class ParticleS2CPacket implements Payload {
    public static readonly ID: PayloadType<ParticleS2CPacket> = payloadType('particle');
    public static readonly CODEC: PacketCodec<ParticleS2CPacket> = PacketCodecs.of(this.write, this.read);

    public readonly posX: number;
    public readonly posY: number;

    private readonly offsetXInt16: number;
    private readonly offsetYInt16: number;
    private offsetXCache: number | null = null;
    private offsetYCache: number | null = null;

    public readonly speed: number
    public readonly count: number;
    public readonly life: number;

    private readonly sizeInt16: number;
    private sizeCache: number | null = null;

    private readonly colorFromInt32: number;
    private readonly colorToInt32: number;
    private color0: HexColor | null = null;
    private color1: HexColor | null = null;

    private constructor(
        posX: number, posY: number,
        offsetXInt16: number, offsetYInt16: number,
        count: number,
        speedInt16: number,
        life: number,
        size: number,
        colorFromInt32: number, colorToInt32: number
    ) {
        this.posX = posX;
        this.posY = posY;
        this.offsetXInt16 = offsetXInt16;
        this.offsetYInt16 = offsetYInt16;
        this.count = count;
        this.speed = speedInt16;

        this.life = life;
        this.sizeInt16 = size;
        this.colorFromInt32 = colorFromInt32;
        this.colorToInt32 = colorToInt32;
    }

    public static create(
        posX: number, posY: number,
        offsetX: number, offsetY: number,
        count: number,
        speed: number,
        life: number,
        size: number,
        colorFrom: HexColor, colorTo: HexColor
    ): ParticleS2CPacket {
        return new ParticleS2CPacket(
            posX,
            posY,
            encodeToInt16(offsetX),
            encodeToInt16(offsetY),
            count,
            speed,
            life,
            encodeToInt16(size),
            encodeColorHex(colorFrom),
            encodeColorHex(colorTo),
        );
    }

    private static read(reader: BinaryReader): ParticleS2CPacket {
        const posX = reader.readFloat();
        const posY = reader.readFloat();

        const offsetXInt16 = reader.readInt16();
        const offsetYInt16 = reader.readInt16();

        const count = reader.readUint8();
        const speed = reader.readFloat();

        const life = reader.readUint8();
        const size = reader.readInt16();
        const colorFromInt32 = reader.readUint32();
        const colorToInt32 = reader.readUint32();
        return new ParticleS2CPacket(posX, posY, offsetXInt16, offsetYInt16, count, speed, life, size, colorFromInt32, colorToInt32);
    }

    private static write(writer: BinaryWriter, value: ParticleS2CPacket): void {
        writer.writeFloat(value.posX);
        writer.writeFloat(value.posY);
        writer.writeInt16(value.offsetXInt16);
        writer.writeInt16(value.offsetYInt16);
        writer.writeInt8(value.count);
        writer.writeFloat(value.speed);
        writer.writeInt8(value.life);
        writer.writeInt16(value.sizeInt16);
        writer.writeUint32(value.colorFromInt32);
        writer.writeUint32(value.colorToInt32);
    }

    public type(): PayloadType<any> {
        return ParticleS2CPacket.ID;
    }

    public accept(listener: ClientPlayHandler): void {
        listener.onParticle(this);
    }

    public get offsetX(): number {
        return this.offsetXCache ??= decodeFromInt16(this.offsetXInt16);
    }

    public get offsetY(): number {
        return this.offsetYCache ??= decodeFromInt16(this.offsetYInt16);
    }

    public get size(): number {
        return this.sizeCache ??= decodeFromInt16(this.sizeInt16);
    }

    public get colorFrom(): HexColor {
        return this.color0 ??= decodeColorToHex(this.colorFromInt32);
    }

    public get colorTo(): HexColor {
        return this.color1 ??= decodeColorToHex(this.colorToInt32);
    }
}