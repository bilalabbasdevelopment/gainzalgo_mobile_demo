import Constants from 'expo-constants';
import * as Notifications from 'expo-notifications';
import { Platform } from 'react-native';

let configured = false;

function isExpoGo(): boolean {
  return Constants.appOwnership === 'expo';
}

export async function setupNotifications(): Promise<boolean> {
  try {
    if (!configured) {
      Notifications.setNotificationHandler({
        handleNotification: async () => ({
          shouldShowAlert: true,
          shouldPlaySound: true,
          shouldSetBadge: false,
          shouldShowBanner: true,
          shouldShowList: true,
        }),
      });
      configured = true;
    }

    // Android notification channels crash in Expo Go (SDK 53+).
    // They still work in development and production builds.
    if (Platform.OS === 'android' && !isExpoGo()) {
      await Notifications.setNotificationChannelAsync('alerts', {
        name: 'Price alerts',
        importance: Notifications.AndroidImportance.DEFAULT,
      });
    }

    const current = await Notifications.getPermissionsAsync();
    if (current.granted) return true;
    const requested = await Notifications.requestPermissionsAsync();
    return requested.granted;
  } catch {
    return false;
  }
}

export async function notifyLocal(title: string, body: string): Promise<void> {
  try {
    await Notifications.scheduleNotificationAsync({
      content: { title, body, sound: true },
      trigger: null,
    });
  } catch {
    // Local notifications can fail in Expo Go; do not crash the app.
  }
}
