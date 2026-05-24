/**
 * Binary file detection.
 *
 * Detects binary files by checking for null bytes in content buffers,
 * and computes size-change information for binary file comparisons.
 */

export function isBinary(buffer: Buffer): boolean {
  for (let i = 0; i < buffer.length; i++) {
    if (buffer[i] === 0) {
      return true;
    }
  }
  return false;
}

export function getBinaryChangeInfo(
  oldBuf: Buffer,
  newBuf: Buffer,
): { oldSize: number; newSize: number; byteDelta: number } {
  const oldSize = oldBuf.length;
  const newSize = newBuf.length;
  return {
    oldSize,
    newSize,
    byteDelta: newSize - oldSize,
  };
}
