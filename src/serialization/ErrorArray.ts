import {DataResult, type ErrorResult} from "./DataResult.ts";

export class ErrorArray<R> {
    private errors: ErrorResult<R>[] | null = null;

    public push(error: DataResult<R>) {
        if (!error.isErr()) return;
        this.errors ??= [];
        this.errors.push(error);
    }

    public size(): number {
        return this.errors?.length ?? 0;
    }

    public hasErrors(): boolean {
        return this.errors !== null;
    }

    public toString() {
        if (this.errors === null) return '<no errors>';
        const message = this.errors
            .map(v => v.message())
            .join('\n  ');
        return `\n ${message}`;
    }
}