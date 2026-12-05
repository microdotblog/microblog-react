import { AppState, Platform } from 'react-native'
import AsyncStorage from '@react-native-async-storage/async-storage'
import axios from 'axios'

export const ACTIVITY_INSTALL_ID_KEY = 'ActivityStats:install_id'
const REPORT_INTERVAL_MS = 6 * 60 * 60 * 1000

const pendingAccounts = new Set()
let pendingReport = Promise.resolve()

export function reportActivity(user) {
  const username = user?.username
  const token = user?.token?.()
  if (Platform.OS !== 'ios' || !username || !token || pendingAccounts.has(username)) {
    return
  }

  // Serialize submissions so an account switch can reuse the first installation ID.
  pendingAccounts.add(username)
  pendingReport = pendingReport.then(async () => {
    try {
      if ((AppState.currentState ?? 'active') !== 'active') {
        return
      }

      const lastSentKey = `ActivityStats:last_sent:${username}`
      const lastSent = Number(await AsyncStorage.getItem(lastSentKey))
      if (lastSent > 0 && Date.now() - lastSent < REPORT_INTERVAL_MS) {
        return
      }

      let installId = await AsyncStorage.getItem(ACTIVITY_INSTALL_ID_KEY)
      if (!installId) {
        installId = require('expo-crypto').randomUUID()
        await AsyncStorage.setItem(ACTIVITY_INSTALL_ID_KEY, installId)
      }

      if ((AppState.currentState ?? 'active') !== 'active') {
        return
      }

      const { getVersion, getBuildNumber, getSystemVersion } = require('react-native-device-info')
      await axios.post('https://micro.blog/account/stats', {
        app_name: 'Micro.blog',
        platform: Platform.OS,
        app_version: getVersion(),
        app_build: getBuildNumber(),
        os_version: getSystemVersion(),
        install_id: installId,
      }, {
        headers: { Authorization: `Bearer ${token}` },
        timeout: 5000,
      })
      await AsyncStorage.setItem(lastSentKey, String(Date.now()))
    } catch {
      // Retry on a later foreground event after a failed report.
    } finally {
      pendingAccounts.delete(username)
    }
  })

  return pendingReport
}
