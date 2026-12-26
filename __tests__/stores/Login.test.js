import Login from '../../src/stores/Login'
import MicroBlogApi, { APPLE_USERNAME_REQUIRED } from '../../src/api/MicroBlogApi'
import {
  build_micro_blog_auth_url,
  create_oauth_state,
  exchange_micro_blog_code,
  get_micro_blog_redirect_uri,
} from '../../src/api/MicroBlogAuth'
import App from '../../src/stores/App'
import Auth from '../../src/stores/Auth'
import { Alert } from 'react-native'
import * as WebBrowser from 'expo-web-browser'

jest.mock('../../src/api/MicroBlogApi', () => ({
  __esModule: true,
  default: {
    login_with_apple: jest.fn(),
    login_with_email: jest.fn(),
    login_with_token: jest.fn()
  },
  APPLE_USERNAME_REQUIRED: 12,
  LOGIN_ERROR: 2,
  LOGIN_INCORRECT: 1,
  LOGIN_SUCCESS: 3,
  LOGIN_TOKEN_INVALID: 4
}))

jest.mock('../../src/api/MicroBlogAuth', () => {
  const actual = jest.requireActual('../../src/api/MicroBlogAuth')
  return {
    ...actual,
    build_micro_blog_auth_url: jest.fn(actual.build_micro_blog_auth_url),
    create_oauth_state: jest.fn(() => 'oauth-state'),
    exchange_micro_blog_code: jest.fn(),
    get_micro_blog_redirect_uri: jest.fn(actual.get_micro_blog_redirect_uri),
  }
})

jest.mock('expo-web-browser', () => ({
  openAuthSessionAsync: jest.fn(),
  dismissAuthSession: jest.fn(),
  maybeCompleteAuthSession: jest.fn(),
}))

jest.mock('../../src/stores/Auth', () => ({
  handle_new_login: jest.fn(),
  is_logged_in: jest.fn(() => false),
  is_selecting_user: true,
  selected_user: null,
  users: []
}))

const mockCanGoBack = jest.fn()
const mockGoBack = jest.fn()
const mockNavigate = jest.fn()
const mockReset = jest.fn()

jest.mock('../../src/stores/App', () => ({
  close_sheet: jest.fn(),
  navigate_to_screen: jest.fn(),
  reset_to_tabs: jest.fn(),
  navigation: jest.fn(() => ({
    canGoBack: mockCanGoBack,
    goBack: mockGoBack,
    navigate: mockNavigate,
    reset: mockReset
  })),
  open_sheet: jest.fn(),
  bump_web_view_epoch: jest.fn()
}))

