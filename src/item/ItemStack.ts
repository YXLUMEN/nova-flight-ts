import type {Item} from "./Item.ts";
import type {Entity} from "../entity/Entity.ts";
import type {RegistryEntry} from "../registry/tag/RegistryEntry.ts";
import type {TagKey} from "../registry/tag/TagKey.ts";
import type {World} from "../world/World.ts";
import type {PlayerEntity} from "../entity/player/PlayerEntity.ts";
import type {DataComponentType} from "../component/DataComponentType.ts";
import type {LivingEntity} from "../entity/LivingEntity.ts";
import type {Consumer, Supplier} from "../type/types.ts";
import type {ComponentChanges} from "../component/ComponentChanges.ts";
import type {Random} from "../utils/math/random/Random.ts";
import type {Upgrade} from "./upgrade/Upgrade.ts";
import {clamp} from "../utils/math/math.ts";
import {Items} from "./Items.ts";
import {SimpleComponentMap} from "../component/SimpleComponentMap.ts";
import {DataComponents} from "../component/DataComponents.ts";
import {PatchComponentMap} from "../component/PatchComponentMap.ts";
import {UpgradeUtil} from "./upgrade/UpgradeUtil.ts";

export class ItemStack {
    // @ts-ignore
    public static readonly EMPTY = new ItemStack(null, 0, SimpleComponentMap.EMPTY);

    private readonly item: Item | null;
    private readonly components: PatchComponentMap;

    private count: number;
    private holder: Entity | null = null;
    private random: Random | null = null;

    public constructor(item: Item, count: number = 1, components: PatchComponentMap | ComponentChanges | null = null) {
        this.item = item;
        if (!components) {
            this.components = new PatchComponentMap(item.getComponents());
        } else if (components instanceof Map) {
            this.components = PatchComponentMap.create(item.getComponents(), components);
        } else {
            this.components = components;
        }
        this.count = count;
    }

    public static areItemsAndComponentsEqual(stack: ItemStack, other: ItemStack): boolean {
        if (!stack.isOf(other.getItem())) {
            return false;
        }
        return stack.isEmpty() && other.isEmpty() ? true : stack.components.equals(other.components);
    }

    public isEmpty(): boolean {
        return this === ItemStack.EMPTY || this.item === Items.AIR || this.count <= 0;
    }

    public split(amount: number): ItemStack {
        const i = Math.min(amount, this.getCount());
        const itemStack = this.copyWithCount(i);
        this.decrement(i);
        return itemStack;
    }

    public getItem(): Item {
        return this.isEmpty() ? Items.AIR : this.item!;
    }

    public getComponents(): PatchComponentMap {
        return this.components;
    }

    public getRandom(world: World) {
        return this.random ??= world.randoms.item.split();
    }

    public has(type: DataComponentType<any>): boolean {
        return this.components.has(type);
    }

    public set<T>(type: DataComponentType<T>, value: T | null): void {
        this.components.set(type, value);
    }

    public get<T>(type: DataComponentType<T>): T | null {
        return this.components.get(type);
    }

    public getOr<T>(type: DataComponentType<T>, fallback: T): T {
        return this.components.getOr(type, fallback);
    }

    public getOrElse<T>(type: DataComponentType<T>, supplier: Supplier<T>): T {
        const data = this.components.get(type);
        return data === null ? supplier() : data;
    }

    public remove<T>(type: DataComponentType<T>): void {
        this.components.remove(type);
    }

    public removeChange<T>(type: DataComponentType<T>): boolean {
        return this.components.removeChange(type);
    }

    public applyUnvalidatedChanges(changes: ComponentChanges): void {
        this.components.applyChanges(changes);
    }

    public upgrade(upgrade: RegistryEntry<Upgrade>, level: number) {
        UpgradeUtil.update(this, m => m.set(upgrade, level));
    }

    public getRegistryEntry(): RegistryEntry<Item> {
        return this.getItem().getRegistryEntry();
    }

