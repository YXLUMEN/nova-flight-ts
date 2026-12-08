import type {VisualEffect} from "./VisualEffect.ts";
import {VisualEffectType} from "./VisualEffectType.ts";
import {Registries} from "../registry/Registries.ts";
import {Identifier} from "../registry/Identifier.ts";
import {Registry} from "../registry/Registry.ts";
import {EdgeGlowEffect} from "./EdgeGlowEffect.ts";
import {EMPBurst} from "./EMPBurst.ts";
import {LaserBeamEffect} from "./LaserBeamEffect.ts";
import {RadialRing} from "./RadialRing.ts";
import {ScreenFlash} from "./ScreenFlash.ts";
import {WindowOverlay} from "./WindowOverlay.ts";
import {ArcEffect} from "./ArcEffect.ts";
import {PacketCodecs} from "../network/codec/PacketCodecs.ts";
import {FancyLaserEffect} from "./FancyLaserEffect.ts";
import {TeleportEffect} from "./TeleportEffect.ts";
import {FancyEmpBurst} from "./FancyEmpBurst.ts";

export class VisualEffectTypes {
    public static readonly NONE: VisualEffectType<any> = VisualEffectType.create(PacketCodecs.NEVER);

    public static EDGE_GLOW: VisualEffectType<EdgeGlowEffect>;
    public static EMP_BURST: VisualEffectType<EMPBurst>;
    public static FANCY_EMP_BURST: VisualEffectType<FancyEmpBurst>;
    public static LASER_BEAM: VisualEffectType<LaserBeamEffect>;
    public static RADIAL_RING: VisualEffectType<RadialRing>;
    public static SCREEN_FLASH: VisualEffectType<ScreenFlash>;
    public static WINDOW_OVERLAY: VisualEffectType<WindowOverlay>;
    public static ARC: VisualEffectType<ArcEffect>;
    public static FANCY_LASER: VisualEffectType<FancyLaserEffect>;
    public static TELEPORT: VisualEffectType<TeleportEffect>;

    public static init() {
        this.EDGE_GLOW = this.registry('edge_glow', VisualEffectType.create(EdgeGlowEffect.PACKET_CODEC));
        this.EMP_BURST = this.registry('emp_burst', VisualEffectType.create(EMPBurst.PACKET_CODEC));
        this.FANCY_EMP_BURST = this.registry('fancy_emp_burst', VisualEffectType.create(FancyEmpBurst.PACKET_CODEC));
        this.LASER_BEAM = this.registry('laser_beam', VisualEffectType.create(LaserBeamEffect.PACKET_CODEC));
        this.RADIAL_RING = this.registry('radial_ring', VisualEffectType.create(RadialRing.PACKET_CODEC));
        this.SCREEN_FLASH = this.registry('screen_flight', VisualEffectType.create(ScreenFlash.PACKET_CODEC));
        this.WINDOW_OVERLAY = this.registry('window_overlay', VisualEffectType.create(WindowOverlay.PACKET_CODEC));
        this.ARC = this.registry('arc', VisualEffectType.create(ArcEffect.PACKET_CODEC));
        this.FANCY_LASER = this.registry('fancy_laser', VisualEffectType.create(FancyLaserEffect.PACKET_CODEC));
        this.TELEPORT = this.registry('teleport', VisualEffectType.create(TeleportEffect.PACKET_CODEC));
        Object.freeze(this);
    }

    private static registry<T extends VisualEffect>(id: string, effect: VisualEffectType<T>): VisualEffectType<T> {
        return Registry.registerReferenceById(
            Registries.VISUAL_EFFECT_TYPE,
            Identifier.ofVanilla(id),
            effect
        ).getValue();
    }
}