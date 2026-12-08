export interface PostTarget<T> extends EventTarget {
    postMessage(message: T, options?: WindowPostMessageOptions): void;
}
