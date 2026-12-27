import type {Holder} from "../../registry/Holder.ts";
import type {RecordManager} from "../../database/data/RecordManager.ts";
import {isServer} from "../../configs/RuntimeConfig.ts";
import {Registry} from "../../registry/Registry.ts";
import {Registries} from "../../registry/Registries.ts";
import {Identifier} from "../../registry/Identifier.ts";
import {Tech} from "./Tech.ts";
import {TechResolver} from "./TechResolver.ts";
import {ClientTechResolver} from "../../client/tech/ClientTechResolver.ts";

export class Techs {
    public static COILGUNS: Holder<Tech>;
    public static RAILGUNS: Holder<Tech>;
    public static KINETIC_ARTILLERY: Holder<Tech>;

    public static AUTOCANNON: Holder<Tech>;
    public static STORM_FIRE: Holder<Tech>;
    public static CIWS: Holder<Tech>;

    // 爆炸类
    public static EXPLOSIVE: Holder<Tech>;

    public static CANNON90: Holder<Tech>;
    public static ARTILLERY125: Holder<Tech>;

    public static MISSILE: Holder<Tech>;
    public static HONEYCOMB_MISSILE: Holder<Tech>;
    public static SPACE_TORPEDOES: Holder<Tech>;

    // 能量类
    public static LASER: Holder<Tech>;
    public static GAMMA_LASERS: Holder<Tech>;
    public static PHASE_LASERS: Holder<Tech>;

    // 重型武器
    public static HEAVY_WEAPON: Holder<Tech>;

    public static ROCKET_LAUNCHER: Holder<Tech>;
    public static RANDOM_ROCKET: Holder<Tech>;

    public static CLOUD_LIGHTNING: Holder<Tech>;
    public static ARC_EMITTER: Holder<Tech>;
    public static FOCUSED_ARC_EMITTER: Holder<Tech>;

    public static PARTICLE_LANCE: Holder<Tech>;
    public static TACHYON_LANCE: Holder<Tech>;
    public static PERDITION_BEAM: Holder<Tech>;

    // 炮艇专精
    public static GUNBOAT_FOCUS: Holder<Tech>;

    public static HD_BULLET: Holder<Tech>;
    public static PARALLEL_LOADER: Holder<Tech>;
    public static ANTIMATTER_WARHEAD: Holder<Tech>;

    public static HV_WARHEAD: Holder<Tech>;
    public static HD_EXPLOSIVES: Holder<Tech>;
    public static SERIAL_WARHEAD: Holder<Tech>;
    public static FUSION_BOMB: Holder<Tech>;

    // 能源专精
    public static ENERGY_FORCE: Holder<Tech>;

    public static ELECTRICAL_SURGES: Holder<Tech>;
    public static AD_CAPACITANCE: Holder<Tech>;
    public static ELE_OSCILLATION: Holder<Tech>;
    public static QUICK_CHARGE: Holder<Tech>;
    public static ELE_SHIELD: Holder<Tech>;
    public static DEFLECTOR: Holder<Tech>;

    public static HIGH_EFFICIENCY_COOLANT: Holder<Tech>;
    public static HARMONIC_ANALYSIS: Holder<Tech>;
    public static HIGH_TEMPERATURE_ALLOY: Holder<Tech>;
    public static ENERGY_RECOVERY: Holder<Tech>;

    public static CORONA_DISCHARGE: Holder<Tech>;
    public static STATIC_ELECTRICITY: Holder<Tech>;
    public static ELECTRIC_CHARGE: Holder<Tech>;

    public static VOID_ENGIN: Holder<Tech>;
    public static VOID_DISTURBANCE: Holder<Tech>;
    public static SPACE_TEAR: Holder<Tech>;
    public static VOID_DWELLER: Holder<Tech>;
    public static VOID_ENERGY_EXTRACTION: Holder<Tech>;
    public static VOID_LEAP: Holder<Tech>;

    public static SHIP_OPT: Holder<Tech>;
    public static EMERGENCY_REPAIR: Holder<Tech>;
    public static DECOY_RELEASER: Holder<Tech>;
    public static ION_DISRUPTOR: Holder<Tech>;

    public static NANOTECHNOLOGY: Holder<Tech>;
    public static NANO_MENDING: Holder<Tech>;
    public static ARMOR_EROSION: Holder<Tech>;
    public static GRAY: Holder<Tech>;

    public static STEERING_GEAR: Holder<Tech>;
    public static BALLISTIC_CALCULATOR: Holder<Tech>;
    public static FIRE_CONTROL_COMPUTER: Holder<Tech>;
    public static INSTANT_RESPONSE: Holder<Tech>;
    public static EMERGENCY_WARP: Holder<Tech>;

    public static SENTINEL_POINT_DEFENSE: Holder<Tech>;
    public static BARRIER_POINT_DEFENSE: Holder<Tech>;
    public static GUARDIAN_POINT_DEFENSE: Holder<Tech>;
    public static FLAK_BATTERY: Holder<Tech>;
    public static FLAK_CANNONS: Holder<Tech>;
    public static FLAK_ARTILLERY: Holder<Tech>;
    public static AGGRESSIVE_ALGORITHMS: Holder<Tech>;

