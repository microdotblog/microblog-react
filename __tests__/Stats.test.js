jest.mock('react-native', () => ({
  AppState: { currentState: 'active' },
  Platform: { OS: 'ios', Version: '18.5' }
}), { virtual: true })
jest.mock('@react-native-async-storage/async-storage', () => ({
  getItem: jest.fn(), setItem: jest.fn()
}), { virtual: true })
jest.mock('react-native-device-info', () => ({ getVersion: () => '2.0', getBuildNumber: () => '100', getSystemVersion: () => '18.5' }), { virtual: true })

describe('activity reporting', () => {
  let reportStats, storage, native
  beforeEach(() => {
    jest.resetModules()
    storage = require('@react-native-async-storage/async-storage')
    native = require('react-native')
    storage.getItem.mockResolvedValue('stable-install')
    storage.setItem.mockResolvedValue(undefined)
    global.fetch = jest.fn().mockResolvedValue({ ok: true })
    reportStats = require('../src/utils/stats').reportStats
  })

  test('reports app, platform and version using the authenticated account', async () => {
    await reportStats('account-token')
    const [url, options] = fetch.mock.calls[0]
    expect(url).toBe('https://micro.blog/account/stats')
    expect(options.headers.Authorization).toBe('Bearer account-token')
    expect(JSON.parse(options.body)).toMatchObject({
      app_name: 'Micro.blog', platform: 'ios', os_version: '18.5',
      app_version: '2.0', app_build: '100', install_id: 'stable-install'
    })
    expect(options.body).not.toContain('account-token')
  })

  test('skips signed-out and background activity', async () => {
    await reportStats(null)
    native.AppState.currentState = 'background'
    await reportStats('token')
    expect(fetch).not.toHaveBeenCalled()
  })

  test('throttles successful reports but reports account switches immediately', async () => {
    await reportStats('first')
    await reportStats('first')
    await reportStats('second')
    expect(fetch).toHaveBeenCalledTimes(2)
  })

  test('retries failed HTTP and offline reports', async () => {
    fetch.mockRejectedValueOnce(new Error('offline'))
    fetch.mockResolvedValueOnce({ ok: false })
    await reportStats('token')
    await reportStats('token')
    await reportStats('token')
    expect(fetch).toHaveBeenCalledTimes(3)
  })

  test('persists a random install ID before reporting and reports Android', async () => {
    native.Platform.OS = 'android'
    storage.getItem.mockResolvedValue(null)
    await reportStats('token')
    const id = storage.setItem.mock.calls[0][1]
    expect(id.length).toBeGreaterThan(15)
    expect(JSON.parse(fetch.mock.calls[0][1].body)).toMatchObject({ install_id: id, platform: 'android' })
  })

  test('overlapping activity does not create duplicate requests', async () => {
    let finish
    fetch.mockImplementationOnce(() => new Promise(resolve => { finish = resolve }))
    const pending = reportStats('token')
    await Promise.resolve()
    await reportStats('token')
    finish({ ok: true })
    await pending
    expect(fetch).toHaveBeenCalledTimes(1)
  })
})
