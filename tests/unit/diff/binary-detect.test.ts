import { describe, it, expect } from 'vitest';
import { isBinary, getBinaryChangeInfo } from '@/diff/binary-detect';

describe('isBinary', () => {
  it('returns false for text buffer', () => {
    expect(isBinary(Buffer.from('hello world', 'utf-8'))).toBe(false);
  });

  it('returns false for empty buffer', () => {
    expect(isBinary(Buffer.from(''))).toBe(false);
  });

  it('returns false for buffer with only printable characters', () => {
    expect(isBinary(Buffer.from('const x = 1;\nconsole.log(x);', 'utf-8'))).toBe(false);
  });

  it('returns true for buffer with null byte at start', () => {
    const buf = Buffer.alloc(10);
    buf[0] = 0;
    buf.fill(0x41, 1);
    expect(isBinary(buf)).toBe(true);
  });

  it('returns true for buffer with null byte in middle', () => {
    const buf = Buffer.alloc(10);
    buf.fill(0x41);
    buf[5] = 0;
    expect(isBinary(buf)).toBe(true);
  });

  it('returns true for buffer with null byte at end', () => {
    const buf = Buffer.alloc(10);
    buf.fill(0x41);
    buf[9] = 0;
    expect(isBinary(buf)).toBe(true);
  });

  it('returns true for binary file content (PNG header-like)', () => {
    const buf = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0x00]);
    expect(isBinary(buf)).toBe(true);
  });
});

describe('getBinaryChangeInfo', () => {
  it('returns correct oldSize, newSize, and byteDelta for larger new buffer', () => {
    const oldBuf = Buffer.alloc(100);
    const newBuf = Buffer.alloc(150);
    const info = getBinaryChangeInfo(oldBuf, newBuf);
    expect(info.oldSize).toBe(100);
    expect(info.newSize).toBe(150);
    expect(info.byteDelta).toBe(50);
  });

  it('returns negative byteDelta when new is smaller', () => {
    const oldBuf = Buffer.alloc(200);
    const newBuf = Buffer.alloc(50);
    const info = getBinaryChangeInfo(oldBuf, newBuf);
    expect(info.byteDelta).toBe(-150);
  });

  it('returns zero byteDelta for same size buffers', () => {
    const buf = Buffer.alloc(64);
    const info = getBinaryChangeInfo(buf, buf);
    expect(info.byteDelta).toBe(0);
  });
});
