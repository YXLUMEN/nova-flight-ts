import type {Consumer, UUID} from "../../type/types.ts";
import type {PlayerData, SaveMeta} from "../../type/Saves.ts";
import {confirm, message} from "@tauri-apps/plugin-dialog";
import {appLocalDataDir, join} from "@tauri-apps/api/path";
import {exists, mkdir, readFile, readTextFile, writeFile, writeTextFile} from "@tauri-apps/plugin-fs";
import {empty} from "../../utils/util.ts";
import {choseDir} from "../ipc/fs.ts";
import {toLocalTime} from "../../utils/time.ts";
import {isValidUUID} from "../../utils/uuid_util.ts";
import {fromKey} from "../page/types.ts";
import {assert, bindFrom, closest, closestHTML, dataAction} from "../../utils/dom_util.ts";
import {appEvent} from "../../event/EventBus.ts";
import {ServerStorage} from "../../server/storage/ServerStorage.ts";
import {NbtSerialization} from "../../nbt/NbtSerialization.ts";
import {NbtUnserialization} from "../../nbt/NbtUnserialization.ts";
import {NbtCompound} from "../../nbt/element/NbtCompound.ts";
import {PlayerDataStorage} from "../../server/storage/PlayerDataStorage.ts";
import {PageSection} from "../page/PageSection.ts";
import {ArchiveInputBox} from "./ArchiveInputBox.ts";
import {Log} from "../../utils/Log.ts";
import {WorldStorage} from "../../server/storage/WorldStorage.ts";
import {TranslatableText} from "../../i18n/TranslatableText.ts";
import {SNbtUnserialization} from "../../nbt/SNbtUnserialization.ts";