describe('Login Apple sign in', () => {
  beforeEach(() => {
    Login.reset()
    MicroBlogApi.login_with_apple.mockReset()
    MicroBlogApi.login_with_email.mockReset()
    MicroBlogApi.login_with_token.mockReset()
    App.navigate_to_screen.mockReset()
    App.reset_to_tabs.mockReset()
    App.bump_web_view_epoch.mockReset()
    App.close_sheet.mockReset()
    App.open_sheet.mockReset()
    mockCanGoBack.mockReset()
    mockGoBack.mockReset()
    mockNavigate.mockReset()
    mockReset.mockReset()
    Auth.handle_new_login.mockReset()
    Auth.is_logged_in.mockReset()
    Auth.is_logged_in.mockReturnValue(false)
    Auth.is_selecting_user = true
    Auth.selected_user = null
    Auth.users = []
    mockCanGoBack.mockReturnValue(true)
    App.reset_to_tabs.mockResolvedValue(true)
    App.bump_web_view_epoch.mockResolvedValue(true)
    App.close_sheet.mockResolvedValue(true)
    WebBrowser.openAuthSessionAsync.mockReset()
    WebBrowser.dismissAuthSession.mockReset()
    create_oauth_state.mockReset()
    create_oauth_state.mockReturnValue('oauth-state')
    exchange_micro_blog_code.mockReset()
    build_micro_blog_auth_url.mockClear()
    get_micro_blog_redirect_uri.mockClear()
    jest.spyOn(Alert, 'alert').mockImplementation(() => {})
  })

  afterEach(() => {
    jest.useRealTimers()
    Alert.alert.mockRestore()
  })

  test('keeps Apple credentials and opens username screen when a new account needs a username', async () => {
    MicroBlogApi.login_with_apple.mockResolvedValue(APPLE_USERNAME_REQUIRED)

    await Login.login_with_apple_credentials({
      user_id: 'apple-user-id',
      identity_token: 'apple-identity-token',
      email: 'vincent@example.com',
      full_name: 'Vincent Ritter'
    })

    expect(Login.apple_user_id).toBe('apple-user-id')
    expect(Login.apple_identity_token).toBe('apple-identity-token')
    expect(App.navigate_to_screen).toHaveBeenCalledWith('AppleUsername')
    expect(Login.is_loading).toBe(false)
  })

  test('clears stale Apple username when starting a new Apple sign in', async () => {
    MicroBlogApi.login_with_apple.mockResolvedValue(APPLE_USERNAME_REQUIRED)

    await Login.login_with_apple_credentials({
      user_id: 'old-apple-user-id',
      identity_token: 'old-apple-identity-token'
    })
    Login.set_apple_username('oldusername')

    await Login.login_with_apple_credentials({
      user_id: 'new-apple-user-id',
      identity_token: 'new-apple-identity-token'
    })

    expect(Login.apple_user_id).toBe('new-apple-user-id')
    expect(Login.apple_identity_token).toBe('new-apple-identity-token')
    expect(Login.apple_username).toBe('')
  })

  test('does not submit Apple username again while registration is loading', async () => {
    MicroBlogApi.login_with_apple.mockResolvedValueOnce(APPLE_USERNAME_REQUIRED)

    await Login.login_with_apple_credentials({
      user_id: 'apple-user-id',
      identity_token: 'apple-identity-token'
    })
    Login.set_apple_username('vincent')

    let resolve_register
    const register_promise = new Promise(resolve => {
      resolve_register = resolve
    })
    MicroBlogApi.login_with_apple.mockReturnValueOnce(register_promise)

    const first_register = Login.register_apple_username()

    expect(Login.is_loading).toBe(true)
    expect(Login.can_submit_apple_username()).toBe(false)

    const second_register = await Login.register_apple_username()

    expect(second_register).toBe(false)
    expect(MicroBlogApi.login_with_apple).toHaveBeenCalledTimes(2)

    resolve_register({ error: 'That username is not available.' })
    await first_register
  })

  test('can clear Apple sign in scratch state', async () => {
    MicroBlogApi.login_with_apple.mockResolvedValue(APPLE_USERNAME_REQUIRED)

    await Login.login_with_apple_credentials({
      user_id: 'apple-user-id',
      identity_token: 'apple-identity-token',
      email: 'vincent@example.com',
      full_name: 'Vincent Ritter'
    })
    Login.set_apple_username('vincent')

    Login.reset_apple_credentials()

    expect(Login.apple_user_id).toBeNull()
    expect(Login.apple_identity_token).toBeNull()
    expect(Login.apple_email).toBeNull()
    expect(Login.apple_full_name).toBeNull()
    expect(Login.apple_username).toBe('')
  })

  test('shows Apple account error messages returned by Micro.blog', async () => {
    MicroBlogApi.login_with_apple.mockResolvedValue({
      error: 'That username is not available.'
    })

    await Login.login_with_apple_credentials({
      user_id: 'apple-user-id',
      identity_token: 'apple-identity-token'
    })

    expect(Alert.alert).toHaveBeenCalledWith(
      'Unable to sign in with Apple',
      'That username is not available.'
    )
    expect(Login.is_loading).toBe(false)
  })

  test('bumps web view epoch after successful first-time Apple sign in without stack navigation', async () => {
    MicroBlogApi.login_with_apple.mockResolvedValue({
      username: 'vincent',
      token: 'app-token'
    })
    Auth.handle_new_login.mockResolvedValue(true)
    Auth.is_logged_in.mockReturnValue(false)

    await Login.login_with_apple_credentials({
      user_id: 'apple-user-id',
      identity_token: 'apple-identity-token'
    })

    expect(Auth.handle_new_login).toHaveBeenCalledWith({
      username: 'vincent',
      token: 'app-token'
    })
    expect(App.bump_web_view_epoch).toHaveBeenCalledTimes(1)
    expect(App.close_sheet).toHaveBeenCalledWith('main_sheet')
    expect(mockGoBack).not.toHaveBeenCalled()
    expect(App.reset_to_tabs).not.toHaveBeenCalled()
  })

  test('goes back after successful Apple sign in when adding another account', async () => {
    MicroBlogApi.login_with_apple.mockResolvedValue({
      username: 'vincent',
      token: 'app-token'
    })
    Auth.handle_new_login.mockResolvedValue(true)
    Auth.is_logged_in.mockReturnValue(true)

    await Login.login_with_apple_credentials({
      user_id: 'apple-user-id',
      identity_token: 'apple-identity-token'
    })

    expect(App.bump_web_view_epoch).toHaveBeenCalledTimes(1)
    expect(mockGoBack).toHaveBeenCalled()
    expect(App.reset_to_tabs).not.toHaveBeenCalled()
  })

  test('completes first-time sign in from a microblog URL without stack navigation', async () => {
    const signin_token = '12345678901234567890'
    MicroBlogApi.login_with_token.mockResolvedValue({
      username: 'vincent',
      token: 'app-token'
    })
    Auth.handle_new_login.mockResolvedValue(true)
    Auth.is_logged_in.mockReturnValue(false)

    await Login.trigger_login_from_url(`microblog://signin/${signin_token}`)

    expect(MicroBlogApi.login_with_token).toHaveBeenCalledWith(signin_token)
    expect(Auth.handle_new_login).toHaveBeenCalledWith({
      username: 'vincent',
      token: 'app-token'
    })
    expect(App.close_sheet).toHaveBeenCalledWith('main_sheet')
    expect(App.close_sheet).toHaveBeenCalledWith('login-message-sheet')
    expect(App.reset_to_tabs).not.toHaveBeenCalled()
    expect(mockReset).not.toHaveBeenCalled()
    expect(mockGoBack).not.toHaveBeenCalled()
  })

  test('resets to tabs after microblog URL sign in when already signed in', async () => {
    const signin_token = '12345678901234567890'
    MicroBlogApi.login_with_token.mockResolvedValue({
      username: 'vincent',
      token: 'app-token'
    })
    Auth.handle_new_login.mockResolvedValue(true)
    Auth.is_logged_in.mockReturnValue(true)

    await Login.trigger_login_from_url(`microblog://signin/${signin_token}`)

    expect(App.reset_to_tabs).toHaveBeenCalledTimes(1)
    expect(mockGoBack).not.toHaveBeenCalled()
  })

  test('does not copy a microblog URL sign in token into the visible input', async () => {
    const signin_token = '12345678901234567890'
    let resolve_login
    MicroBlogApi.login_with_token.mockReturnValue(new Promise(resolve => {
      resolve_login = resolve
    }))
    Auth.handle_new_login.mockResolvedValue(true)

    const login_promise = Login.trigger_login_from_url(`microblog://signin/${signin_token}`)
    await Promise.resolve()

    expect(Login.is_loading).toBe(true)
    expect(Login.input_value).toBe('')
    expect(MicroBlogApi.login_with_token).toHaveBeenCalledWith(signin_token)

    resolve_login({
      username: 'vincent',
      token: 'app-token'
    })
    await login_promise
  })

  test('signs in with Micro.blog through the IndieAuth browser session', async () => {
    WebBrowser.openAuthSessionAsync.mockResolvedValue({
      type: 'success',
      url: 'microblog://auth/callback?code=AUTHCODE&state=oauth-state',
    })
    exchange_micro_blog_code.mockResolvedValue({
      access_token: 'access-token',
    })
    MicroBlogApi.login_with_token.mockResolvedValue({
      username: 'vincent',
      token: 'app-token',
    })
    Auth.handle_new_login.mockResolvedValue(true)

    const did_sign_in = await Login.sign_in_with_micro_blog()

    expect(did_sign_in).toBe(true)
    expect(WebBrowser.openAuthSessionAsync).toHaveBeenCalled()
    expect(exchange_micro_blog_code).toHaveBeenCalledWith({ code: 'AUTHCODE' })
    expect(MicroBlogApi.login_with_token).toHaveBeenCalledWith('access-token')
    expect(Auth.handle_new_login).toHaveBeenCalledWith({
      username: 'vincent',
      token: 'app-token',
    })
    expect(Login.pending_oauth_state).toBeNull()
    expect(Login.is_loading).toBe(false)
  })

  test.each(['cancel', 'dismiss'])('accepts one late callback after browser %s without blocking retry', async type => {
    jest.useFakeTimers({ doNotFake: ['setImmediate', 'queueMicrotask'] })
    WebBrowser.openAuthSessionAsync.mockResolvedValue({ type })
    const url = 'microblog://auth/callback?code=AUTHCODE&state=oauth-state'
    let finish_exchange
    exchange_micro_blog_code.mockReturnValue(new Promise(resolve => {
      finish_exchange = resolve
    }))
    MicroBlogApi.login_with_token.mockResolvedValue({ username: 'alice', token: 'token' })
    Auth.handle_new_login.mockResolvedValue(true)

    expect(await Login.sign_in_with_micro_blog()).toBe(false)
    expect(Login.is_loading).toBe(false)
    expect(Login.show_error).toBe(false)
    jest.advanceTimersByTime(4999)
    const callback = Login.trigger_login_from_url(url)
    expect(Login.is_loading).toBe(true)
    expect(await Login.sign_in_with_micro_blog()).toBe(false)
    expect(await Login.trigger_login_from_url(url)).toBe(false)
    jest.advanceTimersByTime(1000)
    finish_exchange({ access_token: 'access-token' })

    expect(await callback).toBe(true)
    expect(exchange_micro_blog_code).toHaveBeenCalledTimes(1)
    expect(Auth.handle_new_login).toHaveBeenCalledTimes(1)
    expect(WebBrowser.openAuthSessionAsync).toHaveBeenCalledTimes(1)
    expect(Login.is_loading).toBe(false)
    expect(Login.pending_oauth_state).toBeNull()
  })

  test.each(['timer', 'suspended'])('ignores callbacks five seconds after cancellation (%s)', async mode => {
    jest.useFakeTimers({ doNotFake: ['setImmediate', 'queueMicrotask'] })
    WebBrowser.openAuthSessionAsync.mockResolvedValue({ type: 'cancel' })
    await Login.sign_in_with_micro_blog()
    if (mode === 'timer') {
      jest.advanceTimersByTime(5000)
      expect(Login.pending_oauth_state).toBeNull()
    }
    else {
      jest.setSystemTime(Date.now() + 5000)
    }

    expect(await Login.trigger_login_from_url('microblog://auth/callback?code=OLD&state=oauth-state')).toBe(false)
    expect(Login.pending_oauth_state).toBeNull()
    expect(Login.did_trigger_login_from_url).toBe(false)
    expect(Login.show_error).toBe(false)
    expect(exchange_micro_blog_code).not.toHaveBeenCalled()
  })

  test('a retry supersedes the previous callback and its expiry timer', async () => {
    jest.useFakeTimers({ doNotFake: ['setImmediate', 'queueMicrotask'] })
    WebBrowser.openAuthSessionAsync.mockResolvedValue({ type: 'cancel' })
    await Login.sign_in_with_micro_blog()
    jest.advanceTimersByTime(2000)
    create_oauth_state.mockReturnValue('new-state')
    await Login.sign_in_with_micro_blog()
    expect(await Login.trigger_login_from_url('microblog://auth/callback?code=OLD&state=oauth-state')).toBe(false)
    expect(exchange_micro_blog_code).not.toHaveBeenCalled()
    expect(Login.show_error).toBe(false)
    jest.advanceTimersByTime(3000)
    expect(Login.pending_oauth_state).toBe('new-state')
    jest.advanceTimersByTime(2000)
    expect(Login.pending_oauth_state).toBeNull()
  })

  test('a late callback cannot dismiss a new email sign-in prompt', async () => {
    jest.useFakeTimers({ doNotFake: ['setImmediate', 'queueMicrotask'] })
    WebBrowser.openAuthSessionAsync.mockResolvedValue({ type: 'dismiss' })
    await Login.sign_in_with_micro_blog()
    MicroBlogApi.login_with_email.mockResolvedValue(3)
    await Login.set_input_value('alice@example.com')
    await Login.submit_email_or_token()
    expect(App.open_sheet).toHaveBeenCalledWith('login-message-sheet')
    expect(await Login.trigger_login_from_url('microblog://auth/callback?code=OLD&state=oauth-state')).toBe(false)
    expect(App.close_sheet).not.toHaveBeenCalled()
    expect(exchange_micro_blog_code).not.toHaveBeenCalled()
  })

  test('browser dismissal during a deep link exchange keeps sign in disabled until it finishes', async () => {
    let dismiss, finish_exchange
    WebBrowser.openAuthSessionAsync.mockReturnValue(new Promise(resolve => {
      dismiss = resolve
    }))
    exchange_micro_blog_code.mockReturnValue(new Promise(resolve => {
      finish_exchange = resolve
    }))
    const session = Login.sign_in_with_micro_blog()
    const callback = Login.trigger_login_from_url('microblog://auth/callback?code=AUTHCODE&state=oauth-state')
    dismiss({ type: 'dismiss' })
    await session
    expect(Login.is_loading).toBe(true)
    finish_exchange({})
    expect(await callback).toBe(false)
    expect(Login.is_loading).toBe(false)
    expect(Login.show_error).toBe(true)
  })

  test('completes Micro.blog sign in from a callback URL while the auth sheet is still open', async () => {
    let resolve_auth_session
    WebBrowser.openAuthSessionAsync.mockReturnValue(new Promise(resolve => {
      resolve_auth_session = resolve
    }))
    exchange_micro_blog_code.mockResolvedValue({
      access_token: 'access-token',
    })
    MicroBlogApi.login_with_token.mockResolvedValue({
      username: 'vincent',
      token: 'app-token',
    })
    Auth.handle_new_login.mockResolvedValue(true)

    const sign_in_promise = Login.sign_in_with_micro_blog()
    await Promise.resolve()

    expect(Login.is_loading).toBe(true)
    expect(Login.pending_oauth_state).toBe('oauth-state')

    const did_handle = await Login.trigger_login_from_url(
      'microblog://auth/callback?code=AUTHCODE&state=oauth-state'
    )

    expect(did_handle).toBe(true)
    expect(exchange_micro_blog_code).toHaveBeenCalledWith({ code: 'AUTHCODE' })
    expect(MicroBlogApi.login_with_token).toHaveBeenCalledWith('access-token')
    expect(WebBrowser.dismissAuthSession).toHaveBeenCalled()
    expect(Auth.handle_new_login).toHaveBeenCalledWith({
      username: 'vincent',
      token: 'app-token',
    })

    resolve_auth_session({ type: 'dismiss' })
    const did_sign_in = await sign_in_promise

    expect(did_sign_in).toBe(true)
    expect(Login.show_error).toBe(false)
    expect(Login.pending_oauth_state).toBeNull()
    expect(Login.is_loading).toBe(false)
  })

  test('ignores a mismatched auth callback while the auth sheet is still open', async () => {
    jest.useFakeTimers({ doNotFake: ['setImmediate', 'queueMicrotask'] })
    let resolve_auth_session
    WebBrowser.openAuthSessionAsync.mockReturnValue(new Promise(resolve => {
      resolve_auth_session = resolve
    }))

    const sign_in_promise = Login.sign_in_with_micro_blog()
    await Promise.resolve()

    const did_handle = await Login.trigger_login_from_url(
      'microblog://auth/callback?code=STALE&state=other-state'
    )

    expect(did_handle).toBe(false)
    expect(Login.pending_oauth_state).toBe('oauth-state')
    expect(WebBrowser.dismissAuthSession).not.toHaveBeenCalled()
    expect(exchange_micro_blog_code).not.toHaveBeenCalled()

    resolve_auth_session({ type: 'cancel' })
    const did_sign_in = await sign_in_promise

    expect(did_sign_in).toBe(false)
    jest.advanceTimersByTime(5000)
    expect(Login.pending_oauth_state).toBeNull()
  })

  test('exchanges an auth code once when Linking and the auth session both deliver the callback', async () => {
    let resolve_auth_session
    WebBrowser.openAuthSessionAsync.mockReturnValue(new Promise(resolve => {
      resolve_auth_session = resolve
    }))
    exchange_micro_blog_code.mockResolvedValue({
      access_token: 'access-token',
    })
    MicroBlogApi.login_with_token.mockResolvedValue({
      username: 'vincent',
      token: 'app-token',
    })
    Auth.handle_new_login.mockResolvedValue(true)

    const callback_url = 'microblog://auth/callback?code=AUTHCODE&state=oauth-state'
    const sign_in_promise = Login.sign_in_with_micro_blog()
    await Promise.resolve()

    const did_handle = await Login.trigger_login_from_url(callback_url)
    resolve_auth_session({
      type: 'success',
      url: callback_url,
    })
    const did_sign_in = await sign_in_promise

    expect(did_handle).toBe(true)
    expect(did_sign_in).toBe(true)
    expect(exchange_micro_blog_code).toHaveBeenCalledTimes(1)
    expect(MicroBlogApi.login_with_token).toHaveBeenCalledTimes(1)
    expect(Login.show_error).toBe(false)
  })

  test('rejects oauth callbacks with a mismatched state', async () => {
    create_oauth_state.mockReturnValue('expected-state')
    WebBrowser.openAuthSessionAsync.mockResolvedValue({
      type: 'success',
      url: 'microblog://auth/callback?code=AUTHCODE&state=other-state',
    })

    const did_sign_in = await Login.sign_in_with_micro_blog()

    expect(did_sign_in).toBe(false)
    expect(Login.error_message).toBe('Micro.blog sign in could not be verified. Please try again.')
    expect(Login.pending_oauth_state).toBeNull()
    expect(exchange_micro_blog_code).not.toHaveBeenCalled()
  })

  test('signs in with a pasted app token', async () => {
    MicroBlogApi.login_with_token.mockResolvedValue({
      username: 'vincent',
      token: 'app-token',
    })
    Auth.handle_new_login.mockResolvedValue(true)

    const did_sign_in = await Login.login_with_token(false, ' pasted-token ')

    expect(did_sign_in).toBe(true)
    expect(MicroBlogApi.login_with_token).toHaveBeenCalledWith('pasted-token')
    expect(Auth.handle_new_login).toHaveBeenCalledWith({
      username: 'vincent',
      token: 'app-token',
    })
  })

  test('routes email input to the email sign-in flow', async () => {
    MicroBlogApi.login_with_email.mockResolvedValue(3)
    await Login.set_input_value('vincent@example.com')

    expect(Login.submit_button_label()).toBe('Continue')

    const did_complete = await Login.submit_email_or_token()

    expect(did_complete).toBe(true)
    expect(MicroBlogApi.login_with_email).toHaveBeenCalledWith('vincent@example.com')
    expect(MicroBlogApi.login_with_token).not.toHaveBeenCalled()
    expect(App.open_sheet).toHaveBeenCalledWith('login-message-sheet')
  })

  test('routes token input to the token sign-in flow', async () => {
    const token = '12345678901234567890'
    MicroBlogApi.login_with_token.mockResolvedValue({
      username: 'vincent',
      token: 'app-token',
    })
    Auth.handle_new_login.mockResolvedValue(true)
    await Login.set_input_value(token)

    expect(Login.submit_button_label()).toBe('Sign in with token')

    const did_complete = await Login.submit_email_or_token()

    expect(did_complete).toBe(true)
    expect(MicroBlogApi.login_with_token).toHaveBeenCalledWith(token)
    expect(MicroBlogApi.login_with_email).not.toHaveBeenCalled()
  })
})
