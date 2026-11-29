import type {NbtCompound} from "../../nbt/element/NbtCompound.ts";
import type {Payload} from "../../network/Payload.ts";
import type {InputManager} from "../input/InputManager.ts";
import type {GameProfile} from "../../server/entity/GameProfile.ts";
import type {AutoAim} from "../tech/AutoAim.ts";
import type {MissileEntity} from "../../entity/projectile/MissileEntity.ts";
import type {ItemStack} from "../../item/ItemStack.ts";
import type {Item} from "../../item/Item.ts";
import type {BlockChange} from "../../world/section/BlockChange.ts";
import type {ClientWorld} from "../ClientWorld.ts";
import type {AuraEffect} from "../../effect/AuraEffect.ts";
import type {EntityType} from "../../entity/EntityType.ts";
import {clamp, squareDistVec2, wrapRadians} from "../../utils/math/math.ts";
import {ClientTechTree} from "../tech/ClientTechTree.ts";
import {World} from "../../world/World.ts";
import {RuntimeConfig} from "../../configs/RuntimeConfig.ts";
import {EntityAttributes} from "../../entity/attribute/EntityAttributes.ts";
import {SpecialWeapon} from "../../item/weapon/SpecialWeapon.ts";
import {PlayerSwitchSlotC2SPacket} from "../../network/packet/c2s/PlayerSwitchSlotC2SPacket.ts";
import {BallisticCalculator} from "../tech/BallisticCalculator.ts";
import {PlayerFireC2SPacket} from "../../network/packet/c2s/PlayerFireC2SPacket.ts";
import {PlayerReloadC2SPacket} from "../../network/packet/c2s/PlayerReloadC2SPacket.ts";
import {DataComponents} from "../../component/DataComponents.ts";
import {ItemCooldownManager} from "../../item/ItemCooldownManager.ts";
import {BlockChangeC2SPacket} from "../../network/packet/c2s/BlockChangeC2SPacket.ts";
import {BlockPos} from "../../world/section/pos/BlockPos.ts";
import {BatchBlockChangesPacket} from "../../network/packet/common/BatchBlockChangesPacket.ts";
import {Weapon} from "../../item/weapon/Weapon.ts";
import {FireSpecialC2SPacket} from "../../network/packet/c2s/FireSpecialC2SPacket.ts";
import {ClientInventory} from "../inventory/ClientInventory.ts";
import {FullMove, PositionOnly, Steering} from "../../network/packet/c2s/PlayerMoveC2SPacket.ts";
import {PlayerEntity} from "../../entity/player/PlayerEntity.ts";
import {StatusEffects} from "../../entity/effect/StatusEffects.ts";
import {InputBindings} from "../input/InputBindings.ts";
import {Items} from "../../item/Items.ts";

export class LocalPlayerEntity extends PlayerEntity {
    public readonly profile: GameProfile;
    public readonly input: InputManager;

    public readonly clientInventory: ClientInventory;

    declare protected readonly techTree: ClientTechTree;

    private quickFireIndex = 0;
    private readonly orderSpecials: SpecialWeapon[];

    private autoAimEnable: boolean = false;
    public autoAim: AutoAim | null = null;

    public bc: BallisticCalculator | null = null;
    public steeringGear: boolean = false;
    public followPointer: boolean = false;
    public deflector: AuraEffect | null = null;

    public readonly lockedMissile = new Set<MissileEntity>();
    public readonly approachMissile = new Set<MissileEntity>();
    private revision: number = 0;

    public constructor(type: EntityType<PlayerEntity>, world: World, input: InputManager, profile: GameProfile) {
        super(type, world, ItemCooldownManager);

        this.input = input;
        this.profile = profile;
        this.clientInventory = new ClientInventory(this);
        this.techTree = new ClientTechTree(this);

        this.giveInitWeapon();
        this.orderSpecials = [];
    }

    public override tick() {
        super.tick();

        // 锁定
        if (this.lockedMissile.size > 0) {
            const pos = this.positionRef;
            for (const missile of this.lockedMissile.keys()) {
                if (missile.isRemoved() || missile.getTarget() !== this || !missile.isIgnite()) {
                    this.lockedMissile.delete(missile);
                    this.approachMissile.delete(missile);
                    continue;
                }
                if (squareDistVec2(missile.positionRef, pos) <= 1E5) {
                    this.approachMissile.add(missile);
                } else {
                    this.approachMissile.delete(missile);
                }
            }
        }

        if (this.deflector &&
            !this.deflector.isAlive() &&
            this.getShieldAmount() > 0 &&
            !this.hasStatusEffect(StatusEffects.SHIELD)
        ) {
            this.deflector.bindEntity = this;
            this.deflector.reset();
            this.getWorld().addEffect(this, this.deflector);
        }

        const input = this.input;
        // debug
        if (input.isDown(InputBindings.DESTROY_BLOCK)) {
            const pos = this.input.getWorldPointer();
            this.placeBlock(0, pos.x, pos.y);
        }

        if (input.isDown(InputBindings.PLACE_BLOCK)) {
            const pos = this.input.getWorldPointer();
            this.placeBlock(1, pos.x, pos.y);
        }

        if (input.wasPressed(InputBindings.FILL_BLOCK)) {
            let {x, y} = this.input.getWorldPointer();
            x = BlockPos.alignValue(x);
            y = BlockPos.alignValue(y);

            const places: BlockChange[] = [];
            for (let i = 0; i < 20; i++) {
                for (let j = 0; j < 20; j++) {
                    places.push({type: 1, x: x + i, y: y + j});
                }
            }
            this.placeBlocks(places);
        }

        if (input.wasPressed(InputBindings.SWITCH_ITEM)) {
            this.switchWeapon();
        } else if (input.wasPressed(InputBindings.REVERS_SWITCH_ITEM)) {
            this.switchWeapon(-1);
        } else if (input.wasPressed(InputBindings.RELOAD_AMMO)) {
            this.weaponReload();
        }
    }

