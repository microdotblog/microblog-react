import { Platform } from 'react-native'
import axios from 'axios'

import MicroBlogApi, { API_ERROR } from '../../src/api/MicroBlogApi'

jest.mock('axios', () => ({
  defaults: {},
  get: jest.fn(),
  post: jest.fn()
}))

jest.mock('../../src/stores/Auth', () => ({
  selected_user: null
}))

test('requests the full profile username as one path segment', async () => {
  axios.get.mockResolvedValueOnce({ data: {} })
  await MicroBlogApi.get_profile('shared.example/u/alice')
  expect(axios.get).toHaveBeenCalledWith('/posts/shared.example%2Fu%2Falice', expect.any(Object))
})

describe('MicroBlogApi Apple sign in', () => {
  beforeEach(() => {
    axios.post.mockReset()
  })

  test('posts Apple credentials and returns verified account data', async () => {
    axios.post.mockResolvedValue({
      data: {
        username: 'vincent',
        token: 'app-token'
      }
    })

    const result = await MicroBlogApi.login_with_apple({
      user_id: 'apple-user-id',
      identity_token: 'apple-identity-token',
      email: 'vincent@example.com',
      full_name: 'Vincent Ritter'
    })

    expect(axios.post).toHaveBeenCalledWith(
      '/account/apple',
      expect.any(FormData)
    )
    const form = axios.post.mock.calls[0][1]
    expect(form.get('user_id')).toBe('apple-user-id')
    expect(form.get('identity_token')).toBe('apple-identity-token')
    expect(form.get('email')).toBe('vincent@example.com')
    expect(form.get('full_name')).toBe('Vincent Ritter')
    expect(form.get('app_name')).toBe(Platform.OS === 'ios' ? 'Micro.blog for iOS' : 'Micro.blog for Android')
    expect(result).toEqual({
      username: 'vincent',
      token: 'app-token'
    })
  })

  test('returns Apple account error responses', async () => {
    axios.post.mockResolvedValue({
      data: {
        error: 'That username is not available.'
      }
    })

    const result = await MicroBlogApi.login_with_apple({
      user_id: 'apple-user-id',
      identity_token: 'apple-identity-token',
      username: 'vincent'
    })

    expect(result).toEqual({
      error: 'That username is not available.'
    })
  })
})

describe('Post conversation lookup', () => {
  beforeEach(() => {
    jest.spyOn(global, 'fetch')
    jest.spyOn(console, 'log').mockImplementation(() => {})
  })

  afterEach(() => jest.restoreAllMocks())

  test('resolves a blog URL to the root timeline ID, independently of reply IDs', async () => {
    fetch.mockResolvedValue({
      ok: true,
      json: async () => ({ home_page_url: 'https://micro.blog/alice/12345', items: [{ id: '67890' }] })
    })
    const post_url = 'https://alice.example/post.html?one=1&two=2'
    await expect(MicroBlogApi.get_conversation_id_for_url(post_url)).resolves.toBe('12345')
    const url = new URL(fetch.mock.calls[0][0])
    expect(url.origin + url.pathname).toBe('https://micro.blog/conversation.js')
    expect(url.searchParams.get('url')).toBe(post_url)
    expect(url.searchParams.get('format')).toBe('jsonfeed')
  })

  test('can open the root post when it has no replies', async () => {
    fetch.mockResolvedValue({ ok: true, json: async () => ({ home_page_url: 'https://micro.blog/alice/12345', items: [] }) })
    await expect(MicroBlogApi.get_conversation_id_for_url('https://alice.example/post.html')).resolves.toBe('12345')
  })

  test.each([undefined, 'not a URL', 'https://elsewhere.example/alice/12345', 'https://micro.blog/alice/zero', 'https://micro.blog/alice/0'])('rejects an invalid conversation URL %p', async home_page_url => {
    fetch.mockResolvedValue({ ok: true, json: async () => ({ home_page_url }) })
    await expect(MicroBlogApi.get_conversation_id_for_url('https://alice.example/post.html')).resolves.toBe(API_ERROR)
  })

  test('distinguishes a missing conversation from a failed request', async () => {
    fetch.mockResolvedValueOnce({ ok: false, status: 404 }).mockResolvedValueOnce({ ok: false, status: 500 })
    await expect(MicroBlogApi.get_conversation_id_for_url('https://alice.example/post.html')).resolves.toBeNull()
    await expect(MicroBlogApi.get_conversation_id_for_url('https://alice.example/post.html')).resolves.toBe(API_ERROR)
  })

  test('handles network failures', async () => {
    fetch.mockRejectedValue(new Error('Offline'))
    await expect(MicroBlogApi.get_conversation_id_for_url('https://alice.example/post.html')).resolves.toBe(API_ERROR)
  })
})

describe('Push registration privacy', () => {
  const token = 'device:private+token/with=special&characters'
  const headers = { Authorization: 'Bearer account-token' }
  const appName = Platform.OS === 'ios' ? 'Micro.blog for iOS' : 'Micro.blog for Android'
  const pushEnv = Platform.OS === 'ios' ? (__DEV__ ? 'dev' : 'prod') : 'production'

  beforeEach(() => {
    axios.post.mockReset()
    axios.get.mockReset()
    jest.spyOn(console, 'log').mockImplementation(() => {})
  })

  afterEach(() => jest.restoreAllMocks())

  test.each(['register', 'unregister'])('sends %s parameters only in the form body', async action => {
    axios.post.mockResolvedValue({ data: { status: 'success', device: { token } } })
    await expect(MicroBlogApi[action + '_push'](token, 'account-token')).resolves.toBe(true)
    expect(axios.post).toHaveBeenCalledWith('/users/push/' + action, expect.any(FormData), { headers })
    const form = axios.post.mock.calls[0][1]
    expect(form.get('device_token')).toBe(token)
    expect(form.get('push_env')).toBe(pushEnv)
    expect(form.get('app_name')).toBe(appName)
    expect(console.log).not.toHaveBeenCalled()
  })

  test('loads devices without putting a token in the URL or logging the response', async () => {
    axios.get.mockResolvedValue({ data: [{ token }] })
    await expect(MicroBlogApi.get_push_info('account-token')).resolves.toEqual([{ token }])
    expect(axios.get).toHaveBeenCalledWith('/users/push/info', {
      headers, params: { push_env: pushEnv, app_name: appName }
    })
    expect(console.log).not.toHaveBeenCalled()
  })

  test('treats missing devices as unregistered and keeps errors private', async () => {
    const error = { config: { headers }, response: { status: 500, data: { token } } }
    axios.post.mockRejectedValueOnce({ response: { status: 404 } }).mockRejectedValue(error)
    axios.get.mockRejectedValue(error)
    await expect(MicroBlogApi.unregister_push(token, 'account-token')).resolves.toBe(true)
    await expect(MicroBlogApi.unregister_push(token, 'account-token')).resolves.toBe(API_ERROR)
    await expect(MicroBlogApi.register_push(token, 'account-token')).resolves.toBe(API_ERROR)
    await expect(MicroBlogApi.get_push_info('account-token')).resolves.toBe(API_ERROR)
    expect(console.log).not.toHaveBeenCalled()
  })
})
