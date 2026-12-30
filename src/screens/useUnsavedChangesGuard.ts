/**
 * Leaving an editor with unsaved changes asks first: save, discard, or keep
 * editing. Every way out goes through the same question — the header's Back,
 * Android's back, and the iOS swipe.
 *
 * `usePreventRemove` catches the first two. It can't own the swipe:
 * react-native-screens lets the pop finish and then puts the screen back,
 * which flashes the previous screen (see components/usePaneBackSwipe). So
 * while there is something to lose the screen's own swipe-back is off, and an
 * edge pan (`swipe`, for a GestureDetector around the screen) asks instead.
 */

import { useEffect, useMemo, useRef } from 'react';
import { Alert, Platform } from 'react-native';
import { usePreventRemove } from '@react-navigation/native';
import type { NativeStackNavigationProp } from '@react-navigation/native-stack';
import { Gesture } from 'react-native-gesture-handler';
import type { RootStackParamList } from '../types';
import { t } from '../i18n';

/** The swipe has to start this close to the screen's left edge (pt). */
const EDGE_WIDTH = 32;
/** How far right it has to travel before letting go counts as "back". */
const BACK_DISTANCE = 60;

type Params = {
  navigation: NativeStackNavigationProp<RootStackParamList, 'TimerEditor'>;
  dirty: boolean;
  /** A drill-down pane is open: the swipe is the pane's (usePaneBackSwipe). */
  paneOpen: boolean;
  /** Stores the changes. False when they can't be saved yet (it says why). */
  save: () => Promise<boolean>;
};

export function useUnsavedChangesGuard({ navigation, dirty, paneOpen, save }: Params) {
  // True while an exit whose changes are dealt with runs, so it isn't asked about.
  const settledRef = useRef(false);
  const saveRef = useRef(save);
  saveRef.current = save;

  /** Run an exit that needs no question (after a save or a delete). */
  const leave = async (exit: () => void | Promise<void>) => {
    settledRef.current = true;
    try {
      await exit();
    } finally {
      // An exit that didn't happen leaves the editor open, and guarded again.
      settledRef.current = false;
    }
  };

  /** Run an exit, asking first when there are unsaved changes. */
  const confirmLeave = (exit: () => void | Promise<void>) => {
    if (!dirty || settledRef.current) {
      void leave(exit);
      return;
    }
    Alert.alert(t('editor.unsavedTitle'), t('editor.unsavedBody'), [
      { text: t('editor.keepEditing'), style: 'cancel' },
      { text: t('editor.discard'), style: 'destructive', onPress: () => void leave(exit) },
      {
        text: t('common.save'),
        onPress: async () => {
          if (await saveRef.current()) await leave(exit);
        },
      },
    ]);
  };

  usePreventRemove(dirty, ({ data }) => confirmLeave(() => navigation.dispatch(data.action)));

  // Closing a pane turns this screen's swipe-back on again, so this has to run
  // on every pane change too; a parent's effects run after its children's.
  useEffect(() => {
    navigation.setOptions({ gestureEnabled: !dirty && !paneOpen });
  }, [navigation, dirty, paneOpen]);

  const swipe = useMemo(
    () =>
      Gesture.Pan()
        .withTestId('unsaved-back-swipe')
        .enabled(Platform.OS === 'ios' && dirty && !paneOpen)
        .runOnJS(true)
        .hitSlop({ left: 0, width: EDGE_WIDTH })
        .activeOffsetX(16)
        .failOffsetY([-14, 14])
        .onEnd((e, success) => {
          if (success && e.translationX > BACK_DISTANCE) navigation.goBack();
        }),
    [navigation, dirty, paneOpen],
  );

  return { leave, confirmLeave, swipe };
}
