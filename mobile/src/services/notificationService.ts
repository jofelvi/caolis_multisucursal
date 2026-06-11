import { Platform } from 'react-native';
import { api } from './api/apiClient';

// Stubs vacios para web — expo-notifications no funciona en navegador.
// El resto de modulos (expo-notifications, expo-device, expo-constants)
// solo se cargan en nativo mediante require dinamico dentro de la funcion.

export const notificationService = {
  async registerForPushNotifications(customerId: string): Promise<string | null> {
    if (Platform.OS === 'web') {
      // No hay push token en web; retornar null silenciosamente.
      return null;
    }

    // Imports diferidos: evita que el bundler de web intente resolverlos.
    const Notifications = await import('expo-notifications');
    const Device = await import('expo-device');
    const Constants = (await import('expo-constants')).default;

    Notifications.setNotificationHandler({
      handleNotification: async () => ({
        shouldShowAlert: true,
        shouldPlaySound: true,
        shouldSetBadge: true,
        shouldShowBanner: true,
        shouldShowList: true,
      }),
    });

    if (!Device.isDevice) {
      console.log('Push notifications require a physical device');
      return null;
    }

    const { status: existingStatus } = await Notifications.getPermissionsAsync();
    let finalStatus = existingStatus;

    if (existingStatus !== 'granted') {
      const { status } = await Notifications.requestPermissionsAsync();
      finalStatus = status;
    }

    if (finalStatus !== 'granted') {
      console.log('Push notification permission not granted');
      return null;
    }

    if (Platform.OS === 'android') {
      await Notifications.setNotificationChannelAsync('default', {
        name: 'default',
        importance: Notifications.AndroidImportance.MAX,
        vibrationPattern: [0, 250, 250, 250],
        lightColor: '#F59E0B',
      });
    }

    const projectId = Constants.expoConfig?.extra?.eas?.projectId;
    const token = (
      await Notifications.getExpoPushTokenAsync({ projectId })
    ).data;

    // Guardar token en el backend (tolerante a fallos para no romper el login)
    if (customerId) {
      try {
        await api.patch(`/api/customers/${customerId}`, { pushToken: token });
      } catch (error) {
        console.warn('No se pudo guardar pushToken en backend:', error);
      }
    }

    return token;
  },
};
