import { AppState, Platform } from 'react-native'
import AsyncStorage from '@react-native-async-storage/async-storage'
import axios from 'axios'
import { randomUUID } from 'expo-crypto'
import { ACTIVITY_INSTALL_ID_KEY, reportActivity } from '../../src/api/ActivityStats'

jest.mock('@react-native-async-storage/async-storage', () =>
  require('@react-native-async-storage/async-storage/jest/async-storage-mock'))
jest.mock('axios', () => ({ post: jest.fn() }))
jest.mock('expo-crypto', () => ({ randomUUID: jest.fn(() => 'install-123') }))
jest.mock('react-native-device-info', () => ({
  getVersion: () => '3.9',
  getBuildNumber: () => '560',
  getSystemVersion: () => '26.1',
}))

const initialAppState = AppState.currentState
const alice = { username: 'alice', token: () => 'alice-token' }
const bob = { username: 'bob', token: () => 'bob-token' }

beforeEach(async () => {
  jest.clearAllMocks()
  jest.replaceProperty(Platform, 'OS', 'ios')
  AppState.currentState = 'active'
  await AsyncStorage.clear()
})

afterEach(() => {
  AppState.currentState = initialAppState
  jest.restoreAllMocks()
})

test('throttles per account and reuses the installation ID when switching', async () => {
  axios.post.mockResolvedValue({ status: 200 })
  await Promise.all([reportActivity(alice), reportActivity(bob), reportActivity(alice)])
  await reportActivity(alice)

  const expectedPayload = {
    app_name: 'Micro.blog',
    platform: 'ios',
    app_version: '3.9',
    app_build: '560',
    os_version: '26.1',
    install_id: 'install-123',
  }
  expect(axios.post.mock.calls).toEqual(['alice-token', 'bob-token'].map(token => [
    'https://micro.blog/account/stats', expectedPayload,
    { headers: { Authorization: `Bearer ${token}` }, timeout: 5000 },
  ]))
  expect(randomUUID).toHaveBeenCalledTimes(1)
  expect(await AsyncStorage.getItem(ACTIVITY_INSTALL_ID_KEY)).toBe('install-123')
})

test('skips signed-out and background activity, and retries after a failed request', async () => {
  axios.post.mockRejectedValueOnce(new Error('Offline')).mockResolvedValue({ status: 200 })
  await reportActivity(null)
  AppState.currentState = 'background'
  await reportActivity(alice)
  expect(axios.post).not.toHaveBeenCalled()

  AppState.currentState = 'active'
  await reportActivity(alice)
  await reportActivity(alice)
  await reportActivity(alice)
  expect(axios.post).toHaveBeenCalledTimes(2)
})
