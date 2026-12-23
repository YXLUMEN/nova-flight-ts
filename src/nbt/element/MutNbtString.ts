import {NbtString} from "./NbtString.ts";

export class MutNbtString extends NbtString {
    declare public value: string;

    public constructor(value: string) {
        super(value);
    }
}