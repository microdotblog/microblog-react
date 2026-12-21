import PushNotification from 'react-native-push-notification'
import PushNotificationIOS from '@react-native-community/push-notification-ios'
import Push from '../stores/Push'

let did_bootstrap = false

export function bootstrap_push_notifications() {
	if (did_bootstrap) {
		return
	}

	did_bootstrap = true

	PushNotification.configure({
		onRegister: function (data) {
			Push.set_token(data.token)
		},
		onRegistrationError: function () {
			console.warn("Push registration failed")
		},
		onNotification: function (notification) {
			Push.handle_notification(notification)
			if (typeof notification?.finish === 'function') {
				notification.finish(PushNotificationIOS.FetchResult.NoData)
			}
		},
		permissions: {
			alert: true,
			badge: true,
			sound: true
		},
		popInitialNotification: true,
		requestPermissions: true
	})
}

bootstrap_push_notifications()
