import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import fs from 'fs';
import os from 'os';
import path from 'path';
import {
  copyDirIfNotExists,
  deduplicateAssets,
  getNpmCommand,
  updateVersionsList,
  generateRefs,
} from '../build-storybooks';

describe('updateVersionsList', () => {
  it('adds a new version and sorts newest-first', () => {
    expect(updateVersionsList(['1.0.0', '1.5.0'], '2.0.0')).toEqual([
      '2.0.0',
      '1.5.0',
      '1.0.0',
    ]);
  });

  it('adds the first version to an empty list', () => {
    expect(updateVersionsList([], '1.0.0')).toEqual(['1.0.0']);
  });

  it('does not duplicate a version that is already listed', () => {
    const existing = ['2.0.0', '1.5.0', '1.0.0'];
    const updated = updateVersionsList(existing, '1.5.0');
    expect(updated).toEqual(existing);
    expect(updated).not.toBe(existing);
  });

  it('orders pre-releases below their stable release', () => {
    expect(updateVersionsList(['1.0.0'], '1.0.0-rc.1')).toEqual([
      '1.0.0',
      '1.0.0-rc.1',
    ]);
    expect(updateVersionsList(['1.0.0-rc.1'], '1.1.0')).toEqual([
      '1.1.0',
      '1.0.0-rc.1',
    ]);
  });

  it('preserves build metadata on versions', () => {
    expect(updateVersionsList(['1.0.0'], '1.0.1+build.5')).toEqual([
      '1.0.1+build.5',
      '1.0.0',
    ]);
  });
});

describe('generateRefs', () => {
  it('uses v-prefixed keys, /storybooks/ urls, and disabled collapsed entries', () => {
    const refs = generateRefs(['2.0.0', '1.0.0']);
    expect(Object.keys(refs)).toEqual(['v2.0.0', 'v1.0.0']);
    expect(refs['v2.0.0']).toEqual({
      title: 'v2.0.0',
      url: '/storybooks/2.0.0/',
      expanded: false,
      disabled: true,
    });
    expect(refs['v1.0.0']).toEqual({
      title: 'v1.0.0',
      url: '/storybooks/1.0.0/',
      expanded: false,
      disabled: true,
    });
  });

  it('returns an empty map for an empty version list', () => {
    expect(generateRefs([])).toEqual({});
  });
});

describe('getNpmCommand default', () => {
  it('uses the current platform when no argument is given', () => {
    expect(getNpmCommand()).toBe(process.platform === 'win32' ? 'npm.cmd' : 'npm');
  });
});

describe('copyDirIfNotExists extra cases', () => {
  let tmpDir: string;

  beforeEach(() => {
    tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'sb-copy-test-'));
  });

  afterEach(() => {
    fs.rmSync(tmpDir, { recursive: true, force: true });
  });

  it('merges into an existing directory tree without touching existing files', () => {
    const src = path.join(tmpDir, 'src');
    fs.mkdirSync(path.join(src, 'sub'), { recursive: true });
    fs.writeFileSync(path.join(src, 'sub', 'new.js'), 'new');
    fs.writeFileSync(path.join(src, 'top.js'), 'top');

    const dest = path.join(tmpDir, 'dest');
    fs.mkdirSync(path.join(dest, 'sub'), { recursive: true });
    fs.writeFileSync(path.join(dest, 'sub', 'old.js'), 'old');

    copyDirIfNotExists(src, dest);

    expect(fs.readFileSync(path.join(dest, 'sub', 'old.js'), 'utf-8')).toBe('old');
    expect(fs.readFileSync(path.join(dest, 'sub', 'new.js'), 'utf-8')).toBe('new');
    expect(fs.readFileSync(path.join(dest, 'top.js'), 'utf-8')).toBe('top');
  });

  it('creates the destination directory for an empty source directory', () => {
    const src = path.join(tmpDir, 'empty-src');
    fs.mkdirSync(src, { recursive: true });
    const dest = path.join(tmpDir, 'empty-dest');

    copyDirIfNotExists(src, dest);

    expect(fs.existsSync(dest)).toBe(true);
    expect(fs.readdirSync(dest)).toEqual([]);
  });
});

