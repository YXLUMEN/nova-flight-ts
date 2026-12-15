import type {DamageSource} from "../../entity/damage/DamageSource.ts";
import {randInt} from "../../utils/math/math.ts";
import {DamageTypes} from "../../entity/damage/DamageTypes.ts";
import {TranslatableTextS2CPacket} from "../../network/packet/s2c/TranslatableTextS2CPacket.ts";
import {TranslatableText} from "../../i18n/TranslatableText.ts";
import type {ServerPlayerEntity} from "./ServerPlayerEntity.ts";
import type {Entity} from "../../entity/Entity.ts";

export class PlayerDeathMessage {
    public static choose(damageSource: DamageSource, name: string) {
        const attacker = damageSource.getAttacker();
        if (attacker && Math.random() > 0.5) {
            return this.attacker(damageSource, attacker, name);
        }

        if (damageSource.isOf(DamageTypes.EXPLOSION)) {
            return new TranslatableTextS2CPacket(`player.death.explode_${randInt(0, 3)}`, [name]);
        }

        return new TranslatableTextS2CPacket(`player.death_${randInt(0, 7)}`, [name]);
    }

    private static attacker(damageSource: DamageSource, attacker: Entity, name: string) {
        const key = attacker.isPlayer() ?
            (attacker as ServerPlayerEntity).profile().name :
            TranslatableText.of(attacker.getType().translateKey());

        if (damageSource.isOf(DamageTypes.EXPLOSION)) {
            return new TranslatableTextS2CPacket(
                'player.kill_by.explode_0',
                [name, key]
            );
        }

        return new TranslatableTextS2CPacket(
            `player.kill_by.general_${randInt(0, 2)}`,
            [name, key]
        );
    }
}