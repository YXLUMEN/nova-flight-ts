import type {DamageSource} from "../../entity/damage/DamageSource.ts";
import {randInt} from "../../utils/math/math.ts";
import {DamageTypes} from "../../entity/damage/DamageTypes.ts";
import {TranslatableTextS2CPacket} from "../../network/packet/s2c/TranslatableTextS2CPacket.ts";

export class PlayerDeathMessage {
    public static choose(damageSource: DamageSource, name: string) {
        if (damageSource.isOf(DamageTypes.EXPLOSION)) {
            return new TranslatableTextS2CPacket('player.death.explode', [name]);
        }
        return new TranslatableTextS2CPacket(
            `player.death_${randInt(0, 6)}`, [name]);
    }
}