describe('deduplicateAssets extra cases', () => {
  let tmpDir: string;
  let sharedDir: string;

  beforeEach(() => {
    tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'sb-dedup-test-'));
    sharedDir = path.join(tmpDir, 'shared');
    fs.mkdirSync(sharedDir, { recursive: true });
  });

  afterEach(() => {
    fs.rmSync(tmpDir, { recursive: true, force: true });
  });

  it('handles the Storybook 11 shape: sb-preview is no longer emitted', () => {
    const outputDir = path.join(tmpDir, 'storybooks', '5.0.0');
    for (const dir of ['sb-manager', 'sb-addons', 'sb-common-assets']) {
      fs.mkdirSync(path.join(outputDir, dir), { recursive: true });
      fs.writeFileSync(path.join(outputDir, dir, 'chunk.js'), `content-${dir}`);
    }
    fs.writeFileSync(path.join(outputDir, 'index.html'), '<html></html>');

    expect(() => deduplicateAssets(outputDir, sharedDir)).not.toThrow();
    for (const dir of ['sb-manager', 'sb-addons', 'sb-common-assets']) {
      expect(fs.existsSync(path.join(outputDir, dir))).toBe(false);
      expect(fs.existsSync(path.join(sharedDir, dir, 'chunk.js'))).toBe(true);
    }
    expect(fs.existsSync(path.join(sharedDir, 'sb-preview'))).toBe(false);
  });

  it('merges framework dirs into a shared dir that already has files', () => {
    const outputDir = path.join(tmpDir, 'storybooks', '5.0.0');
    fs.mkdirSync(path.join(outputDir, 'sb-manager'), { recursive: true });
    fs.writeFileSync(path.join(outputDir, 'sb-manager', 'new.js'), 'new');
    fs.mkdirSync(path.join(sharedDir, 'sb-manager'), { recursive: true });
    fs.writeFileSync(path.join(sharedDir, 'sb-manager', 'old.js'), 'old');

    deduplicateAssets(outputDir, sharedDir);

    expect(fs.existsSync(path.join(outputDir, 'sb-manager'))).toBe(false);
    expect(fs.readFileSync(path.join(sharedDir, 'sb-manager', 'old.js'), 'utf-8')).toBe('old');
    expect(fs.readFileSync(path.join(sharedDir, 'sb-manager', 'new.js'), 'utf-8')).toBe('new');
  });

  it('keeps a pre-existing shared favicon and still removes the output copy', () => {
    const outputDir = path.join(tmpDir, 'storybooks', '5.0.0');
    fs.mkdirSync(outputDir, { recursive: true });
    fs.writeFileSync(path.join(outputDir, 'favicon.svg'), 'new-svg');
    fs.writeFileSync(path.join(sharedDir, 'favicon.svg'), 'old-svg');

    deduplicateAssets(outputDir, sharedDir);

    expect(fs.existsSync(path.join(outputDir, 'favicon.svg'))).toBe(false);
    expect(fs.readFileSync(path.join(sharedDir, 'favicon.svg'), 'utf-8')).toBe('old-svg');
  });

  it('does nothing (without throwing) when the output directory does not exist', () => {
    const outputDir = path.join(tmpDir, 'storybooks', 'missing');
    expect(() => deduplicateAssets(outputDir, sharedDir)).not.toThrow();
    expect(fs.readdirSync(sharedDir)).toEqual([]);
  });

  it('leaves HTML files other than index.html and iframe.html untouched', () => {
    const outputDir = path.join(tmpDir, 'storybooks', '5.0.0');
    fs.mkdirSync(outputDir, { recursive: true });
    const untouched = '<script src="sb-manager/keep.js"></script>';
    fs.writeFileSync(path.join(outputDir, 'other.html'), untouched);
    fs.writeFileSync(path.join(outputDir, 'index.html'), '<script src="sb-manager/x.js"></script>');

    deduplicateAssets(outputDir, sharedDir);

    expect(fs.readFileSync(path.join(outputDir, 'other.html'), 'utf-8')).toBe(untouched);
    expect(fs.readFileSync(path.join(outputDir, 'index.html'), 'utf-8')).toContain(
      'src="/shared/sb-manager/x.js"'
    );
  });
});
