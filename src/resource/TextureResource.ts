import type {ResourceModule} from "./ResourceModule.ts";
import type {TexturePath} from "../client/render/model/TexturePath.ts";
import type {TextureProvider} from "../client/render/model/TextureProvider.ts";
import type {Identifier} from "../registry/Identifier.ts";
import {resolve, resolveResource} from "@tauri-apps/api/path";
import {normalizedDir, pruneSuffix} from "../utils/path.ts";
import {readFile} from "@tauri-apps/plugin-fs";
import {convertFileSrc} from "@tauri-apps/api/core";
import {traverse_dir} from "../client/ipc/fs.ts";
import {Resources} from "./Resources.ts";
import {Log} from "../utils/Log.ts";

export class TextureResource implements ResourceModule, TextureProvider {
    public static readonly DEFAULT_TEXTURE_ID = 'builtin/default';

    private readonly texturePaths = new Map<string, TexturePath>();
    private readonly textureCache = new Map<string, ImageBitmap>();

    private readonly defaultTexturePath: string = '/textures/default.png';
    private defaultTexture: ImageBitmap | null = null;
    private transparent: ImageBitmap | null = null;

    public getId(): Identifier {
        return Resources.TEXTURE;
    }

    public async load(): Promise<void> {
        if (!this.defaultTexture) this.builtinDefault();
        if (!this.transparent) this.builtinTransparent();

        const root = await resolveResource(`resources/nova-flight`);
        const textureDir = await resolve(root, 'textures');

        // register textures under the path
        await traverse_dir(textureDir, (absParent, entry) => {
            if (!entry.isFile || !entry.name.endsWith('.png')) return;

            const key = normalizedDir(textureDir, absParent, entry.name, 'nova-flight');
            const name = pruneSuffix(entry.name);

            const abs = `${absParent}/${name}.png`;
            const covered = convertFileSrc(abs);
            this.texturePaths.set(key, {abs, covered});
        });

        this.textureCache.set('builtin/default', this.defaultTexture!);
    }

    public getTexture(key: string): ImageBitmap {
        if (this.textureCache.has(key)) {
            return this.textureCache.get(key)!;
        }

        if (!this.texturePaths.has(key)) {
            return this.defaultTexture!;
        }

        // occupying space to prevent re-entry
        const placeholder = this.transparent!;
        this.textureCache.set(key, placeholder);
        this.loadTexture(key, placeholder).catch(err => {
            // safe to override. Set loaded texture is the last step of `loadTexture`,
            // when crash, only `placeholder` at here.
            if (this.defaultTexture) this.textureCache.set(key, this.defaultTexture);
            else this.textureCache.delete(key);

            const msg = `[TextureResource] Failed to load texture ${key}:\n  ${err}`;
            Log.error(msg);
        });

        return this.transparent!;
    }

    public getCovered(key: string): string {
        const path = this.texturePaths.get(key);
        return path ? path.covered : this.defaultTexturePath;
    }

    public hasTexture(key: string): boolean {
        return this.texturePaths.has(key);
    }

    private async loadTexture(key: string, placeholder: ImageBitmap): Promise<void> {
        const texture = this.texturePaths.get(key);
        if (!texture) return;

        const buffer = await readFile(texture.abs);
        const blob = new Blob([buffer], {type: 'image/png'});
        const bitmap = await createImageBitmap(blob);

        const exists = this.textureCache.get(key);
        if (exists !== placeholder) {
            console.warn('Unmatch placeholder, maybe a lingering task');
            bitmap.close();
            return;
        }

        this.textureCache.set(key, bitmap);
    }

    private builtinDefault(): void {
        const size = 16;
        const cell = 8;
        const canvas = new OffscreenCanvas(size, size);
        const ctx = canvas.getContext('2d')!;
        ctx.fillStyle = '#000000';
        ctx.fillRect(0, 0, size, size);

        ctx.fillStyle = '#ff00ff';
        ctx.fillRect(0, 0, cell, cell);
        ctx.fillRect(cell, cell, cell, cell);

        this.defaultTexture = canvas.transferToImageBitmap();
    }

    private builtinTransparent(): void {
        const canvas = new OffscreenCanvas(1, 1);
        const ctx = canvas.getContext('2d')!;
        ctx.fillStyle = 'rgba(0,0,0,0)';
        ctx.fillRect(0, 0, canvas.width, canvas.height);
        this.transparent = canvas.transferToImageBitmap();
    }

    public reload(): Promise<void> {
        this.unload();
        return this.load();
    }

    public unload(): void {
        this.texturePaths.clear();
        for (const bitmap of this.textureCache.values()) {
            bitmap.close();
        }
        this.textureCache.clear();

        this.defaultTexture?.close();
        this.transparent?.close();
        this.defaultTexture = null;
        this.transparent = null;
    }

    public dispose(key: string): void {
        if (key === TextureResource.DEFAULT_TEXTURE_ID) return;

        const bitmap = this.textureCache.get(key);
        if (!bitmap) return;

        bitmap.close();
        this.textureCache.delete(key);
    }
}