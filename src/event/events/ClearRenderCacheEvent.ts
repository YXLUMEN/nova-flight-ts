import {GameEvent} from "./GameEvent.ts";

/** 用于不方便让 `WorldRenderer` 引用的渲染类清理缓存 */
export class ClearRenderCacheEvent extends GameEvent {
    public constructor() {
        super('cache:render:clear');
    }
}