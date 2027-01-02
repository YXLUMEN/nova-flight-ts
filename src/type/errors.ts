export class IllegalArgumentError extends Error {
    public override readonly name = 'IllegalArgument';
}

export class IllegalStateError extends Error {
    public override readonly name = 'IllegalState';
}

export class CommandError extends Error {
    public override readonly name = 'CommandError';
}

export class PacketTooLargeError extends RangeError {
    public readonly required: number;
    public readonly limit: number;

    public constructor(required: number, limit: number, options?: ErrorOptions) {
        super(`Packet too large: ${required} bytes exceeds the limit of ${limit} bytes`, options);
        this.name = 'PacketTooLargeError';
        this.required = required;
        this.limit = limit;
    }
}

export class BufferOutOfBudget extends RangeError {
    public constructor(current: number, limit: number, options?: ErrorOptions) {
        super(`Buffer over budget: "${current}" bytes exceeds the limit of "${limit}" bytes`, options);
        this.name = 'BufferOutOfBudget';
    }
}

export class MediaWithoutSrc extends Error {
}

export class NoResultsError extends Error {
}

export class VersionError extends Error {
}

export class StatusError extends Error {
}

export class NbtSizeValidationException extends Error {
    public override readonly name = 'NbtSizeValidationException';
}

export class TimeoutError extends Error {
    public constructor(time?: number) {
        const msg = time ? `Beyond the expected time window: ${time}` : undefined;
        super(msg);
    }
}

export class CallTwice extends Error {
}

export class WithoutHandler extends Error {
}

export class RateLimitError extends Error {
    public constructor(rate: number) {
        super(`Reach limit "${rate}"`);
        this.name = 'RateLimitError';
    }
}

export class DecoderError extends Error {
}

export class EncoderError extends Error {
}

export class PacketIndexRange extends Error {
}

export class NonceExhaustedError extends Error {
    public constructor(message = 'nonce counter exhausted') {
        super(message);
        this.name = 'NonceExhaustedError';
    }
}

export class AbortError extends Error {
    public constructor(message = 'abort') {
        super(message);
        this.name = 'AbortError';
    }
}