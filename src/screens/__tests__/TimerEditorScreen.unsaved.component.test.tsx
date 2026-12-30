/**
 * Leaving the timer editor never drops changes silently: Back, the iOS swipe
 * and Duplicate ask first; an untouched editor just closes. Real navigator,
 * real storage (on the AsyncStorage mock), so the exits really happen.
 */

import React from 'react';
import { Alert, Text } from 'react-native';
import { act, fireEvent, render, screen, waitFor } from '@testing-library/react-native';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { GestureHandlerRootView, State } from 'react-native-gesture-handler';
import { fireGestureHandler, getByGestureTestId } from 'react-native-gesture-handler/jest-utils';
import { NavigationContainer, createNavigationContainerRef } from '@react-navigation/native';
import { createNativeStackNavigator } from '@react-navigation/native-stack';

jest.mock('@react-native-async-storage/async-storage', () =>
  require('@react-native-async-storage/async-storage/jest/async-storage-mock')
);

import TimerEditorScreen from '../TimerEditorScreen';
import { loadTimers, saveTimers } from '../../storage/storage';
import type { RootStackParamList, TimerConfig } from '../../types';

const METRICS = {
  frame: { x: 0, y: 0, width: 390, height: 844 },
  insets: { top: 47, left: 0, right: 0, bottom: 34 },
};
const TIMER: TimerConfig = {
  id: 'a',
  name: 'Tabata',
  kind: 'intervals',
  initialCountdown: 15,
  warmUp: 0,
  exercise: 20,
  rest: 10,
  sets: 8,
  recovery: 0,
  cycles: 1,
  coolDown: 0,
  createdAt: 1,
  updatedAt: 1,
};

const Stack = createNativeStackNavigator<RootStackParamList>();
let nav: ReturnType<typeof createNavigationContainerRef<RootStackParamList>>;
let alert: jest.SpyInstance;

const routeName = () => nav.getCurrentRoute()?.name;
const names = async () => (await loadTimers()).map((x) => x.name);

async function openEditor(params: RootStackParamList['TimerEditor']) {
  nav = createNavigationContainerRef<RootStackParamList>();
  await render(
    <GestureHandlerRootView>
      <SafeAreaProvider initialMetrics={METRICS}>
        <NavigationContainer ref={nav}>
          <Stack.Navigator screenOptions={{ headerShown: false }}>
            <Stack.Screen name="TimerList">{() => <Text>List</Text>}</Stack.Screen>
            <Stack.Screen name="TimerEditor" component={TimerEditorScreen} />
          </Stack.Navigator>
        </NavigationContainer>
      </SafeAreaProvider>
    </GestureHandlerRootView>
  );
  await act(async () => nav.navigate('TimerEditor', params));
  if (params?.timerId) await screen.findByDisplayValue('Tabata');
}

const rename = (name: string) => fireEvent.changeText(screen.getByLabelText('Timer name'), name);
const pressBack = () => fireEvent.press(screen.getByLabelText('Back'));
/** Press a button of the last alert shown. */
const answer = async (text: string) => {
  const buttons = alert.mock.calls[alert.mock.calls.length - 1][2];
  await act(async () => buttons.find((b: { text: string }) => b.text === text).onPress?.());
};

beforeEach(async () => {
  alert = jest.spyOn(Alert, 'alert').mockImplementation(() => {});
  await saveTimers([TIMER]);
});
afterEach(() => jest.restoreAllMocks());

it.each([['an existing timer', { timerId: 'a' }], ['a new timer', {}]])(
  'closes %s without asking when nothing changed',
  async (_label, params) => {
    await openEditor(params);
    await pressBack();
    expect(alert).not.toHaveBeenCalled();
    expect(routeName()).toBe('TimerList');
  }
);

it('stays, with the edits intact, on Keep editing', async () => {
  await openEditor({ timerId: 'a' });
  await rename('Legs');
  await pressBack();
  expect(alert.mock.calls[0][0]).toBe('Save your changes?');
  await answer('Keep editing');
  expect(routeName()).toBe('TimerEditor');
  expect(screen.getByDisplayValue('Legs')).toBeTruthy();
});

it('saves and closes on Save', async () => {
  await openEditor({ timerId: 'a' });
  await rename('Legs');
  await pressBack();
  await answer('Save');
  await waitFor(() => expect(routeName()).toBe('TimerList'));
  expect(await names()).toEqual(['Legs']);
});

it('closes without saving on Discard', async () => {
  await openEditor({ timerId: 'a' });
  await rename('Legs');
  await pressBack();
  await answer('Discard');
  expect(routeName()).toBe('TimerList');
  expect(await names()).toEqual(['Tabata']);
});

it('stays open when Save is refused, and still asks the next time', async () => {
  await openEditor({ timerId: 'a' });
  await rename('');
  await pressBack();
  await answer('Save');
  expect(alert).toHaveBeenLastCalledWith('Name required', 'Give your timer a name.');
  expect(routeName()).toBe('TimerEditor');
  await pressBack();
  expect(alert).toHaveBeenCalledTimes(3);
});

it('does not ask after the header Save', async () => {
  await openEditor({});
  await rename('New one');
  await fireEvent.press(screen.getByLabelText('Save timer'));
  await waitFor(() => expect(routeName()).toBe('TimerList'));
  expect(alert).not.toHaveBeenCalled();
  expect(await names()).toEqual(['Tabata', 'New one']);
});

it('asks on the iOS edge swipe', async () => {
  await openEditor({ timerId: 'a' });
  await rename('Legs');
  await act(async () =>
    fireGestureHandler(getByGestureTestId('unsaved-back-swipe') as never, [
      { state: State.BEGAN, translationX: 0 },
      { state: State.ACTIVE, translationX: 20 },
      { translationX: 120 },
      { state: State.END, translationX: 120 },
    ])
  );
  expect(alert).toHaveBeenCalledTimes(1);
  expect(routeName()).toBe('TimerEditor');
});

it('asks before Duplicate, and copies what was saved', async () => {
  await openEditor({ timerId: 'a' });
  await rename('Legs');
  await fireEvent.press(screen.getByLabelText('Duplicate timer'));
  expect(await names()).toEqual(['Tabata']);
  await answer('Save');
  await waitFor(async () => expect(await names()).toHaveLength(2));
  expect((await names())[1]).toContain('Legs');
  await waitFor(() => expect(nav.getCurrentRoute()?.params).not.toEqual({ timerId: 'a' }));
  expect(routeName()).toBe('TimerEditor');
});
