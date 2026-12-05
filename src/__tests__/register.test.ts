import { describe, it, expect, beforeEach, vi } from 'vitest';
import { VersionSwitcher } from '../components/VersionSwitcher';
import { ADDON_ID, TOOL_ID } from '../constants';

// vi.hoisted runs before imports, so the mocks exist when the factory
// executes during the import of register.ts.
const { mockRegister, mockAdd } = vi.hoisted(() => ({
  mockRegister: vi.fn(),
  mockAdd: vi.fn(),
}));

vi.mock('storybook/manager-api', () => ({
  addons: { register: mockRegister, add: mockAdd },
  types: { TOOL: 'tool' },
}));

// Importing register.ts runs addons.register() as a side effect.
import '../register';

// Snapshot the import-time call before any test clears the mocks.
const registerCalls = mockRegister.mock.calls.slice();
const registerCallback = registerCalls[0][1] as () => void;

describe('register', () => {
  beforeEach(() => {
    mockAdd.mockClear();
  });

  it('registers the addon under ADDON_ID', () => {
    expect(registerCalls).toHaveLength(1);
    expect(registerCalls[0][0]).toBe(ADDON_ID);
    expect(typeof registerCallback).toBe('function');
  });

  it('adds the version tool when Storybook invokes the register callback', () => {
    registerCallback();

    expect(mockAdd).toHaveBeenCalledTimes(1);
    expect(mockAdd).toHaveBeenCalledWith(TOOL_ID, {
      type: 'tool',
      title: 'Version Addon',
      render: VersionSwitcher,
    });
  });

  it('registers the tool under TOOL_ID', () => {
    registerCallback();

    expect(mockAdd.mock.calls[0][0]).toBe(TOOL_ID);
  });
});
