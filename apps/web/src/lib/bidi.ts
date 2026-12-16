/**
 * Bidirectional text isolation for user content (O-101: English interface, content in any
 * language). In JSX children use <bdi> or dir="auto". Inside a translated sentence, wrap the
 * value with isolate(): the Unicode FIRST STRONG ISOLATE … POP DIRECTIONAL ISOLATE marks keep
 * an Arabic name from reordering the English words around it.
 */
export function isolate(value: string): string {
  return `⁨${value}⁩`;
}
