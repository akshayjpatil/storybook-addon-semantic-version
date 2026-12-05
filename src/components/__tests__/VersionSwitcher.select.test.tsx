import React from 'react';
import { render, screen, waitFor, fireEvent } from '@testing-library/react';
import { beforeEach, afterEach, describe, expect, it, vi } from 'vitest';
import { VersionSwitcher } from '../VersionSwitcher';
import { SELECTED_VERSION_PARAM_KEY, VERSIONS_URL } from '../../constants';

const MANIFEST = ['1.0.0', '2.0.0', '1.3.0'];

function manifestResponse(versions: unknown) {
  return { ok: true, json: async () => versions };
}

function stubManifestFetch(versions: unknown = MANIFEST) {
  vi.stubGlobal(
    'fetch',
    vi.fn().mockImplementation(async (url: string) => {
      if (url === VERSIONS_URL) return manifestResponse(versions);
      throw new Error(`unexpected fetch: ${url}`);
    })
  );
}

describe('VersionSwitcher manifest loading', () => {
  beforeEach(() => {
    localStorage.clear();
    vi.restoreAllMocks();
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it('filters out invalid semver entries from the manifest', async () => {
    stubManifestFetch(['2.0.0', 'not-a-version', '1.0.0', '1.0', 'latest']);
    render(<VersionSwitcher />);
    const select = await screen.findByRole('combobox', { name: 'Storybook version' });
    expect(screen.getAllByRole('option').map((o) => (o as HTMLOptionElement).value)).toEqual([
      '2.0.0',
      '1.0.0',
    ]);
    expect((select as HTMLSelectElement).value).toBe('2.0.0');
  });

  it('keeps a v-prefixed version: semver treats "v3.0.0" as valid', async () => {
    stubManifestFetch(['2.0.0', 'v3.0.0', '1.0.0']);
    render(<VersionSwitcher />);
    await screen.findByRole('combobox', { name: 'Storybook version' });
    expect(screen.getAllByRole('option').map((o) => (o as HTMLOptionElement).value)).toEqual([
      'v3.0.0',
      '2.0.0',
      '1.0.0',
    ]);
  });

  it('does not render when the manifest responds non-OK', async () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue({ ok: false, status: 404 }));
    const { container } = render(<VersionSwitcher />);
    await waitFor(() => expect(fetch).toHaveBeenCalledWith(VERSIONS_URL));
    await waitFor(() => expect(warn).toHaveBeenCalledWith('Could not load versions.json'));
    expect(container.querySelector('select')).toBeNull();
    warn.mockRestore();
  });

  it('does not render when the manifest JSON is not an array', async () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
    stubManifestFetch({ versions: ['1.0.0'] });
    const { container } = render(<VersionSwitcher />);
    await waitFor(() => expect(fetch).toHaveBeenCalledWith(VERSIONS_URL));
    await waitFor(() => expect(warn).toHaveBeenCalledWith('Could not load versions.json'));
    expect(container.querySelector('select')).toBeNull();
    warn.mockRestore();
  });

  it('keeps a valid stored selection instead of auto-selecting the latest', async () => {
    localStorage.setItem(SELECTED_VERSION_PARAM_KEY, '1.0.0');
    stubManifestFetch();
    render(<VersionSwitcher />);
    const select = await screen.findByRole('combobox', { name: 'Storybook version' });
    await waitFor(() =>
      expect(localStorage.getItem(SELECTED_VERSION_PARAM_KEY)).toBe('1.0.0')
    );
    expect((select as HTMLSelectElement).value).toBe('1.0.0');
  });

  it('replaces a stored selection that is no longer in the manifest with the latest', async () => {
    localStorage.setItem(SELECTED_VERSION_PARAM_KEY, '9.9.9');
    stubManifestFetch();
    render(<VersionSwitcher />);
    const select = await screen.findByRole('combobox', { name: 'Storybook version' });
    await waitFor(() =>
      expect(localStorage.getItem(SELECTED_VERSION_PARAM_KEY)).toBe('2.0.0')
    );
    expect((select as HTMLSelectElement).value).toBe('2.0.0');
  });

  it('marks only the latest option with "(latest)"', async () => {
    stubManifestFetch();
    render(<VersionSwitcher />);
    await screen.findByRole('combobox', { name: 'Storybook version' });
    const options = screen.getAllByRole('option');
    expect(options.map((o) => o.textContent)).toEqual([
      '2.0.0 (latest)',
      '1.3.0',
      '1.0.0',
    ]);
  });
});

