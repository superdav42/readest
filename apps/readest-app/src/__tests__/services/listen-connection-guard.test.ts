import { afterEach, describe, expect, it } from 'vitest';
import { connectionKind } from '@/services/listen/connection';
import { downloadOrder } from '@/services/tts/voiceOffline';

const setConnection = (value: unknown) =>
  Object.defineProperty(navigator, 'connection', { value, configurable: true });

describe('connectionKind', () => {
  afterEach(() => setConnection(undefined));

  it('maps navigator.connection shapes', () => {
    setConnection({ type: 'wifi' });
    expect(connectionKind()).toBe('unmetered');
    setConnection({ type: 'ethernet' });
    expect(connectionKind()).toBe('unmetered');
    setConnection({ type: 'cellular' });
    expect(connectionKind()).toBe('cellular');
    setConnection({ type: 'wifi', saveData: true });
    expect(connectionKind()).toBe('cellular');
    setConnection({ effectiveType: '4g' });
    expect(connectionKind()).toBe('unknown');
    setConnection(undefined);
    expect(connectionKind()).toBe('unknown');
  });
});

describe('downloadOrder', () => {
  it('starts at the track being heard, then wraps', () => {
    expect(downloadOrder([0, 1, 2, 3, 4], 2)).toEqual([2, 3, 4, 0, 1]);
    expect(downloadOrder([0, 1, 2], 0)).toEqual([0, 1, 2]);
    expect(downloadOrder([0, 1, 2], 9)).toEqual([0, 1, 2]);
  });
});
