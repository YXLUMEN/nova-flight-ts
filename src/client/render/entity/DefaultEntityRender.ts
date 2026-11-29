import type {EntityRenderer} from "./EntityRenderer.ts";
import type {Entity} from "../../../entity/Entity.ts";
import type {TextureResource} from "../../../resource/TextureResource.ts";
import {ResourceManager} from "../../../resource/ResourceManager.ts";
import {Resources} from "../../../resource/Resources.ts";

export class DefaultEntityRender implements EntityRenderer<Entity> {
    private readonly texture: ImageBitmap;

    public constructor() {
        const provider = ResourceManager.get<TextureResource>(Resources.TEXTURE);
        this.texture = provider.getTexture('builtin/default');
    }

    public render(entity: Entity, ctx: CanvasRenderingContext2D, alpha: number): void {
        const pos = entity.getLerpPos(alpha);
        const dim = entity.getDimensions();
        const w = dim.width;
        const h = dim.height;
        const x = pos.x - dim.halfWidth;
        const y = pos.y - dim.halfHeight;
        ctx.drawImage(this.texture, x, y, w, h);
    }
}