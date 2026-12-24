import type { Astra, AstraOptions } from "./api";
export type * from "./api";
declare global {
    interface Window {
        startAstraSurface?: (config: AstraOptions) => Promise<Astra>;
    }
}
/** A new, isolated document for each mount. No global CSS, shared history or storage. */
export declare function mountAstra(container: HTMLElement, options?: AstraOptions): Promise<Astra>;
/** Use on a dedicated full-viewport page. The embedded version leaves parent styles untouched. */
export declare function mountAstraPage(options?: AstraOptions): Promise<Astra>;
