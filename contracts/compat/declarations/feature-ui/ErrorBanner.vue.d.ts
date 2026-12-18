import * as vue from 'vue';

type __VLS_Props = {
    /** The error as the page explains it: what happened in plain words, and what was actually said (null: the same). */
    explained: {
        text: string;
        details: string | null;
    };
    /** Said first: what was being done ("Could not open Field notes."). */
    lead?: string;
    /** A banner across the page (the default), or a line inside a panel or dialog. */
    inline?: boolean;
    /** The disclosure's word, in the page's language: Details, if not given. */
    detailsLabel?: string;
};
declare const __VLS_template: () => {
    __VLS_Slots: {
        default?: (props: {}) => any;
    };
};
type __VLS_Slots = ReturnType<typeof __VLS_template>['__VLS_Slots'];
declare const __VLS_base: vue.DefineComponent<__VLS_Props, {}, {}, {}, {}, vue.ComponentOptionsMixin, vue.ComponentOptionsMixin, {}, string, vue.PublicProps, Readonly<__VLS_Props> & Readonly<{}>, {}, {}, {}, {}, string, vue.ComponentProvideOptions, false, {}, any>;
declare const __VLS_export: __VLS_WithSlots<typeof __VLS_base, __VLS_Slots>;
declare const _default: typeof __VLS_export;

type __VLS_WithSlots<T, S> = T & {
    new (): {
        $slots: S;
    };
};

export { _default as default };
