/** Short git SHA of the build, injected by vite.config.ts. */
declare const __BUILD_ID__: string;

declare module 'virtual:reference-gallery' {
  export type ReferenceImageKind = 'photograph' | 'measured';

  export interface ReferenceImageEntry {
    readonly kind: ReferenceImageKind;
    readonly file: string;
    readonly url: string;
    readonly title: string;
    readonly compareWith: string;
    readonly source: string;
    readonly credit: string;
    readonly caveats: string;
  }

  export const REFERENCE_GALLERY: Readonly<Record<string, readonly ReferenceImageEntry[]>>;
}
