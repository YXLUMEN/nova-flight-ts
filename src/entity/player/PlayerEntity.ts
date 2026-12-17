import type {DamageSource} from "../damage/DamageSource.ts";
import type {Item} from "../../item/Item.ts";
import type {NbtCompound} from "../../nbt/element/NbtCompound.ts";
import type {TechTree} from "../../world/tech/TechTree.ts";
import type {Constructor} from "../../type/types.ts";
import type {MutVec2} from "../../utils/math/MutVec2.ts";
import type {ServerWorld} from "../../server/ServerWorld.ts";
import type {EntityType} from "../EntityType.ts";
import {isClient} from "../../configs/RuntimeConfig.ts";
import {World} from "../../world/World.ts";
import {LivingEntity} from "../LivingEntity.ts";
import {BaseWeapon} from "../../item/weapon/BaseWeapon/BaseWeapon.ts";
import {EntityAttributes} from "../attribute/EntityAttributes.ts";
import {SoundEvents} from "../../sound/SoundEvents.ts";
import {ItemStack} from "../../item/ItemStack.ts";
import {Items} from "../../item/Items.ts";
import {DataTracker, type DataTrackerBuilder} from "../data/DataTracker.ts";
import {TrackedDataHandlerRegistry} from "../data/TrackedDataHandlerRegistry.ts";
import {ItemCooldownManager} from "../../item/ItemCooldownManager.ts";
import {Techs} from "../../world/tech/Techs.ts";
import {Weapon} from "../../item/weapon/Weapon.ts";
import {BlockCollision} from "../../world/collision/BlockCollision.ts";
import {UniqueInventory} from "./UniqueInventory.ts";
import {PlayerDead} from "../../event/events/entity/PlayerDead.ts";
import {EntityDamageS2CPacket} from "../../network/packet/s2c/EntityDamageS2CPacket.ts";
import {DamageTypeTags} from "../../registry/tag/DamageTypeTags.ts";
import {PlayerDamage} from "../../event/events/entity/PlayerDamage.ts";
import {ParticleEffects} from "../../effect/particle/ParticleEffects.ts";

export abstract class PlayerEntity extends LivingEntity {
    private static readonly SHIELD_AMOUNT = DataTracker.registerData(Object(PlayerEntity), TrackedDataHandlerRegistry.FLOAT);
    private static readonly SCORE = DataTracker.registerData(Object(PlayerEntity), TrackedDataHandlerRegistry.VAR_UINT);

    public readonly cooldownManager: ItemCooldownManager;
    private readonly inventory: UniqueInventory;
    protected techTree: TechTree | null = null;

    public wasFiring: boolean = false;
    public invulnerableTime = 0;

    private isDev = false;
    private usedDev = false;

    protected constructor(type: EntityType<LivingEntity>, world: World, itemCooldownManager: Constructor<ItemCooldownManager>) {
        super(type, world);

        this.setMovementSpeed(2);
        this.setYaw(-1.57079);
        this.setPosition(World.MAP_WIDTH / 2, World.MAP_HEIGHT - 100);

        this.inventory = new UniqueInventory(this);
        this.cooldownManager = new itemCooldownManager();
    }

    public override createLivingAttributes() {
        return super.createLivingAttributes()
            .addWithBaseValue(EntityAttributes.GENERIC_MAX_HEALTH, 20);
    }

    protected override defineSyncedData(builder: DataTrackerBuilder) {
        super.defineSyncedData(builder);
        builder.define(PlayerEntity.SHIELD_AMOUNT, 0);
        builder.define(PlayerEntity.SCORE, 0);
    }

    public override tick() {
        super.tick();
        this.cooldownManager.tick();
    }

    public override aiStep() {
        this.inventoryTick();
        super.aiStep();

        this.move(this.velocityRef);
        this.clampPosition();
    }

    protected override adjustBlockCollision(movement: MutVec2): MutVec2 {
        const map = this.getWorld().getMap();
        const bounds = this.getBoundingBox();

        if (map.intersectsBox(bounds)) {
            const eject = BlockCollision.findEjectionVector(map, this.positionRef, bounds, 4);
            if (eject) return movement.set(eject.x, eject.y);
            return movement.multiply(0.5);
        }

        return BlockCollision.separatingCollision(map, bounds, movement);
    }

    public override getShieldAmount(): number {
        return this.dataTracker.get(PlayerEntity.SHIELD_AMOUNT);
    }

    protected override setShieldAmountUnclamped(amount: number) {
        this.dataTracker.set(PlayerEntity.SHIELD_AMOUNT, amount);
    }

    public override takeDamage(damageSource: DamageSource, damage: number): boolean {
        if (this.isInvulnerableTo(damageSource)) return false;
        if (isClient) return false;
        if (this.isDead()) return false;

        if (this.invulnerableTime > 0) return false;
        this.invulnerableTime = 10;

        const world = this.getWorld() as ServerWorld;
        if (this.techTree!.isUnlocked(Techs.EMERGENCY_WARP) && this.getRandom().nextBool(0.2)) {
            world.spawnParticle(ParticleEffects.FLUSH, this.positionRef, 5);
            this.invulnerableTime = 30;
            return false;
        }

        damage = this.modifyAppliedDamage(damageSource, damage);
        let remain = damage;
        const shieldAmount = this.getShieldAmount();

        // 计算护盾
        if (shieldAmount > 0 && !damageSource.isIn(DamageTypeTags.BYPASSES_SHIELD)) {
            const hitShield = damage * damageSource.getShieldMulti();

            remain = Math.max(hitShield - shieldAmount, 0);
            const remainShield = shieldAmount - hitShield + remain;
            this.setShieldAmount(remainShield);

            let showDamage = 0;
            if (remainShield === 0) {
                world.playSound(null, SoundEvents.SHIELD_CRASH);
                world.spawnParticle(ParticleEffects.SHIELD_CRASH, this.positionRef, 16);
                showDamage = shieldAmount;
            } else if (hitShield > 0) {
                showDamage = hitShield;
            }
            world.sendPacket(EntityDamageS2CPacket.create(this.getId(), this.positionRef, showDamage, '#73c4ff'));
        }

        const event = new PlayerDamage(this, damage, remain, damageSource);
        world.events.emit(event);
        return event.isCanceled();
    }

