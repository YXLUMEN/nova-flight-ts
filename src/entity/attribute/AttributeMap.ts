import type {Holder} from "../../registry/Holder.ts";
import type {Attribute} from "./Attribute.ts";
import type {AttributeInstance, PackedAttr} from "./AttributeInstance.ts";
import type {AttributeSupplier} from "./AttributeSupplier.ts";
import type {AttributeModifier} from "../../component/type/AttributeModifier.ts";
import type {Identifier} from "../../registry/Identifier.ts";

export class AttributeMap {
    private readonly attributes: Map<Holder<Attribute>, AttributeInstance> = new Map();

    private readonly tracked: Set<AttributeInstance> = new Set();
    private readonly pendingUpdate: Set<AttributeInstance> = new Set();
    private readonly pendingSync: Set<AttributeInstance> = new Set();

    private readonly supplier: AttributeSupplier;

    public constructor(supplier: AttributeSupplier) {
        this.supplier = supplier;
        this.onAttributeModified = this.onAttributeModified.bind(this);
    }

    private onAttributeModified(instance: AttributeInstance): void {
        this.pendingUpdate.add(instance);

        if (instance.getAttribute().getValue().isTracked()) {
            this.tracked.add(instance);
            this.pendingSync.add(instance);
        }
    }

    public getTracked(): ReadonlySet<AttributeInstance> {
        return this.tracked;
    }

    public getPendingUpdate(): Set<AttributeInstance> {
        return this.pendingUpdate;
    }

    public getPendingSync(): Set<AttributeInstance> {
        return this.pendingSync;
    }

    public getInstance(attribute: Holder<Attribute>): AttributeInstance | null {
        const instance = this.attributes.get(attribute);
        if (instance) {
            return instance;
        }

        const newInstance = this.supplier.createOverride(this.onAttributeModified, attribute);
        if (newInstance) {
            this.attributes.set(attribute, newInstance);
            return newInstance;
        }
        return null;
    }

    public hasAttribute(attribute: Holder<Attribute>): boolean {
        return this.attributes.has(attribute) || this.supplier.has(attribute);
    }

    public hasModifier(attribute: Holder<Attribute>, id: Identifier): boolean {
        const instance = this.attributes.get(attribute);
        return instance !== undefined ? instance.getModifier(id) !== undefined : this.supplier.hasModifier(attribute, id);
    }

    public getValue(attribute: Holder<Attribute>): number {
        const instance = this.attributes.get(attribute);
        return instance !== undefined ? instance.getValue() : this.supplier.getValue(attribute);
    }

    public getBaseValue(attribute: Holder<Attribute>): number {
        const instance = this.attributes.get(attribute);
        return instance !== undefined ? instance.getBaseValue() : this.supplier.getBaseValue(attribute);
    }

    public getModifierValue(attribute: Holder<Attribute>, id: Identifier): number {
        const instance = this.attributes.get(attribute);
        return instance !== undefined ? instance.getModifier(id)!.amount : this.supplier.getModifierValue(attribute, id);
    }

    public addModifiers(modifiersMap: Map<Holder<Attribute>, AttributeModifier>): void {
        modifiersMap.forEach((modifier, attribute) => {
            const instance = this.getInstance(attribute);
            if (instance) {
                instance.removeModifierById(modifier.id);
                instance.addModifier(modifier);
            }
        });
    }

    public removeModifiers(modifiersMap: Map<Holder<Attribute>, AttributeModifier>): void {
        modifiersMap.forEach((modifier, attribute) => {
            const instance = this.attributes.get(attribute);
            if (instance) {
                instance.removeModifierById(modifier.id);
            }
        });
    }

    public setBaseFrom(other: AttributeMap): void {
        other.attributes.values().forEach(instance => {
            const selfInstance = this.getInstance(instance.getAttribute());
            if (selfInstance === null) return;
            selfInstance.setBaseValue(instance.getBaseValue());
        });
    }

    public iter() {
        return this.attributes.entries();
    }

    public pack(): PackedAttr[] {
        return this.attributes.values().map(v => v.pack()).toArray();
    }

    public apply(packs: PackedAttr[]): void {
        for (const pack of packs) {
            this.getInstance(pack.attribute)?.apply(pack);
        }
    }
}