describe('VersionSwitcher switching', () => {
  beforeEach(() => {
    localStorage.clear();
    vi.restoreAllMocks();
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  function stubFetchWithProbe(
    probe: (method: string) => { ok: boolean; status: number } | Promise<never>
  ) {
    vi.stubGlobal(
      'fetch',
      vi.fn().mockImplementation(async (url: string, init?: { method?: string }) => {
        if (url === VERSIONS_URL) return manifestResponse(MANIFEST);
        const method = init?.method ?? 'GET';
        const result = probe(method);
        return result instanceof Promise ? result : { ok: result.ok, status: result.status };
      })
    );
  }

  it('switches to a version whose build exists (HEAD ok)', async () => {
    stubFetchWithProbe(() => ({ ok: true, status: 200 }));
    render(<VersionSwitcher />);
    const select = await screen.findByRole('combobox', { name: 'Storybook version' });
    await waitFor(() =>
      expect(localStorage.getItem(SELECTED_VERSION_PARAM_KEY)).toBe('2.0.0')
    );

    fireEvent.change(select, { target: { value: '1.3.0' } });
    await waitFor(() =>
      expect(localStorage.getItem(SELECTED_VERSION_PARAM_KEY)).toBe('1.3.0')
    );
    expect(fetch).toHaveBeenCalledWith('/storybooks/1.3.0/iframe.html', { method: 'HEAD' });
  });

  it('falls back to GET when the build probe HEAD returns 405', async () => {
    const seenMethods: string[] = [];
    stubFetchWithProbe((method) => {
      seenMethods.push(method);
      return method === 'HEAD' ? { ok: false, status: 405 } : { ok: true, status: 200 };
    });
    render(<VersionSwitcher />);
    const select = await screen.findByRole('combobox', { name: 'Storybook version' });
    await waitFor(() =>
      expect(localStorage.getItem(SELECTED_VERSION_PARAM_KEY)).toBe('2.0.0')
    );

    fireEvent.change(select, { target: { value: '1.0.0' } });
    await waitFor(() =>
      expect(localStorage.getItem(SELECTED_VERSION_PARAM_KEY)).toBe('1.0.0')
    );
    expect(seenMethods).toEqual(['HEAD', 'GET']);
  });

  it('blocks the switch and warns when the version build is missing', async () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
    stubFetchWithProbe(() => ({ ok: false, status: 404 }));
    render(<VersionSwitcher />);
    const select = await screen.findByRole('combobox', { name: 'Storybook version' });
    await waitFor(() =>
      expect(localStorage.getItem(SELECTED_VERSION_PARAM_KEY)).toBe('2.0.0')
    );

    fireEvent.change(select, { target: { value: '1.3.0' } });
    await waitFor(() =>
      expect(warn).toHaveBeenCalledWith(
        'Version build not found for v1.3.0. Build and serve /storybooks/<version> before switching.'
      )
    );
    expect((select as HTMLSelectElement).value).toBe('2.0.0');
    expect(localStorage.getItem(SELECTED_VERSION_PARAM_KEY)).toBe('2.0.0');
    warn.mockRestore();
  });

  it('blocks the switch and warns when the build probe throws', async () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
    stubFetchWithProbe(() => Promise.reject(new Error('network down')) as never);
    render(<VersionSwitcher />);
    const select = await screen.findByRole('combobox', { name: 'Storybook version' });
    await waitFor(() =>
      expect(localStorage.getItem(SELECTED_VERSION_PARAM_KEY)).toBe('2.0.0')
    );

    fireEvent.change(select, { target: { value: '1.0.0' } });
    await waitFor(() =>
      expect(warn).toHaveBeenCalledWith(
        expect.stringContaining('Version build not found for v1.0.0')
      )
    );
    expect(localStorage.getItem(SELECTED_VERSION_PARAM_KEY)).toBe('2.0.0');
    warn.mockRestore();
  });
});