    public static async init(record: RecordManager): Promise<void> {
        let resolver: TechResolver;
        if (isServer) {
            resolver = new TechResolver();
        } else {
            resolver = new ClientTechResolver('tech-shell');
        }

        await resolver.load(record);
        const parsed = resolver.normalize();
        const fromJson = (name: string) => {
            return this.register(name, parsed.get(name)!.build());
        }

        this.ENERGY_FORCE = fromJson('energy_focus');
        this.ELECTRICAL_SURGES = fromJson('electrical_energy_surges');
        this.AD_CAPACITANCE = fromJson('ad_capacitance');
        this.ELE_OSCILLATION = fromJson('ele_oscillation');
        this.QUICK_CHARGE = fromJson('quick_charge');
        this.ELE_SHIELD = fromJson('ele_shield');
        this.DEFLECTOR = fromJson('deflector');
        this.LASER = fromJson('laser');
        this.HIGH_EFFICIENCY_COOLANT = fromJson('high_efficiency_coolant');
        this.HARMONIC_ANALYSIS = fromJson('harmonic_analysis');
        this.HIGH_TEMPERATURE_ALLOY = fromJson('high_temperature_alloy');
        this.ENERGY_RECOVERY = fromJson('energy_recovery');
        this.GUNBOAT_FOCUS = fromJson('gunboat_focus');
        this.CIWS = fromJson('ciws');
        this.STORM_FIRE = fromJson('storm_fire');
        this.HD_BULLET = fromJson('hd_bullet');
        this.PARALLEL_LOADER = fromJson('parallel_loader');
        this.ANTIMATTER_WARHEAD = fromJson('antimatter_warhead');
        this.CANNON90 = fromJson('cannon90');
        this.ARTILLERY125 = fromJson('artillery125');
        this.FUSION_BOMB = fromJson('fusion_bomb');
        this.HV_WARHEAD = fromJson('hv_warhead');
        this.HD_EXPLOSIVES = fromJson('hd_explosives');
        this.SERIAL_WARHEAD = fromJson('serial_warhead');
        this.HEAVY_WEAPON = fromJson('heavy_weapon');
        this.ROCKET_LAUNCHER = fromJson('rocket_launcher');
        this.RANDOM_ROCKET = fromJson('random_rocket');
        this.VOID_ENGIN = fromJson('void_engin');
        this.VOID_DISTURBANCE = fromJson('void_disturbance');
        this.SPACE_TEAR = fromJson('space_tear');
        this.VOID_DWELLER = fromJson('void_dweller');
        this.VOID_ENERGY_EXTRACTION = fromJson('void_energy_extraction');
        this.VOID_LEAP = fromJson('void_leap');
        this.SHIP_OPT = fromJson('ship_opt');
        this.EMERGENCY_REPAIR = fromJson('emergency_repair');
        this.DECOY_RELEASER = fromJson('decoy_releaser');
        this.ARMOR_EROSION = fromJson('armor_erosion');
        this.GRAY = fromJson('gray');
        this.MISSILE = fromJson('missile');
        this.HONEYCOMB_MISSILE = fromJson('honeycomb_missile');
        this.STEERING_GEAR = fromJson('steering_gear');
        this.FIRE_CONTROL_COMPUTER = fromJson('fire_control_computer');
        this.INSTANT_RESPONSE = fromJson('pointer_following');
        this.EMERGENCY_WARP = fromJson('emergency_warp');
        this.NANOTECHNOLOGY = fromJson('nanotechnology');
        this.NANO_MENDING = fromJson('nano_mending');
        this.CLOUD_LIGHTNING = fromJson('cloud_lightning');
        this.ARC_EMITTER = fromJson('arc_emitter');
        this.FOCUSED_ARC_EMITTER = fromJson('focused_arc_emitter');
        this.SENTINEL_POINT_DEFENSE = fromJson('sentinel_point_defense');
        this.BARRIER_POINT_DEFENSE = fromJson('barrier_point_defense');
        this.GUARDIAN_POINT_DEFENSE = fromJson('guardian_point_defense');
        this.FLAK_BATTERY = fromJson('flak_battery');
        this.FLAK_CANNONS = fromJson('flak_cannons');
        this.FLAK_ARTILLERY = fromJson('flak_artillery');
        this.COILGUNS = fromJson('coilguns');
        this.RAILGUNS = fromJson('railguns');
        this.KINETIC_ARTILLERY = fromJson('kinetic_artillery');
        this.AUTOCANNON = fromJson('autocannon');
        this.EXPLOSIVE = fromJson('explosive');
        this.SPACE_TORPEDOES = fromJson('space_torpedoes');
        this.GAMMA_LASERS = fromJson('gamma_lasers');
        this.PHASE_LASERS = fromJson('phase_lasers');
        this.PARTICLE_LANCE = fromJson('particle_lance');
        this.TACHYON_LANCE = fromJson('tachyon_lance');
        this.BALLISTIC_CALCULATOR = fromJson('ballistic_calculator');
        this.PERDITION_BEAM = fromJson('perdition_beam');
        this.CORONA_DISCHARGE = fromJson('corona_discharge');
        this.STATIC_ELECTRICITY = fromJson('static_electricity');
        this.ELECTRIC_CHARGE = fromJson('electric_charge');
        this.ION_DISRUPTOR = fromJson('ion_disruptor');
        this.AGGRESSIVE_ALGORITHMS = fromJson('aggressive_algorithms');

        Registries.TECH.iterEntries().forEach(entry => entry.getValue().complete());
        Object.freeze(this);
    }

    private static register(name: string, tech: Tech): Holder<Tech> {
        return Registry.registerReferenceById(Registries.TECH, Identifier.ofVanilla(name), tech);
    }
}