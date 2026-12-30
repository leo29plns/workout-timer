/**
 * Volume, reachable mid-workout. The iPhone's volume buttons follow the music
 * when it plays on AirPlay speakers, so the phone's own output needs a control
 * here: Apple's system volume slider (iOS only; on Android the buttons do it).
 * Below it, this app's cue volume, which scales the cues under that output.
 * Same stored setting as the Settings "Sounds" card.
 */

import React, { useEffect, useRef, useState } from 'react';
import { Modal, View, Text, Pressable, ScrollView, StyleSheet } from 'react-native';
import { Volume2, VolumeX } from 'lucide-react-native';
import { SystemVolumeSlider, hasSystemVolumeSlider } from 'live-timer';
import type { AppSettings } from '../types';
import { AudioEngine } from '../audio/AudioEngine';
import { loadSettings, saveSettings } from '../storage/storage';
import { logEvent } from '../feedback/log';
import { t } from '../i18n';
import { SliderField } from './SliderField';
import { useReducedMotion, useSheetBottom } from './dialogShared';
import {
  useTheme,
  fontFamily,
  space,
  radius,
  target,
  type as ty,
  hairline,
  boundedContent,
  Colors,
} from '../theme';

// How long the slider rests before it plays a sample at the new level.
const PREVIEW_DELAY_MS = 350;

export function CueVolumeControl() {
  const { c } = useTheme();
  const s = makeStyles(c);
  const reduceMotion = useReducedMotion();
  const sheetBottom = useSheetBottom();
  const [visible, setVisible] = useState(false);
  const [settings, setSettings] = useState<AppSettings | null>(null);
  const openedAt = useRef(0);

  useEffect(() => {
    let alive = true;
    loadSettings().then((loaded) => {
      if (alive) setSettings(loaded);
    });
    return () => {
      alive = false;
    };
  }, []);

  const previewTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const cancelPreview = () => {
    if (previewTimer.current) clearTimeout(previewTimer.current);
    previewTimer.current = null;
  };
  useEffect(() => cancelPreview, []);

  if (!settings) return null;
  const { volume } = settings.sounds;

  const open = () => {
    openedAt.current = volume;
    setVisible(true);
  };

  const close = () => {
    setVisible(false);
    if (volume !== openedAt.current) {
      logEvent('settings', `cue volume: ${openedAt.current}% -> ${volume}% (in workout)`);
    }
  };

  const change = (value: number) => {
    const updated = { ...settings, sounds: { ...settings.sounds, volume: value } };
    setSettings(updated);
    AudioEngine.setVolume(value); // the engine reads it on the next cue
    saveSettings(updated).catch(() => {});
    // The sample is the countdown tick: an interval's own cue would sound as
    // if the workout had moved on.
    cancelPreview();
    previewTimer.current = setTimeout(() => {
      AudioEngine.playTick().catch(() => {});
    }, PREVIEW_DELAY_MS);
  };

  const Icon = volume === 0 ? VolumeX : Volume2;

  return (
    <>
      <Pressable
        onPress={open}
        style={({ pressed }) => [s.iconBtn, pressed && s.pressed]}
        accessibilityRole="button"
        accessibilityLabel={t('settings.volume')}
        accessibilityValue={{ text: t('settings.volumeA11yValue', { percent: volume }) }}
      >
        <Icon size={24} color={c.fg} strokeWidth={1.5} />
      </Pressable>
      <Modal
        visible={visible}
        transparent
        animationType={reduceMotion ? 'none' : 'fade'}
        statusBarTranslucent
        supportedOrientations={['portrait', 'landscape']}
        onRequestClose={close}
      >
        <View style={s.overlay}>
          {/* Tapping outside closes; screen readers use Done or the escape gesture. */}
          <Pressable style={StyleSheet.absoluteFill} onPress={close} accessible={false} />
          <View style={[s.sheet, { paddingBottom: sheetBottom }]} accessibilityViewIsModal>
            <ScrollView style={s.scroll} bounces={false}>
              {hasSystemVolumeSlider ? (
                <View style={s.phone}>
                  <Text style={s.phoneLabel}>{t('workout.phoneVolume')}</Text>
                  <SystemVolumeSlider color={c.fg} style={s.phoneSlider} />
                  <Text style={s.phoneHint}>{t('workout.phoneVolumeHint')}</Text>
                </View>
              ) : null}
              <SliderField
                label={t('settings.volume')}
                hint={t('settings.volumeHint')}
                value={volume}
                onChange={change}
                min={0}
                max={100}
                step={5}
                unit="%"
                spokenValue={t('settings.volumeA11yValue', { percent: volume })}
                style={s.slider}
                colors={c}
              />
            </ScrollView>
            <Pressable
              style={({ pressed }) => [s.doneBtn, pressed && s.pressed]}
              onPress={close}
              accessibilityRole="button"
              accessibilityLabel={t('common.done')}
            >
              <Text style={s.doneText}>{t('common.done')}</Text>
            </Pressable>
          </View>
        </View>
      </Modal>
    </>
  );
}

function makeStyles(c: Colors) {
  return StyleSheet.create({
    iconBtn: { width: target.min, height: target.min, alignItems: 'center', justifyContent: 'center' },
    pressed: { opacity: 0.7 },
    overlay: { flex: 1, backgroundColor: c.bgScrim, justifyContent: 'flex-end' },
    sheet: {
      ...boundedContent,
      backgroundColor: c.bgElevated,
      borderTopLeftRadius: radius.lg,
      borderTopRightRadius: radius.lg,
      borderWidth: hairline,
      borderColor: c.hairline,
      paddingTop: space.s4,
      paddingHorizontal: space.s5,
      maxHeight: '100%',
    },
    scroll: { flexGrow: 0, flexShrink: 1 },
    // Matches SliderField's rows.
    phone: { paddingVertical: space.s4, borderBottomWidth: hairline, borderBottomColor: c.hairline },
    phoneLabel: { ...ty.sm, color: c.fg, fontFamily: fontFamily.sansMedium },
    phoneSlider: { width: '100%', height: 32, marginTop: space.s3 },
    phoneHint: { ...ty.xs, color: c.fgMuted, fontFamily: fontFamily.sans, marginTop: 2 },
    slider: { borderTopWidth: 0, paddingHorizontal: 0 },
    doneBtn: {
      backgroundColor: c.inkButton,
      paddingVertical: space.s4,
      paddingHorizontal: space.s5,
      borderRadius: radius.pill,
      alignItems: 'center',
      marginTop: space.s3,
    },
    doneText: { ...ty.base, fontFamily: fontFamily.sansSemibold, color: c.inkButtonText },
  });
}
