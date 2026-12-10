export const enum NumericType {
    INT8,
    UINT8,
    INT16,
    UINT16,
    INT32,
    UINT32,
    DOUBLE,
}

const NumericName = [
    'Int8', 'Uint8', 'Int16', 'Uint16', 'Int32', 'Uint32', 'Double'
] as const;

// 别改成动态计算,静态值可以被 vite 折叠
export const MIN_I8 = -128;
export const MAX_I8 = 127;
export const MAX_U8 = 255;
export const MIN_I16 = -32768;
export const MAX_I16 = 32767;
export const MAX_U16 = 65535;
export const MIN_I32 = -2147483648;
export const MAX_I32 = 2147483647;
export const MAX_U32 = 4294967295;

export function wrappingTo(v: number, type: NumericType): number {
    switch (type) {
        case NumericType.INT8:
            return (v << 24) >> 24;
        case NumericType.UINT8:
            return (v << 24) >>> 24;
        case NumericType.INT16:
            return (v << 16) >> 16;
        case NumericType.UINT16:
            return (v << 16) >>> 16;
        case NumericType.INT32:
            return v | 0;
        case NumericType.UINT32:
            return v >>> 0;
        default:
            return v;
    }
}

export function checkOf(v: number, type: NumericType): number | null {
    if (!Number.isFinite(v)) return null;
    switch (type) {
        case NumericType.INT8:
            if (v < MIN_I8) return null;
            if (v > MAX_I8) return null;
            break;
        case NumericType.UINT8:
            if (v < 0) return null;
            if (v > MAX_U8) return null;
            break;
        case NumericType.INT16:
            if (v < MIN_I16) return null;
            if (v > MAX_I16) return null;
            break;
        case NumericType.UINT16:
            if (v < 0) return null;
            if (v > MAX_U16) return null;
            break;
        case NumericType.INT32:
            if (v < MIN_I32) return null;
            if (v > MAX_I32) return null;
            break;
        case NumericType.UINT32:
            if (v < 0) return null;
            if (v > MAX_U32) return null;
            break;
        case NumericType.DOUBLE:
            return v;
    }

    return Number.isSafeInteger(v) ? normalizeZero(v) : null;
}

export function saturationTo(v: number, type: NumericType): number {
    if (Number.isNaN(v)) return type === NumericType.DOUBLE ? NaN : 0;
    switch (type) {
        case NumericType.INT8:
            if (v < MIN_I8) return MIN_I8;
            if (v > MAX_I8) return MAX_I8;
            break;
        case NumericType.UINT8:
            if (v < 0) return 0;
            if (v > MAX_U8) return MAX_U8;
            break;
        case NumericType.INT16:
            if (v < MIN_I16) return MIN_I16;
            if (v > MAX_I16) return MAX_I16;
            break;
        case NumericType.UINT16:
            if (v < 0) return 0;
            if (v > MAX_U16) return MAX_U16;
            break;
        case NumericType.INT32:
            if (v < MIN_I32) return MIN_I32;
            if (v > MAX_I32) return MAX_I32;
            break;
        case NumericType.UINT32:
            if (v < 0) return 0;
            if (v > MAX_U32) return MAX_U32;
            break;
        case NumericType.DOUBLE:
            if (v > Number.MAX_VALUE) return Number.MAX_VALUE;
            if (v < -Number.MAX_VALUE) return -Number.MAX_VALUE;
            return v;
    }

    return normalizeZero(Math.trunc(v));
}

export function checkOrThrow(v: number, type: NumericType) {
    const value = checkOf(v, type);
    if (value === null) throw new RangeError(`unsafe ${NumericName[type]} (${v})`);
    return value;
}

function normalizeZero(v: number): number {
    return v === 0 ? 0 : v;
}