    public override aiStep() {
        let dx = 0, dy = 0;
        if (this.input.isDown(InputBindings.MOVE_LEFT)) dx -= 1;
        if (this.input.isDown(InputBindings.MOVE_RIGHT)) dx += 1;
        if (this.input.isDown(InputBindings.MOVE_FORWARD)) dy -= 1;
        if (this.input.isDown(InputBindings.MOVE_BACKWARD)) dy += 1;

        if (this.input.wasPressed(InputBindings.AUTO_AIM) && this.autoAim) {
            this.autoAimEnable = !this.autoAimEnable;
            this.autoAim.setTarget(null);
            RuntimeConfig.autoShoot = false;
        }

        let updatePos = dx !== 0 || dy !== 0;
        let updateYaw = false;

        if (this.autoAimEnable && this.autoAim) {
            const yaw = this.getYaw();
            this.autoAim.tick();

            if (Math.abs(wrapRadians(this.getYaw() - yaw)) > 1E-3) {
                updateYaw = true;
            }
        } else if (this.steeringGear) {
            const pos = this.positionRef;
            const pointer = this.input.getWorldPointer();
            const yaw = Math.atan2(
                pointer.y - pos.y,
                pointer.x - pos.x
            );

            if (Math.abs(wrapRadians(this.getYaw() - yaw)) > 0.01) {
                this.setClampYaw(yaw, 0.3926875);
                updateYaw = true;
            }
            if (this.bc) this.bc.tick();
        } else if (this.followPointer && RuntimeConfig.cameraFollow) {
            const pos = this.positionRef;
            const pointer = this.input.getWorldPointer();
            const pdx = pointer.x - pos.x;
            const pdy = pointer.y - pos.y;

            if (Math.abs(pdx) > 32 || Math.abs(pdy) > 32) {
                dx = Math.sign(pdx);
                dy = Math.sign(pdy);
                updatePos = true;
            }
        }

        super.aiStep();

        if (updatePos) {
            const speedMultiplier = this.getAttributeValue(EntityAttributes.GENERIC_MOVEMENT_SPEED);
            const speed = this.getMovementSpeed() * speedMultiplier;
            this.updateVelocity(speed, dx, dy);
        }

        if (updatePos && updateYaw) {
            this.sendPacket(new FullMove(dx, dy, this.getYaw()));
        } else if (updatePos) {
            this.sendPacket(new PositionOnly(dx, dy));
        } else if (updateYaw) {
            this.sendPacket(new Steering(this.getYaw()));
        }
    }

    protected override tickEffects() {
        super.tickEffects();
        for (const effect of this.getStatusEffects()) {
            effect.tickClient();
        }
    }

    protected override inventoryTick() {
        super.inventoryTick();
        this.fireMainWeapon();
        this.fireSpecials();
    }

    private fireSpecials() {
        let slot: number;
        if (this.input.wasPressed(InputBindings.RELEASE_DECOY)) {
            slot = this.orderSpecials.indexOf(Items.DECOY_RELEASER);
        } else {
            slot = this.input.getPressedSlot(InputBindings.SPECIAL_SLOT);
        }
        if (slot === -1) return;

        const item = this.orderSpecials[slot];
        if (!item) return;

        const stack = this.getInventory().searchItem(item);
        if (stack.isEmpty() || !item.canFire(stack)) return;

        item.tryFire(stack, this.getWorld(), this);
        this.sendPacket(new FireSpecialC2SPacket(item));
    }

    private fireMainWeapon() {
        const world = this.getWorld();
        const stack = this.getInventory().getSelectedItem();
        const item = stack.getItem();
        if (stack.isEmpty() || !(item instanceof Weapon)) return;

        const isFiring = this.input.isDown(InputBindings.FIRE) || RuntimeConfig.autoShoot;
        const hasAmmo = stack.getDurability() > 0 || !stack.isDamageable();

        if (isFiring !== this.wasFiring) {
            if (!this.wasFiring && hasAmmo) {
                this.sendPacket(PlayerFireC2SPacket.START);
                item.onStartFire(stack, world, this);
            } else {
                this.sendPacket(PlayerFireC2SPacket.END);
                item.onEndFire(stack, world, this);
            }
            this.wasFiring = isFiring;
        }

        if (isFiring && hasAmmo && item.canFire(stack)) {
            item.tryFire(stack, world, this);
        }

        if (isFiring && stack.getDurability() === 0 && stack.isDamageable()) {
            this.weaponReload();
            this.wasFiring = false;
        }
    }

