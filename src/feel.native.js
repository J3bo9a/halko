// Haptic feedback — small, purposeful taps that make the app feel solid.
import * as Haptics from 'expo-haptics';
const run = fn => { try { fn().catch(() => {}); } catch (e) {} };
export const feel = {
  tap: () => run(() => Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light)),
  select: () => run(() => Haptics.selectionAsync()),
  success: () => run(() => Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success)),
  warn: () => run(() => Haptics.notificationAsync(Haptics.NotificationFeedbackType.Warning)),
  error: () => run(() => Haptics.notificationAsync(Haptics.NotificationFeedbackType.Error))
};
