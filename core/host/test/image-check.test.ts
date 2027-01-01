// The one check of an image the app adds (0108, 0976): known by its bytes, not its name; cleaned where a format here
// cleans its kind (HEIC and AVIF too, and TIFF: 1147); left out where none does (a camera's raw file) or its details could not be found; kept as
// it came where it is no image, or one that carries no details (BMP). Every way the app adds files goes through it.
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { execFileSync } from 'node:child_process';
import { existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { startHost, type RunningHost } from './kuraa-host.js';
import { DAMAGED, imageKindOf, NOT_CLEANED } from '../src/image-check.js';

// A 16×16 JPEG and HEIC a Mac's ImageIO made, saying a camera (SecretCam), when and where (52°31′12″ N).
const JPEG = Buffer.from('/9j/4QDWRXhpZgAATU0AKgAAAAgABAEPAAIAAAAKAAAAPgEQAAIAAAAMAAAASAEyAAIAAAAUAAAAVIglAAQAAAABAAAAaAAAAABTZWNyZXRDYW0ATW9kZWwgWDkwMDAAMjAyNjoxMjoyMCAxMDowMDowMAAABAABAAIAAAACTgAAAAACAAUAAAADAAAAngADAAIAAAACRQAAAAAEAAUAAAADAAAAtgAAAAAAAAA0AAAAAQAAAB8AAAABAAAADAAAAAEAAAANAAAAAQAAABgAAAABAAAAAAAAAAH/4AAQSkZJRgABAQAASABIAAD/4QBMRXhpZgAATU0AKgAAAAgAAYdpAAQAAAABAAAAGgAAAAAAA6ABAAMAAAABAAEAAKACAAQAAAABAAAAEKADAAQAAAABAAAAEAAAAAD/7QA4UGhvdG9zaG9wIDMuMAA4QklNBAQAAAAAAAA4QklNBCUAAAAAABDUHYzZjwCyBOmACZjs+EJ+/8AAEQgAEAAQAwEiAAIRAQMRAf/EAB8AAAEFAQEBAQEBAAAAAAAAAAABAgMEBQYHCAkKC//EALUQAAIBAwMCBAMFBQQEAAABfQECAwAEEQUSITFBBhNRYQcicRQygZGhCCNCscEVUtHwJDNicoIJChYXGBkaJSYnKCkqNDU2Nzg5OkNERUZHSElKU1RVVldYWVpjZGVmZ2hpanN0dXZ3eHl6g4SFhoeIiYqSk5SVlpeYmZqio6Slpqeoqaqys7S1tre4ubrCw8TFxsfIycrS09TV1tfY2drh4uPk5ebn6Onq8fLz9PX29/j5+v/EAB8BAAMBAQEBAQEBAQEAAAAAAAABAgMEBQYHCAkKC//EALURAAIBAgQEAwQHBQQEAAECdwABAgMRBAUhMQYSQVEHYXETIjKBCBRCkaGxwQkjM1LwFWJy0QoWJDThJfEXGBkaJicoKSo1Njc4OTpDREVGR0hJSlNUVVZXWFlaY2RlZmdoaWpzdHV2d3h5eoKDhIWGh4iJipKTlJWWl5iZmqKjpKWmp6ipqrKztLW2t7i5usLDxMXGx8jJytLT1NXW19jZ2uLj5OXm5+jp6vLz9PX29/j5+v/bAEMAAgICAgICAwICAwUDAwMFBgUFBQUGCAYGBgYGCAoICAgICAgKCgoKCgoKCgwMDAwMDA4ODg4ODw8PDw8PDw8PD//bAEMBAgICBAQEBwQEBxALCQsQEBAQEBAQEBAQEBAQEBAQEBAQEBAQEBAQEBAQEBAQEBAQEBAQEBAQEBAQEBAQEBAQEP/dAAQAAf/aAAwDAQACEQMRAD8A+APCnwq+5+5/Svpnwn8Kfufuf0r6T8J/Cr7n7n9K+mvCnwp+5+59O1ehxj4wb++L6Nvj1/D/AHnY/9k=', 'base64');
const HEIC = Buffer.from('AAAAJGZ0eXBoZWljAAAAAG1pZjFNaVBybWlhZk1pSEJoZWljAAACCG1ldGEAAAAAAAAAIWhkbHIAAAAAAAAAAHBpY3QAAAAAAAAAAAAAAAAAAAAAJGRpbmYAAAAcZHJlZgAAAAAAAAABAAAADHVybCAAAAABAAAADnBpdG0AAAAAAAEAAABhaWluZgAAAAAAAwAAABVpbmZlAgAAAAABAABodmMxAAAAABVpbmZlAgAAAQACAABFeGlmAAAAAClpbmZlAgAAAQADAABtaW1lAGFwcGxpY2F0aW9uL3JkZit4bWwAAAAAKGlyZWYAAAAAAAAADmNkc2MAAgABAAEAAAAOY2RzYwADAAEAAQAAAOZpcHJwAAAAxWlwY28AAAATY29scm5jbHgAAgACAAaAAAAADGNsbGkAywBAAAAAFGlzcGUAAAAAAAAAEAAAABAAAAAJaXJvdAAAAAAQcGl4aQAAAAADCAgIAAAAcWh2Y0MBA3AAAACwAAAAAAAe8AD8/fj4AAALA6AAAQAXQAEMAf//A3AAAAMAsAAAAwAAAwAecCShAAEAI0IBAQNwAAADALAAAAMAAAMAHqAUIEHAkwziHuRZVNwICBgCogABAAlEAcBhcshEU2QAAAAZaXBtYQAAAAAAAAABAAEGgQIDBYaEAAAAOmlsb2MAAAAARAAAAwABAAAAAQAABGMAAABgAAIAAAABAAACPAAAANgAAwAAAAEAAAMUAAABTwAAAAFtZGF0AAAAAAAAApcAAAAGRXhpZgAATU0AKgAAAAgABAEPAAIAAAAKAAAAPgEQAAIAAAAMAAAASAEyAAIAAAAUAAAAVIglAAQAAAABAAAAaAAAAABTZWNyZXRDYW0ATW9kZWwgWDkwMDAAMjAyNjoxMjoyMCAxMDowMDowMAAABAABAAIAAAACTgAAAAACAAUAAAADAAAAngADAAIAAAACRQAAAAAEAAUAAAADAAAAtgAAAAAAAAA0AAAAAQAAAB8AAAABAAAEsAAAAGQAAAANAAAAAQAAABgAAAABAAAAAAAAAGQ8eDp4bXBtZXRhIHhtbG5zOng9ImFkb2JlOm5zOm1ldGEvIiB4OnhtcHRrPSJYTVAgQ29yZSA2LjAuMCI+CiAgIDxyZGY6UkRGIHhtbG5zOnJkZj0iaHR0cDovL3d3dy53My5vcmcvMTk5OS8wMi8yMi1yZGYtc3ludGF4LW5zIyI+CiAgICAgIDxyZGY6RGVzY3JpcHRpb24gcmRmOmFib3V0PSIiCiAgICAgICAgICAgIHhtbG5zOnhtcD0iaHR0cDovL25zLmFkb2JlLmNvbS94YXAvMS4wLyI+CiAgICAgICAgIDx4bXA6TW9kaWZ5RGF0ZT4yMDI2LTEyLTIwVDEwOjAwOjAwPC94bXA6TW9kaWZ5RGF0ZT4KICAgICAgPC9yZGY6RGVzY3JpcHRpb24+CiAgIDwvcmRmOlJERj4KPC94OnhtcG1ldGE+CgAAAFwoAa+jwoAqk+72J4TBJFvQZwPBGZBw6RVQt3O5Xhbj+eDPuVCmNX3ZJYe8hOdP/muanv8MvSPwIio1tf/9jJ8V86f9nJRu1L1gPrgVj//hgGD11nf9BYxODmK8HA==', 'base64');
/** A TIFF of one grey pixel saying its camera, as a scanner's is, or a camera's raw file. */
const TIFF = (() => {
  const camera = Buffer.from('SecretCam\0', 'latin1');
  const fields = [[256, 3, 1, 1], [257, 3, 1, 1], [258, 3, 1, 8], [259, 3, 1, 1], [262, 3, 1, 1], [271, 2, camera.length, 8], [273, 4, 1, 18], [277, 3, 1, 1], [279, 4, 1, 1]];
  const b = Buffer.alloc(20 + 2 + 12 * fields.length + 4);
  b.write('II*\0', 'latin1');
  b.writeUInt32LE(20, 4);
  camera.copy(b, 8);
  b[18] = 0x7f;
  b.writeUInt16LE(fields.length, 20);
  fields.forEach(([tag, type, count, value], i) => {
    const at = 22 + 12 * i;
    b.writeUInt16LE(tag!, at);
    b.writeUInt16LE(type!, at + 2);
    b.writeUInt32LE(count!, at + 4);
    b.writeUInt32LE(value!, at + 8);
  });
  return b;
})();
/** A BMP's header and a pixel: no place for details at all. */
const BMP = Buffer.concat([Buffer.from('BM'), Buffer.alloc(60, 1)]);
const git = (dir: string, ...args: string[]) => execFileSync('git', args, { cwd: dir, encoding: 'utf8' }).trim();

describe('an image the app adds', () => {
  it('is known by its bytes, whatever its name; SVG, which is text, by its name too', () => {
    expect(imageKindOf('photo.dat', JPEG)).toBe('jpg');
    expect(imageKindOf('IMG_0001.jpg', HEIC)).toBe('heic');
    expect(imageKindOf('scan', TIFF)).toBe('tiff');
    expect(imageKindOf('IMG_0003.DNG', TIFF)).toBe('raw');
    expect(imageKindOf('old.bmp', BMP)).toBe('bmp');
    expect(imageKindOf('notes.md', Buffer.from('<!-- a note -->\n<svg width="1"></svg>\n'))).toBeNull();
    expect(imageKindOf('a.svg', Buffer.from('<svg width="1"></svg>'))).toBe('svg');
    expect(imageKindOf('a.txt', Buffer.from('hello'))).toBeNull();
  });

  describe('through the host', () => {
    let dir: string;
    let running: RunningHost;
    beforeEach(async () => {
      dir = mkdtempSync(join(tmpdir(), 'kuraa-image-check-'));
      git(dir, 'init', '-q', '-b', 'main');
      git(dir, 'config', 'user.name', 'Test Host');
      git(dir, 'config', 'user.email', 'host@example.org');
      writeFileSync(join(dir, 'one.md'), '# One\n');
      git(dir, 'add', '-A');
      git(dir, 'commit', '-q', '-m', 'Initial');
      running = await startHost({ dir, timings: { flushMs: 150, idleCommitMs: 600, maxCommitMs: 5000, dropMs: 400 } });
    });
    afterEach(async () => {
      await running.close();
      rmSync(dir, { recursive: true, force: true });
    });
    const has = (path: string, s: string) => readFileSync(join(dir, path)).includes(Buffer.from(s, 'latin1'));

    it('made (an import, a component’s files): cleaned by its bytes, left out where it cannot be, else kept as it came', async () => {
      expect(JPEG.includes('SecretCam')).toBe(true);
      expect(HEIC.includes('SecretCam')).toBe(true);
      expect(TIFF.includes('SecretCam')).toBe(true);
      const svgNote = Buffer.from('<!-- a note -->\n<svg width="1"><metadata>mine</metadata></svg>\n');
      const made = await running.host.createFiles([
        { path: 'in/photo.dat', bytes: JPEG },
        { path: 'in/IMG_0001.HEIC', bytes: HEIC },
        { path: 'in/named-wrongly.jpg', bytes: HEIC },
        { path: 'in/scan.tiff', bytes: TIFF },
        { path: 'in/scan.dat', bytes: TIFF },
        { path: 'in/IMG_0003.dng', bytes: TIFF },
        { path: 'in/old.bmp', bytes: BMP },
        { path: 'in/note.md', bytes: svgNote },
        { path: 'in/broken.png', bytes: Buffer.from('not a picture') },
      ], { message: 'Import' });
      expect(made.created.sort()).toEqual(['in/IMG_0001.HEIC', 'in/named-wrongly.jpg', 'in/note.md', 'in/old.bmp', 'in/photo.dat', 'in/scan.dat', 'in/scan.tiff']);
      expect(made.skipped).toEqual([
        { path: 'in/IMG_0003.dng', why: NOT_CLEANED },
        { path: 'in/broken.png', why: DAMAGED },
      ]);
      for (const p of ['in/photo.dat', 'in/IMG_0001.HEIC', 'in/named-wrongly.jpg', 'in/scan.tiff', 'in/scan.dat']) expect(has(p, 'SecretCam'), p).toBe(false);
      // A HEIC blanked where it lies: as long as it was.
      expect(readFileSync(join(dir, 'in/IMG_0001.HEIC')).length).toBe(HEIC.length);
      expect(readFileSync(join(dir, 'in/old.bmp')).equals(BMP)).toBe(true);
      expect(readFileSync(join(dir, 'in/note.md')).equals(svgNote)).toBe(true);
      expect(existsSync(join(dir, 'in/IMG_0003.dng'))).toBe(false);
    });

    it('added or dropped into a folder: the same check', async () => {
      const files = [{ path: 'IMG_0002.heic', body: HEIC }, { path: 'scan.tif', body: TIFF }, { path: 'raw.nef', body: TIFF }];
      const head = Buffer.from(`${JSON.stringify({ files: files.map((f) => ({ path: f.path, size: f.body.length })) })}\n`);
      const res = await fetch(`${running.url}/api/folder-files?folder=`, { method: 'POST', headers: { authorization: `Bearer ${running.token}` }, body: new Uint8Array(Buffer.concat([head, ...files.map((f) => f.body)])) });
      expect(await res.json()).toMatchObject({ added: [{ path: 'IMG_0002.heic' }, { path: 'scan.tif' }], skipped: [{ path: 'raw.nef', why: NOT_CLEANED }] });
      for (const p of ['IMG_0002.heic', 'scan.tif']) expect(has(p, 'SecretCam'), p).toBe(false);
    });
  });
});
