export const MAX_LONG_EDGE_PX = 1600;

type Size = { width: number; height: number };

// Returns the target size, or null when the photo is already small enough to upload as is.
export function resizeTarget(size: Size, maxLongEdge: number = MAX_LONG_EDGE_PX): Size | null {
  const longEdge = Math.max(size.width, size.height);
  if (longEdge <= maxLongEdge) return null;
  const scale = maxLongEdge / longEdge;
  return {
    width: Math.round(size.width * scale),
    height: Math.round(size.height * scale),
  };
}
