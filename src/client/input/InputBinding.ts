import type {InputStroke} from "./InputStroke.ts";
import type {Identifier} from "../../registry/Identifier.ts";
import type {TranslatableText} from "../../i18n/TranslatableText.ts";
import {fromEvent} from "./KeyModifier.ts";
import {SettingItem} from "../../database/settings/SettingItem.ts";

export class InputBinding extends SettingItem<readonly InputStroke[]> {
    // 不包括 Slash,Escape
    public static readonly KEY_REG = /^(?:Key[A-Z]|Digit[0-9]|Numpad(?:[0-9]|Add|Subtract|Multiply|Divide|Decimal|Enter)|F(?:[1-9]|1[0-2])|Arrow(?:Up|Down|Left|Right)|Space|Tab|Enter|Backspace|Delete|Insert|Home|End|PageUp|PageDown|CapsLock|NumLock|ScrollLock|PrintScreen|Pause|ContextMenu|Backquote|Minus|Equal|BracketLeft|BracketRight|Backslash|Semicolon|Quote|Comma|Period|Intl(?:Backslash|Ro)|Shift(?:Left|Right)|Control(?:Left|Right)|Alt(?:Left|Right)|Meta(?:Left|Right)|OS(?:Left|Right)|Mouse[0-4]|WheelDown|WheelUp)$/;

    public readonly group: string; // 展示分组

    public constructor(
        id: Identifier,
        name: TranslatableText,
        scope: string,
        defaults: InputStroke[],
    ) {
        super(id, name, defaults, InputBinding.validate);
        this.group = scope;
    }

    public first(): InputStroke {
        return this.value[0];
    }

    public match(code: string): boolean {
        return this.value.some(s => s.code === code);
    }

    public preciseMatch(code: string, event: KeyboardEvent | MouseEvent): boolean {
        for (const s of this.value) {
            if (s.code === code && s.modifiers === fromEvent(event)) return true;
        }
        return false;
    }

    private static validate(strokes: readonly InputStroke[]): boolean {
        return strokes.every(InputBinding.validStroke);
    }

    private static validStroke(strokes: InputStroke): boolean {
        const modifiers = strokes.modifiers;
        if (typeof modifiers !== 'number') return false;
        if (!Number.isInteger(modifiers) || modifiers < 0 || (modifiers & 15) !== modifiers) return false;

        const code = strokes.code;
        return typeof code === 'string' && InputBinding.KEY_REG.test(code);
    }
}