    public override onDeath(damageSource: DamageSource) {
        const world = this.getWorld();
        const event = new PlayerDead(this);
        world.events.emit(event);
        if (event.isCanceled()) return;

        super.onDeath(damageSource);
        world.gameOver(this);
    }

    protected override onDiscard() {
        super.onDiscard();

        this.clearAttributeModifier();
        this.clearItems();
        this.techTree?.destroy();
        this.setYaw(-1.57079);
    }

    public override isPushAble(): boolean {
        return super.isPushAble() && !this.getTags().has('in_void');
    }

    private clearAttributeModifier() {
        for (const [_, instance] of this.getAttributes().iter()) {
            instance.clearModifiers();
        }
    }

    protected inventoryTick() {
        const world = this.getWorld();
        const selected = this.inventory.getSelectedSlot();

        for (let i = 0; i < this.inventory.tickSlotsLen(); i++) {
            const stack = this.inventory.getItem(i);
            if (stack.isEmpty()) continue;
            stack.inventoryTick(world, this, i, i === selected);
        }
    }

    public getItem(item: Item): ItemStack {
        return this.inventory.searchItem(item);
    }

    public getInventory(): UniqueInventory {
        return this.inventory;
    }

    public addItem(item: Item, stack?: ItemStack): void {
        if (this.inventory.hasItem(item)) return;
        if (!stack) stack = item.getDefaultStack();

        stack.setHolder(this);
        if (item instanceof BaseWeapon) {
            this.inventory.addItem(stack);
            return;
        }
        const index = this.inventory.getEmptySlot(this.inventory.hotbarLength());
        if (index === -1) {
            this.sendMessage('背包已满');
            return;
        }
        this.inventory.setItem(index, stack);
    }

    public removeItem(item: Item): boolean {
        const stack = this.getItem(item);
        if (stack.isEmpty()) return false;

        if (item instanceof Weapon) {
            item.onEndFire(stack, this.getWorld(), this);
        }
        this.inventory.removeInventoryItem(item);
        return true;
    }

    public clearItems(): void {
        const world = this.getWorld();
        for (const stack of this.inventory) {
            const item = stack.getItem();
            if (item instanceof Weapon) item.onEndFire(stack, world, this);
        }
        this.inventory.clearContent();
    }

    public switchWeapon(dir = 1) {
        const startSlot = this.inventory.getSelectedSlot();
        const len = this.inventory.hotbarLength();
        let next = startSlot;

        do {
            next = ((next + dir) % len + len) % len;
            if (!this.inventory.getItem(next).isEmpty()) {
                break;
            }
        } while (next !== startSlot);

        if (next === startSlot) return;

        const stack = this.inventory.getSelectedItem();
        if (!stack.isEmpty()) {
            const current = stack.getItem() as BaseWeapon;
            current.onEndFire(stack, this.getWorld(), this);
        }

        this.wasFiring = false;
        this.inventory.setSelectedSlot(next);
    }

    public getCurrentItem(): ItemStack {
        return this.inventory.getSelectedItem();
    }

    protected giveInitWeapon(): void {
        this.addItem(Items.CANNON40);
        this.addItem(Items.BOMB_WEAPON);
    }

    public getScore(): number {
        return this.dataTracker.get(PlayerEntity.SCORE);
    }

    public addScore(score: number): void {
        this.setScore(this.getScore() + score);
    }

    public setScore(score: number): void {
        this.dataTracker.set(PlayerEntity.SCORE, Math.max(0, score));
    }

    public getTechs(): TechTree {
        return this.techTree!;
    }

    public isDevMode(): boolean {
        return this.isDev;
    }

    public setDevMode(value: boolean): void {
        this.isDev = value;
        if (value) this.usedDev = true;
    }

    public isUsedBeDev(): boolean {
        return this.usedDev;
    }

    public override isPlayer(): this is PlayerEntity {
        return true;
    }

    public onDataTrackerUpdate(): void {
    }

    public override writeNBT(nbt: NbtCompound): NbtCompound {
        super.writeNBT(nbt);
        nbt.setUint32('score', this.getScore());
        nbt.setBoolean('dev_mode', this.isDevMode());
        nbt.setBoolean('used_be_dev', this.isUsedBeDev());

        this.inventory.save(nbt);
        nbt.setInt8('selected_slot', this.inventory.getSelectedSlot());

        this.techTree?.writeNBT(nbt);
        return nbt;
    }

    public override readNBT(nbt: NbtCompound) {
        super.readNBT(nbt);
        this.setScore(nbt.getUint32('score'));
        this.setDevMode(nbt.getBoolean('dev_mode'));
        this.usedDev = nbt.getBoolean('used_be_dev');

        this.techTree?.readNBT(nbt);
        this.inventory.load(nbt);
        this.inventory.setSelectedSlot(nbt.getInt8('selected_slot'));
        // todo 玩家重生
        if (this.getHealth() === 0) this.setHealth(this.getMaxHealth());
    }
}