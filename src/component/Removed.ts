export class Removed {
    public static readonly INSTANCE = new Removed();

    public static isRemoved(o: unknown): o is Removed {
        return o === Removed.INSTANCE;
    }

    public static isNotRemoved(o: unknown): boolean {
        return o !== Removed.INSTANCE;
    }

    public static toRemoved<T>(o: T): T | Removed {
        return o == null ? Removed.INSTANCE : o;
    }

    public static toNull<T>(o: T): T | null {
        return o === Removed.INSTANCE ? null : o;
    }

    private constructor() {
        Object.freeze(this);
    }

    public toString(): string {
        return '<removed>';
    }
}