// The types of plane-icon.mjs, for the unit test that regenerates the image and compares.
export declare const SIZE: number;
export declare const PIXEL_RATIO: number;
export declare function parsePath(d: string): [number, number][];
export declare function sdfAlpha(path: string): Uint8Array;
export declare function pngOf(alpha: Uint8Array, size?: number): Uint8Array;
export declare function planeIconModule(path: string): string;
export declare function airplanePath(pkg: string): string;
