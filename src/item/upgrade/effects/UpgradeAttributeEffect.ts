import type {Holder} from "../../../registry/Holder.ts";
import type {Codec} from "../../../serialization/Codec.ts";
import type {ItemStack} from "../../ItemStack.ts";
import type {LivingEntity} from "../../../entity/LivingEntity.ts";
import {AttributeModifier, isOperation, type Operation} from "../../../component/type/AttributeModifier.ts";
import {Attribute} from "../../../entity/attribute/Attribute.ts";
import {Identifier} from "../../../registry/Identifier.ts";
import {Codecs} from "../../../serialization/Codecs.ts";

export class UpgradeAttributeEffect {
    public static readonly CODEC: Codec<UpgradeAttributeEffect> = Codecs.group<UpgradeAttributeEffect>()
        .field(Codecs.field('id', Identifier.CODEC).for(val => val.id))
        .field(Codecs.field('attribute', Attribute.CODEC).for(val => val.attribute))
        .field(Codecs.field('amount', Codecs.FINITE_NUMER).for(val => val.amount))
        .field(Codecs.field('operation', Codecs.filter(Codecs.INT8, isOperation)).for(val => val.operation))
        .apply(UpgradeAttributeEffect.new)

    public constructor(
        public readonly id: Identifier,
        public readonly attribute: Holder<Attribute>,
        public readonly amount: number,
        public readonly operation: Operation,
    ) {
    }

    public static new(
        id: Identifier,
        attribute: Holder<Attribute>,
        amount: number,
        operation: Operation,
    ) {
        return new UpgradeAttributeEffect(id, attribute, amount, operation);
    }

    public activate(level: number, stack: ItemStack, entity: LivingEntity) {
        const instance = entity.getAttributeInstance(this.attribute);
        if (!instance) return;

        instance.removeModifierById(this.id);
        instance.addModifier(this.makeModifier(level, stack));
    }

    public deactivate(entity: LivingEntity) {
        entity.getAttributeInstance(this.attribute)?.removeModifierById(this.id);
    }

    private makeModifier(level: number, _stack: ItemStack) {
        // TODO 等级
        return new AttributeModifier(this.id, this.amount * level, this.operation);
    }
}