export class ClientSavesManager extends PageSection {
    private static readonly RESERVED_NAMES = ['CON', 'PRN', 'AUX', 'NUL', 'COM1', 'LPT1'];
    private static readonly INVALID_CHARS = /[@#$%^&!<>:"/\\|?*\x00]/;

    private readonly inputBox: ArchiveInputBox;
    private readonly saveList: HTMLElement;
    private readonly buttonBox: HTMLElement;

    private commit: Consumer<string | null> = empty;
    private chosenItem: HTMLElement | null = null;

    public constructor() {
        super('archive');

        this.closeOnEscape = true;
        this.inputBox = new ArchiveInputBox();

        this.saveList = assert(this.root, '#save-list');
        this.buttonBox = assert(this.root, '#start-buttons');

        const bind = bindFrom(this.root);
        appEvent.on('ui:lang', () => bind.refresh());
        bind.refresh();
    }

    public override keyDown(event: KeyboardEvent): boolean {
        if (event.code === 'Enter' && this.chosenItem) {
            const saveName = this.chosenItem.dataset.saveName;
            if (saveName) this.commit?.(saveName);
            return true;
        }

        return super.keyDown(event);
    }

    protected override onClosed() {
        this.commit(null);
        this.commit = empty;
        this.clearSelection();
    }

    public async chooseSave(): Promise<string | null> {
        this.commit(null);

        await WorldStorage.updateStatus();
        await this.refreshSaveDisplay();

        const {promise, resolve} = Promise.withResolvers<string | null>();
        const ctrl = new AbortController();

        const commit = (v: string | null) => {
            resolve(v);
            ctrl.abort();
            this.commit = empty;
            this.close();
        };
        this.commit = commit;

        this.saveList.addEventListener('click', event => {
            this.clearSelection();

            const item = closestHTML(event.target, '.save-list-item');
            if (!item) return;

            this.chosenItem = item;
            this.onItemChosen();
        }, {signal: ctrl.signal});

        this.saveList.addEventListener('dblclick', event => {
            const item = closestHTML(event.target, '.save-list-item');
            if (!item || this.chosenItem !== item) return;

            const saveName = this.chosenItem.dataset.saveName;
            if (saveName) commit(saveName);
        }, {signal: ctrl.signal});

        this.buttonBox.addEventListener('click', event => {
            const actionBtn = closest(event.target, '.btn');
            const action = dataAction(actionBtn);
            if (!action) return;

            this.handleButtonAction(action, commit);
        }, {signal: ctrl.signal});

        return promise;
    }

    private handleButtonAction(
        action: string,
        commit: Consumer<string | null>,
    ): void {
        switch (action) {
            case 'back':
                commit(null);
                return;
            case 'create-world':
                void this.createNewWorld().then(r => {
                    if (r !== null) commit(r);
                });
                return;
            case 'import-world':
                void this.importSave();
                return;
        }

        if (this.chosenItem === null) return;

        const saveName = this.chosenItem.dataset.saveName;
        if (!saveName) {
            void message(fromKey('archive.broken'), {kind: 'warning'});
            return;
        }

        switch (action) {
            case 'delete-world':
                return void this.deleteWorld();
            case 'load-world':
                return commit(saveName);
            case 'rename':
                return void this.renameSave(saveName);
            case 'export-world':
                return void this.exportSave(saveName);
            case 'export-world-snbt':
                return void this.exportAsSNbt(saveName);
        }
    }

    private async refreshSaveDisplay(): Promise<void> {
        const result = await ServerStorage.DB.getAll<SaveMeta>('save_meta');
        if (result.isErr()) {
            const err = result.unwrapErr();
            const msg = `[Client] Error while read saves, ${err.name}:${err.message} because ${err.cause} at\n ${err.stack}`;
            Log.error(msg);
            return;
        }

        const saves = result.ok().get();
        if (saves.length === 0) return;

        const frag = document.createDocumentFragment();
        for (const save of saves) {
            const item = this.createSaveItem(save);
            frag.append(item);
        }
        this.saveList.replaceChildren(frag);
    }

    private async createNewWorld() {
        const input = await this.getInputSaveName();
        if (!input) return null;

        if (ClientSavesManager.isInvalidName(input)) {
            await message(fromKey('archive.name.invalid'));
            return null;
        }

        return await this.tryInsertWorld(input);
    }

    private async tryInsertWorld(input: string) {
        const saveName = await this.genSaveName(input);
        if (!saveName) return null;

        const result = await WorldStorage.insertWorld(saveName);
        if (result.isErr()) {
            const err = result.unwrapErr();
            if (err.name === 'ConstraintError') {
                await message(fromKey('archive.name.duplicate'));
                return null;
            }
            console.error(err);
            await message(fromKey('archive.internal.database.create'), {kind: 'error'});
            return null;
        }
        return saveName;
    }

    private static isInvalidName(name: string) {
        if (!name || name.length === 0 || name.length > 120) return true;
        if (ClientSavesManager.INVALID_CHARS.test(name)) return true;
        return ClientSavesManager.RESERVED_NAMES.includes(name.toUpperCase());
    }

    private async genSaveName(saveName: string) {
        const exist = await ServerStorage.DB.exist('save_meta', saveName);
        if (exist.isOk() && !exist.unwrap()) return saveName;

        const db = await ServerStorage.DB.init();
        const transaction = db.transaction('save_meta', 'readonly');
        const store = transaction.objectStore('save_meta');

        const basePattern = new RegExp(`^${saveName}\\((\\d+)\\)$`);

        const range = IDBKeyRange.lowerBound(saveName);
        const request = store.openKeyCursor(range);
        const keys: string[] = [];

        const {promise, resolve} = Promise.withResolvers<string | null>();

        request.onsuccess = () => {
            const cursor = request.result;
            if (cursor) {
                const key = cursor.key as string;
                if (key.startsWith(saveName) && basePattern.test(key)) {
                    keys.push(key);
                }
                cursor.continue();
                return;
            }

            let maxNum = 0;
            for (const key of keys) {
                const match = key.match(basePattern);
                if (!match) continue;
                if (match[1] === undefined) {
                    maxNum = Math.max(maxNum, 0);
                    continue;
                }

                const num = Number(match[1]);
                if (!Number.isSafeInteger(num)) continue;

                maxNum = Math.max(maxNum, num);
            }

            resolve(`${saveName}(${maxNum + 1})`);
        }

        request.onerror = () => {
            console.error('Cursor error:', request.error);
            resolve(null);
        };

        return promise;
    }

    private async renameSave(origin: string) {
        const name = await this.getInputSaveName();
        if (!name) return;

        if (ClientSavesManager.isInvalidName(name)) {
            await message(fromKey('archive.name.invalid').toString());
            return;
        }

        const result = await ServerStorage.DB.get<SaveMeta>('save_meta', origin);
        if (result.isErr()) {
            Log.error(result.unwrapErr());
            await message(fromKey('archive.internal.database.read'), {kind: 'error'});
        }

        const meta = result.unwrap();
        if (!meta) {
            await message(fromKey('archive.internal.rename.meta'));
            return;
        }

        meta.display_name = name;
        const isSuccess = await ServerStorage.DB.update('save_meta', meta);
        if (isSuccess.isErr()) {
            Log.error(isSuccess.unwrapErr());
            await message('修改失败', {kind: 'error'});
        } else {
            await this.refreshSaveDisplay();
        }
    }

    private async deleteWorld() {
        if (!this.chosenItem) return;

        const saveName = this.chosenItem.dataset.saveName;
        if (!saveName) {
            if (!await confirm('未能读取次存档信息, 是否强制删除', {
                kind: 'warning',
            })) return;

            this.chosenItem.remove();
            this.clearSelection();
            return;
        }

        if (!await confirm('确认删除次存档', {
            kind: 'warning',
        })) return;

        const result = await WorldStorage.deleteWorld(saveName);
        result
            .map(() => {
                this.chosenItem?.remove();
                this.clearSelection();
            })
            .mapErr(err => {
                const msg = `[Client] Error while deleting save "${saveName}", ${err.name}:${err.message} because ${err.cause} at\n ${err.stack}`;
                Log.error(msg);
                message('删除时出现错误, 详细信息参考日志');
            });
    }

    private async exportSave(saveName: string) {
        try {
            const root = await appLocalDataDir();
            const saveDir = await join(root, 'saves', saveName);
            await mkdir(saveDir, {recursive: true});

            const worldPath = await join(saveDir, `world.dat`);
            const result = await WorldStorage.loadWorld(saveName);
            if (result.isErr()) {
                const msg = result.unwrapErr().message || '未找到存档';
                await message(msg, {kind: 'warning'});
                return;
            }
            await writeFile(worldPath, NbtSerialization.toRootCompactBinary(result.unwrap()));

            const playerDir = await join(saveDir, `players`);
            await mkdir(playerDir, {recursive: true});

            const tasks: Promise<void>[] = [];
            const feature = (uuid: UUID, nbt: NbtCompound) => {
                const task = join(playerDir, `${uuid}.dat`)
                    .then(path => writeFile(path, NbtSerialization.toRootCompactBinary(nbt)))
                    .catch(err => console.error(err));
                tasks.push(task);
            };

            const io = new PlayerDataStorage(saveName, ServerStorage.DB);
            await io.loadPlayerNbtInWorld(feature);
            await Promise.all(tasks);

            await message(`已导出至 "${saveDir}"`);
        } catch (err) {
            await message('导出失败', {kind: 'error'});
            console.error(err);
        }
    }

    private async exportAsSNbt(saveName: string) {
        try {
            const root = await appLocalDataDir();
            const saveDir = await join(root, 'saves', saveName);
            await mkdir(saveDir, {recursive: true});

            const worldPath = await join(saveDir, `world.snbt`);
            const result = await WorldStorage.loadWorld(saveName);
            if (result.isErr()) {
                const msg = result.unwrapErr().message || '未找到存档';
                await message(msg, {kind: 'warning'});
                return;
            }
            await writeTextFile(worldPath, NbtSerialization.toSNbt(result.ok().get(), true));

            const playerDir = await join(saveDir, `players`);
            await mkdir(playerDir, {recursive: true});

            const tasks: Promise<void>[] = [];
            const feature = (player: PlayerData) => {
                const task = join(playerDir, `${player.uuid}.snbt`)
                    .then(path => {
                        const nbt = NbtUnserialization.fromCompactBinary(player.data);
                        return writeTextFile(path, NbtSerialization.toSNbt(nbt, true));
                    })
                    .catch(err => console.error(err));
                tasks.push(task);
            };

            const io = new PlayerDataStorage(saveName, ServerStorage.DB);
            await io.loadPlayerInWorld(feature);
            await Promise.all(tasks);

            await message(`已导出至 "${saveDir}"`);
        } catch (err) {
            await message('导出失败', {kind: 'error'});
            console.error(err);
        }
    }

    private async importSave() {
        const saveRoot = await appLocalDataDir();
        const result = await choseDir();
        if (result.isErr()) {
            Log.error(result.unwrapErr());
            const msg = new TranslatableText('archive.deny.import_archive', [saveRoot]);
            await message(msg.toString(), {kind: 'error'});
            return;
        }

        const results = result.unwrap();
        if (!results || results.root.length === 0 || results.files.length === 0) return;

        const root = results.root;
        const rootName = root.split(/[\\/]/).pop();
        if (!rootName) return;

        const saveName = await this.tryInsertWorld(rootName);
        if (!saveName) return;

        const alreadyImport = new Set<string>();
        const failTasks: { path: string, reason: string }[] = [];

        const parseNbt = async (fullPath: string, path: string, fileName: string, ext: string) => {
            try {
                if (!await exists(fullPath)) {
                    failTasks.push({path, reason: 'not exists'});
                    return null;
                }

                let compound: NbtCompound | null;
                if (ext === 'dat') {
                    compound = NbtUnserialization.fromRootCompactBinary(await readFile(fullPath));
                } else {
                    compound = SNbtUnserialization.fromSNbt(await readTextFile(fullPath));
                }
                if (compound === null) failTasks.push({path, reason: 'parse fail'});
                else alreadyImport.add(fileName);

                return compound;
            } catch (err) {
                if (typeof err === 'string' && err.startsWith('forbidden path')) {
                    failTasks.push({path, reason: 'forbidden'});
                } else {
                    failTasks.push({path, reason: 'parse error'});
                }
                console.error(err);
                return null;
            }
        };

        const io = new PlayerDataStorage(saveName, ServerStorage.DB);
        for (const fullPath of results.files) {
            const path = fullPath.split(/[\\/]/).pop();
            if (!path) continue;

            const i = path.lastIndexOf('.');
            if (i <= 0) continue;

            const ext = path.substring(i + 1);
            if (ext !== 'dat' && ext !== 'snbt') continue;

            const fileName = path.substring(0, i);
            if (alreadyImport.has(fileName)) continue;

            if (fileName === 'world') {
                const compound = await parseNbt(fullPath, path, fileName, ext);
                if (compound === null) break;

                const saveResult = await WorldStorage.updateWorld(saveName, compound);
                if (saveResult.isErr()) {
                    failTasks.push({path, reason: saveResult.unwrapErr().message});
                    console.error(saveResult.unwrapErr());
                }
                continue;
            }

            if (fullPath.lastIndexOf('players') > 0 && isValidUUID(fileName)) {
                const compound = await parseNbt(fullPath, path, fileName, ext);
                if (compound === null) continue;

                const playerResult = await io.savePlayerNbt(fileName, compound);
                if (playerResult.isErr()) {
                    failTasks.push({path, reason: playerResult.unwrapErr().message});
                    console.error(playerResult.unwrapErr());
                }
            }
        }

        if (failTasks.length === 0) {
            await message('导入完成');
            await this.refreshSaveDisplay();
            return
        }

        if (failTasks.find(fail => fail.reason === 'forbidden')) {
            const msg = new TranslatableText('archive.deny.import_archive', [saveRoot]).toString();
            await message(msg, {kind: 'warning'});
        } else {
            await message(`导入完成, 但存在 ${failTasks.length} 个文件无法加载`, {kind: 'warning'});
        }

        Log.warn(`导入时无法加载: ${JSON.stringify(failTasks)}`);
        await this.refreshSaveDisplay();
    }

    private getInputSaveName() {
        if (!this.manager) {
            throw new DOMException('Request input without GUI manager.');
        }
        this.manager.open(this.inputBox);
        return this.inputBox.input();
    }

    private onItemChosen() {
        this.chosenItem?.classList.add('chosen');
        for (const element of this.buttonBox.children) {
            if (element.classList.contains('always')) continue;
            element.classList.remove('disabled');
        }
    }

    private clearSelection() {
        this.chosenItem = null;

        this.saveList.querySelectorAll('.save-list-item.chosen')
            .forEach(element => element.classList.remove('chosen'));

        for (const element of this.buttonBox.children) {
            if (element.classList.contains('always')) continue;
            element.classList.add('disabled');
        }
    }

    private createSaveItem(save: SaveMeta): HTMLDivElement {
        const item = document.createElement('div');
        item.className = 'save-list-item';
        item.dataset.saveName = save.save_name;

        const displayName = document.createElement('div');
        displayName.className = 'display-name';
        displayName.textContent = save.display_name;

        const saveName = document.createElement('div');
        saveName.className = 'save-name';
        saveName.textContent = save.save_name;

        const right = document.createElement('div');
        right.className = 'right-box';

        const status = document.createElement('div');
        status.classList.add('status', save.status);
        status.textContent = save.status === 'available' ? '' : save.status;

        const timestamp = document.createElement('div');
        timestamp.className = 'time';
        timestamp.textContent = toLocalTime(save.timestamp);
        right.append(status, timestamp);

        item.append(displayName, saveName, right);
        return item;
    }
}