    private weaponReload() {
        const stack = this.getInventory().getSelectedItem();
        if (stack.getDamage() === 0 || stack.getOr(DataComponents.RELOADING, false)) {
            return;
        }
        this.sendPacket(PlayerReloadC2SPacket.INSTANCE);
        this.wasFiring = true;
    }

    public reloadActiveSpecials() {
        if (!this.orderSpecials) return;
        this.orderSpecials.length = 0;

        const inventory = this.getInventory();
        const hotbarLen = inventory.hotbarLength();

        for (let i = 0; i < inventory.tickSlotsLen(); i++) {
            if (i < hotbarLen) continue;

            const stack = inventory.getItem(i);
            const item = stack.getItem();
            if (!stack.isEmpty() && item instanceof SpecialWeapon) {
                this.orderSpecials.push(item);
            }
        }
        this.quickFireIndex = clamp(this.quickFireIndex, 0, this.orderSpecials.length - 1);
    }

    public getActiveSpecials() {
        return this.orderSpecials;
    }

    public override clearItems(): void {
        super.clearItems();
        this.orderSpecials.length = 0;
    }

    public override addItem(item: Item, stack?: ItemStack): void {
        super.addItem(item, stack);
        this.reloadActiveSpecials();
    }

    public override removeItem(item: Item): boolean {
        const result = super.removeItem(item);
        this.reloadActiveSpecials();
        return result;
    }

    public isOpenInventory() {
        return this.clientInventory.isOpen;
    }

    public setOpenInventory(value: boolean) {
        this.clientInventory.isOpen = value;
        if (!value) this.clientInventory.reset();
    }

    public switchQuickFire(): void {
        this.quickFireIndex = (this.quickFireIndex + 1) % this.orderSpecials.length;
    }

    public getQuickFire() {
        return this.orderSpecials[this.quickFireIndex];
    }

    public launchQuickFire() {
        const item = this.getQuickFire();
        const stack = this.getInventory().searchItem(item);
        if (!stack.isEmpty() && item.canFire(stack)) {
            item.tryFire(stack, this.getWorld(), this);
            this.sendPacket(new FireSpecialC2SPacket(item));
        }
    }

    public placeBlock(type: number, x: number, y: number): void {
        const map = this.getWorld().getMap();
        if (map.getAt(x, y) === type) return;
        this.sendPacket(new BlockChangeC2SPacket(type, BlockPos.alignValue(x), BlockPos.alignValue(y)));
    }

    public placeBlocks(changes: BlockChange[]): void {
        if (changes.length > 680) changes.length = 680;
        const map = this.getWorld().getMap();
        const solid = changes
            .filter(change => map.get(change.x, change.y) === 0);

        this.sendPacket(BatchBlockChangesPacket.from(solid));
    }

    public getRevision(): number {
        return this.revision;
    }

    public updateSlotStacks(revision: number, stacks: Iterable<ItemStack>) {
        const inventory = this.getInventory();
        for (const stack of stacks) {
            const item = stack.getItem();
            const playerStack = inventory.searchItem(item);
            if (!playerStack.isEmpty()) {
                playerStack.applyUnvalidatedChanges(stack.getComponents().getChanges());
            }
            if (!inventory.hasItem(item)) this.addItem(item, stack);
        }

        this.revision = revision;
    }

    public override switchWeapon(dir: number = 1) {
        super.switchWeapon(dir);
        this.wasFiring = false;
        this.sendPacket(new PlayerSwitchSlotC2SPacket(this.getInventory().getSelectedSlot()));
    }

    public override addScore(score: number): void {
        super.addScore(score);
        const world = this.getWorld() as ClientWorld;
        world.setTotalScore(world.getTotalScore() + score);
    }

    public override setScore(score: number) {
        super.setScore(score);
        (this.getWorld() as ClientWorld).setTotalScore(score);
        this.techTree.dispatch(new CustomEvent('player.score', {detail: this.getScore()}));
    }

    public override getTechs(): ClientTechTree {
        return <ClientTechTree>super.getTechs();
    }

    public override canMoveVoluntarily(): boolean {
        return true;
    }

    protected override getPermissionLevel(): number {
        return 10;
    }

    public sendPacket(payload: Payload): void {
        this.getWorld().sendPacket(payload);
    }

    protected override onDiscard() {
        super.onDiscard();
        this.lockedMissile.clear();
        this.approachMissile.clear();
        this.autoAim = null;
        this.bc = null;
    }

    public override readNBT(nbt: NbtCompound) {
        super.readNBT(nbt);
        this.reloadActiveSpecials();
    }
}