import { describe, expect, it } from 'vitest';
import { cleanName, extensionFor, parseVideoRequest, pickVideo, wholeFileUrl } from './gp-download-helper/rules.js';

// Shaped like a real Flow video request (values made up).
const video = (over = '') =>
  `https://rr2---sn-abc123-5f.googlevideo.com/videoplayback?expire=1796028093&id=3a07ddef4b3c7662&itag=22&source=contrib_service_ai_sandbox&begin=0&dur=12.074&mime=video%2Fmp4&sig=AAA${over}`;

describe('parseVideoRequest', () => {
  it("recognises a video Flow loads and reads its id and length", () => {
    expect(parseVideoRequest(video(), 'https://flow.google.com')).toEqual({ id: '3a07ddef4b3c7662', dur: 12.074, mime: 'video/mp4', source: 'contrib_service_ai_sandbox' });
  });
  it("accepts Flow's videos even when the initiator is missing, via the ai sandbox source", () => {
    expect(parseVideoRequest(video(), undefined)).not.toBeNull();
  });
  it('ignores other pages’ videos, images, other hosts and non-https', () => {
    expect(parseVideoRequest(video().replace('contrib_service_ai_sandbox', 'youtube'), 'https://www.youtube.com')).toBeNull();
    expect(parseVideoRequest(video().replace('video%2Fmp4', 'audio%2Fmp4'), 'https://flow.google.com')).toBeNull();
    expect(parseVideoRequest('https://evil.example.com/videoplayback?id=1&mime=video%2Fmp4', 'https://flow.google.com')).toBeNull();
    expect(parseVideoRequest(video().replace('https:', 'http:'), 'https://flow.google.com')).toBeNull();
    expect(parseVideoRequest('not a url', 'https://flow.google.com')).toBeNull();
  });
});

describe('wholeFileUrl', () => {
  it('drops partial-read parameters and keeps the signed ones', () => {
    const u = new URL(wholeFileUrl(video('&range=0-1000&rn=3&cpn=xyz')));
    expect(u.searchParams.get('range')).toBeNull();
    expect(u.searchParams.get('rn')).toBeNull();
    expect(u.searchParams.get('sig')).toBe('AAA');
    expect(u.searchParams.get('id')).toBe('3a07ddef4b3c7662');
  });
});

describe('pickVideo', () => {
  const v = (id, dur, t) => ({ id, dur, t, url: `u${id}`, mime: 'video/mp4' });
  it('takes the newest clip of about the right length that appeared after the send', () => {
    const list = [v('old', 12, 100), v('a', 12.07, 1000), v('b', 12.1, 2000), v('short', 6, 3000)];
    expect(pickVideo(list, 500, 12).id).toBe('b');
  });
  it('ignores clips seen before the send, and clips of the wrong length', () => {
    expect(pickVideo([v('old', 12, 100)], 500, 12)).toBeNull();
    expect(pickVideo([v('x', 15, 1000)], 500, 12)).toBeNull();
  });
  it('is null for an empty list', () => expect(pickVideo([], 0, 12)).toBeNull());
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
  it('accepts videos and rejects the rest', () => {
    expect(extensionFor('video/mp4')).toBe('mp4');
    expect(extensionFor('video/webm')).toBe('webm');
    expect(extensionFor('image/jpeg')).toBeNull();
    expect(extensionFor('')).toBeNull();
  });
});
