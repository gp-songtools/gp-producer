import { describe, expect, it } from 'vitest';
import { allowedUrl, cleanName, extensionFor } from './gp-download-helper/rules.js';

describe('allowedUrl', () => {
  it('allows https links on Google hosts only', () => {
    expect(allowedUrl('https://flow.google.com/asb/abc=s1600-rw')).toBe(true);
    expect(allowedUrl('https://lh3.googleusercontent.com/x')).toBe(true);
    expect(allowedUrl('http://flow.google.com/x')).toBe(false);
    expect(allowedUrl('https://evil.example.com/flow.google.com')).toBe(false);
    expect(allowedUrl('https://flow.google.com.evil.com/x')).toBe(false);
    expect(allowedUrl('javascript:alert(1)')).toBe(false);
    expect(allowedUrl('not a url')).toBe(false);
  });
});

describe('cleanName', () => {
  it('keeps a file tag and drops the extension', () => expect(cleanName('02_Verse1_20-32.mp4')).toBe('02_Verse1_20-32'));
  it('cannot escape the folder or use odd characters', () => {
    expect(cleanName('../../etc/passwd')).toBe('etc_passwd');
    expect(cleanName('a/b\\c:d*e')).toBe('a_b_c_d_e');
    expect(cleanName('')).toBe('clip');
    expect(cleanName(undefined)).toBe('clip');
    expect(cleanName('x'.repeat(300)).length).toBe(80);
  });
});

describe('extensionFor', () => {
  it('accepts videos and rejects images or unknown types', () => {
    expect(extensionFor('video/mp4')).toBe('mp4');
    expect(extensionFor('video/mp4; codecs="avc1"')).toBe('mp4');
    expect(extensionFor('video/webm')).toBe('webm');
    expect(extensionFor('image/jpeg')).toBeNull();
    expect(extensionFor('text/html')).toBeNull();
    expect(extensionFor('')).toBeNull();
  });
});
