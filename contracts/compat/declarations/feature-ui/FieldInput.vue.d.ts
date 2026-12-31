import * as vue from 'vue';

type Kind = 'checkbox' | 'text' | 'number' | 'date' | 'select' | 'tags';
type Value = boolean | number | string | string[] | null;
type __VLS_Props = {
    kind: Kind;
    value: Value;
    /** Taken from a default, not written in the document. */
    imputed?: boolean;
    /** A choice's options. */
    options?: string[];
    /** What to offer as it is typed (a text's, tags'). */
    suggestions?: string[];
    /** What it is, for screen readers and its title. */
    label: string;
    placeholder?: string;
    disabled?: boolean;
    /** A date: a time of day may follow the day. */
    time?: boolean;
    /** A tag's colour (CSS), or null for none: its dot, to be pressed where `colour` is listened for. */
    colourOf?: (tag: string) => string | null;
    /** Tags: only shown, without their box, their × and what is typed in. */
    plain?: boolean;
    /** A tag's element made something to drag; how to stop. */
    dragTag?: (element: HTMLElement, tag: string) => () => void;
    testid?: string;
    /** Its first box's id, for a `<label for>` beside it: a press on the field's name goes to it. */
    inputId?: string;
};
declare const __VLS_export: vue.DefineComponent<__VLS_Props, {}, {}, {}, {}, vue.ComponentOptionsMixin, vue.ComponentOptionsMixin, {
    set: (value: Value) => any;
    colour: (tag: string, at: HTMLElement) => any;
}, string, vue.PublicProps, Readonly<__VLS_Props> & Readonly<{
    onSet?: ((value: Value) => any) | undefined;
    onColour?: ((tag: string, at: HTMLElement) => any) | undefined;
}>, {}, {}, {}, {}, string, vue.ComponentProvideOptions, false, {}, any>;
declare const _default: typeof __VLS_export;

export { _default as default };
