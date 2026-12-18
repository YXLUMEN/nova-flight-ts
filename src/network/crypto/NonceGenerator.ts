import {GCM_NONCE_BYTES} from "./GCMHelper.ts";
import {NonceExhaustedError} from "../../type/errors.ts";

const MAX_U32 = 0XFFFF_FFFF;

export class NonceGenerator {
    private readonly nonce = new Uint8Array(GCM_NONCE_BYTES);
    private readonly view = new DataView(this.nonce.buffer);

    private hi = 0;
    private lo = 0;
    private exhausted = false;

    public constructor(fixed: number) {
        if (!Number.isSafeInteger(fixed)) {
            throw new TypeError('fixed must be a integer');
        }
        if (fixed < 0 || fixed > MAX_U32) {
            throw new RangeError('fixed must in [0,2^32-1]');
        }

        this.view.setUint32(0, fixed, true);
    }

    public next(): Uint8Array<ArrayBuffer> {
        if (this.exhausted) throw new NonceExhaustedError();
        if (this.hi === MAX_U32 && this.lo === MAX_U32) {
            this.exhausted = true;
        }

        this.view.setUint32(4, this.hi, true);
        this.view.setUint32(8, this.lo, true);

        this.lo = (this.lo + 1) >>> 0;
        if (this.lo === 0) this.hi = (this.hi + 1) >>> 0;

        return this.nonce.slice();
    }

    public isExhausted(): boolean {
        return this.exhausted;
    }

    public nearExhaust(): boolean {
        return this.exhausted || (this.hi === MAX_U32 && this.lo >= 0xFFFF_0000);
    }

    public used(): bigint {
        if (this.exhausted) {
            return 0XFFFF_FFFF_FFFF_FFFFn;
        }
        return (BigInt(this.hi) << 32n) | BigInt(this.lo);
    }
}
