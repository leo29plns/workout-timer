/** The cue volume can be changed from the workout screen: applied to the next
 *  cue, kept for the next workout, without touching the other sound settings. */

import React from 'react';
import { fireEvent, render, screen, userEvent, waitFor } from '@testing-library/react-native';
import { SafeAreaProvider } from 'react-native-safe-area-context';

jest.mock('@react-native-async-storage/async-storage', () =>
  require('@react-native-async-storage/async-storage/jest/async-storage-mock')
);
jest.mock('../../audio/AudioEngine', () => ({
  AudioEngine: { setVolume: jest.fn(), playTick: jest.fn(() => Promise.resolve()) },
}));
const mockSlider = { available: false };
jest.mock('live-timer', () => ({
  get hasSystemVolumeSlider() {
    return mockSlider.available;
  },
  SystemVolumeSlider: () => {
    const { View } = require('react-native');
    return <View testID="system-volume" />;
  },
}));

import { CueVolumeControl } from '../CueVolumeControl';
import { AudioEngine } from '../../audio/AudioEngine';
import { loadSettings, saveSettings } from '../../storage/storage';
import { DEFAULT_SETTINGS } from '../../constants/defaultTimers';

const METRICS = {
  frame: { x: 0, y: 0, width: 390, height: 844 },
  insets: { top: 47, left: 0, right: 0, bottom: 34 },
};

it('applies, stores and samples a new volume, and closes on Done', async () => {
  await saveSettings({
    ...DEFAULT_SETTINGS,
    sounds: { ...DEFAULT_SETTINGS.sounds, workStart: 'bell', volume: 80 },
  });
  const user = userEvent.setup();
  await render(
    <SafeAreaProvider initialMetrics={METRICS}>
      <CueVolumeControl />
    </SafeAreaProvider>
  );

  await user.press(await screen.findByRole('button', { name: 'Volume' }));
  expect(screen.queryByText('Phone volume')).toBeNull();
  await fireEvent(screen.getByLabelText('Volume, 80 percent'), 'accessibilityAction', {
    nativeEvent: { actionName: 'decrement' },
  });

  expect(AudioEngine.setVolume).toHaveBeenLastCalledWith(75);
  expect(screen.getByLabelText('Volume, 75 percent')).toBeTruthy();
  await waitFor(() => expect(AudioEngine.playTick).toHaveBeenCalledTimes(1));
  expect((await loadSettings()).sounds).toMatchObject({ volume: 75, workStart: 'bell' });

  await user.press(screen.getByRole('button', { name: 'Done' }));
  expect(screen.queryByLabelText('Volume, 75 percent')).toBeNull();
});

it("offers the phone's own output volume where the binary has Apple's slider", async () => {
  mockSlider.available = true;
  const user = userEvent.setup();
  await render(
    <SafeAreaProvider initialMetrics={METRICS}>
      <CueVolumeControl />
    </SafeAreaProvider>
  );
  await user.press(await screen.findByRole('button', { name: 'Volume' }));
  expect(screen.getByText('Phone volume')).toBeTruthy();
  expect(screen.getByTestId('system-volume')).toBeTruthy();
});
