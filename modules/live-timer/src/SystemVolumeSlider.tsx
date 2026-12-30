import { requireNativeView } from 'expo';
import React from 'react';
import { Platform, type ColorValue, type StyleProp, type ViewStyle } from 'react-native';

import LiveTimerModule from './LiveTimerModule';

type Props = { color: ColorValue; style?: StyleProp<ViewStyle> };

// iOS only. The function is missing in jest and in a binary built before the
// slider existed (an update can reach one), where the view would not load.
export const hasSystemVolumeSlider: boolean =
  Platform.OS === 'ios' &&
  typeof LiveTimerModule.hasVolumeSlider === 'function' &&
  LiveTimerModule.hasVolumeSlider();

const NativeSlider = hasSystemVolumeSlider ? requireNativeView<Props>('LiveTimerModule') : null;

// The phone's output volume (Apple's own slider). Renders nothing where
// `hasSystemVolumeSlider` is false.
export function SystemVolumeSlider(props: Props) {
  return NativeSlider ? <NativeSlider {...props} /> : null;
}
