import { describe, it, expect } from 'vitest';
import path from 'path';
import { fileURLToPath } from 'url';
import { managerEntries } from '../preset';
import {
  ADDON_ID,
  TOOL_ID,
  SELECTED_VERSION_PARAM_KEY,
  VERSIONS_URL,
} from '../constants';

describe('managerEntries', () => {
  it('appends the register entry to an empty entry list', () => {
    const expected = path.resolve(
      path.dirname(fileURLToPath(import.meta.url)),
      '..',
      'register.js'
    );
    const entries = managerEntries([]);
    expect(entries).toHaveLength(1);
    expect(entries[0]).toBe(expected);
  });

  it('preserves existing entries and appends register.js last', () => {
    const entries = managerEntries(['existing-entry.js']);
    expect(entries).toHaveLength(2);
    expect(entries[0]).toBe('existing-entry.js');
    expect(entries[1].endsWith('register.js')).toBe(true);
  });

  it('defaults to an empty entry list', () => {
    const entries = managerEntries();
    expect(entries).toHaveLength(1);
    expect(entries[0].endsWith('register.js')).toBe(true);
  });

  it('does not mutate the input array', () => {
    const input: string[] = ['a.js'];
    const entries = managerEntries(input);
    expect(input).toEqual(['a.js']);
    expect(entries).not.toBe(input);
  });
});

describe('addon constants', () => {
  it('derives the tool id from the addon id', () => {
    expect(ADDON_ID).toBe('storybook-addon-semver');
    expect(TOOL_ID).toBe(`${ADDON_ID}/tool`);
  });

  it('points the version manifest at the root storybook', () => {
    expect(VERSIONS_URL).toBe('/root/versions.json');
    expect(SELECTED_VERSION_PARAM_KEY).toBe('storybook-selected-version');
  });
});