    public isIn(tag: TagKey<Item>): boolean {
        return this.getItem().getRegistryEntry().isIn(tag);
    }

    public isOf(item: Item): boolean {
        return this.getItem() === item;
    }

    public contains<T>(type: DataComponentType<T>): boolean {
        return this.getComponents().contains(type);
    }

    public rightClick(world: World, user: PlayerEntity) {
        this.getItem().onUseTick(world, user);
    }

    public leftClick(world: World, user: PlayerEntity) {
        this.getItem().leftClick(world, user);
    }

    public onRemove(user: LivingEntity): void {
        this.getItem().onRemove(this, user);
    }

    public isAvailable(): boolean {
        return this.getOr(DataComponents.ITEM_AVAILABLE, true);
    }

    public setAvailable(value: boolean): void {
        this.set(DataComponents.ITEM_AVAILABLE, value);
    }

    public isDamageable(): boolean {
        return this.has(DataComponents.MAX_DURABILITY) && !this.has(DataComponents.UNBREAKABLE) && this.has(DataComponents.DURABILITY);
    }

    public isDamaged(): boolean {
        return this.isDamageable() && this.getDurability() !== this.getMaxDurability();
    }

    public getDamage(): number {
        return this.getMaxDurability() - this.getDurability();
    }

    public setDamage(value: number): void {
        this.setDurability(this.getMaxDurability() - value);
    }

    public getDurability(): number {
        return clamp(this.components.getOr(DataComponents.DURABILITY, 0), 0, this.getMaxDurability());
    }

    public setDurability(value: number) {
        if (!this.isDamageable()) return;
        this.components.set(DataComponents.DURABILITY, clamp(value, 0, this.getMaxDurability()));
    }

    public getMaxDurability(): number {
        return this.components.getOr(DataComponents.MAX_DURABILITY, 0);
    }

    public damage(amount: number, breakCallback?: Consumer<Item>): void {
        if (!this.isDamageable() || amount <= 0) return;

        const remain = this.getDurability() - amount;
        this.setDurability(remain);
        if (remain === 0) {
            this.decrement(1);
            if (breakCallback) breakCallback(this.getItem());
        }
    }

    public postHit(target: LivingEntity, attacker: LivingEntity): boolean {
        return this.getItem().postHit(this, target, attacker);
    }

    public copy(): ItemStack {
        return this.isEmpty() ?
            ItemStack.EMPTY :
            new ItemStack(this.getItem(), this.count, this.components.copy());
    }

    public copyWithCount(count: number): ItemStack {
        if (this.isEmpty()) {
            return ItemStack.EMPTY;
        } else {
            const itemStack = this.copy();
            itemStack.setCount(count);
            return itemStack;
        }
    }

    public toString(): string {
        return `${this.getCount()} ${this.getItem()}`;
    }

    public inventoryTick(world: World, entity: Entity, slot: number, selected: boolean): void {
        // if (world instanceof ServerWorld) {
        //     this.getItem().inventoryTick(this, world, entity, slot, selected);
        // }
        // TODO 仅服务端更新
        // @ts-ignore
        this.getItem().inventoryTick(this, world, entity, slot, selected);
    }

    public setHolder(holder: Entity | null): void {
        if (!this.isEmpty()) {
            this.holder = holder;
        }
    }

    public getHolder(): Entity | null {
        return !this.isEmpty() ? this.holder : null;
    }

    public getCount(): number {
        return this.isEmpty() ? 0 : this.count;
    }

    public setCount(count: number) {
        this.count = count;
    }

    public getMaxCount(): number {
        return this.components.getOr(DataComponents.MAX_STACK_SIZE, 1);
    }

    public isStackable(): boolean {
        return this.getMaxCount() > 1 && (!this.isDamageable() || !this.isDamaged());
    }

    public increment(amount: number) {
        this.setCount(this.getCount() + amount);
    }

    public decrement(amount: number): void {
        this.increment(-amount);
    }
}