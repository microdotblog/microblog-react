import { getType } from 'mobx-state-tree'
import Auth from '../../src/stores/Auth'
import Services from '../../src/stores/Services'
import App from '../../src/stores/App'
import Push from '../../src/stores/Push'
import Login from '../../src/stores/Login'
import MicroBlogApi, { API_ERROR } from '../../src/api/MicroBlogApi'
import { Linking } from 'react-native'
import { CommonActions } from '@react-navigation/native'
import * as WebBrowser from 'expo-web-browser'

jest.mock('../../src/api/MicroBlogApi', () => ({
  __esModule: true,
  API_ERROR: 5,
  default: { check_publishing_progress: jest.fn(), send_reply: jest.fn(), get_profile: jest.fn(), find_users: jest.fn() }
}))

jest.mock('../../src/stores/Auth', () => ({
  selected_user: null,
  users: [],
  is_logged_in: jest.fn(() => true)
}))

jest.mock('../../src/stores/Login', () => ({
  is_loading: false,
  can_handle_open_url: jest.fn(() => false),
  trigger_login_from_url: jest.fn()
}))
jest.mock('../../src/stores/Reply', () => ({
  hydrate: jest.fn()
}))
jest.mock('../../src/stores/Discover', () => ({}))
jest.mock('../../src/stores/Settings', () => ({}))
jest.mock('../../src/stores/Services', () => ({
  can_handle_open_url: jest.fn(url => url?.startsWith('microblog://indieauth?')),
  check_micropub_credentials_and_proceed_setup: jest.fn(async () => true)
}))

jest.mock('../../src/stores/Push', () => ({
  replay_pending_notification: jest.fn(),
  set_auth_ready: jest.fn(),
  check_and_remove_notifications_with_post_id: jest.fn()
}))

jest.mock('react-native-simple-toast', () => ({
  show: jest.fn()
}))

jest.mock('@react-native-clipboard/clipboard', () => ({}))

jest.mock('expo-web-browser', () => ({
  openBrowserAsync: jest.fn()
}))

jest.mock('@react-native-async-storage/async-storage', () => ({
  getItem: jest.fn(),
  setItem: jest.fn(),
  removeItem: jest.fn()
}))

jest.mock('react-native-actions-sheet', () => ({
  SheetManager: {
    show: jest.fn(),
    hide: jest.fn()
  }
}))

jest.mock('@react-navigation/native', () => ({
  CommonActions: {
    reset: jest.fn(payload => ({
      type: 'RESET',
      payload
    }))
  },
  StackActions: {
    popToTop: jest.fn(() => ({
      type: 'POP_TO_TOP'
    }))
  }
}))

describe('App navigation', () => {
  let current_time = 1000

  beforeEach(async () => {
    current_time += 10000
    jest.spyOn(Date, 'now').mockImplementation(() => current_time)
    Linking.canOpenURL = jest.fn(() => Promise.resolve(true))
    Linking.openURL = jest.fn(() => Promise.resolve())
    await App.set_navigation(null)
    await App.set_navigation_ready(false)
    await App.set_current_tab_key('Timeline')
    await App.set_is_loading(true)
    Push.replay_pending_notification.mockReset()
    Push.check_and_remove_notifications_with_post_id.mockReset()
    CommonActions.reset.mockClear()
    MicroBlogApi.get_profile.mockReset()
    WebBrowser.openBrowserAsync.mockClear()
  })

  test('starts in a loading state before hydrate finishes', () => {
    expect(App.is_loading).toBe(true)
  })

  test('refreshes the selected account when returning from the browser', async () => {
    const refreshAccountSettingsIfNeeded = jest.fn()
    const user = jest.replaceProperty(Auth, 'selected_user', { refreshAccountSettingsIfNeeded })
    try {
      await App.handle_app_state_change('background')
      expect(refreshAccountSettingsIfNeeded).not.toHaveBeenCalled()
      await App.handle_app_state_change('active')
      expect(refreshAccountSettingsIfNeeded).toHaveBeenCalledTimes(1)
    }
    finally {
      user.restore()
    }
  })

  afterEach(() => {
    Date.now.mockRestore()
  })

  test('waits for navigation readiness before consuming a pending tab reset', async () => {
    const resetRoot = jest.fn()
    const isReady = jest.fn(() => false)
    const navigation = {
      isReady,
      resetRoot
    }
    const reset_state = {
      index: 0,
      routes: [{ name: 'Tabs' }]
    }

    await App.reset_to_tabs()
    expect(resetRoot).not.toHaveBeenCalled()

    await App.set_navigation(navigation)
    expect(resetRoot).not.toHaveBeenCalled()

    isReady.mockReturnValue(true)
    await App.set_navigation_ready(true)
    expect(resetRoot).toHaveBeenCalledWith(reset_state)

    await App.set_navigation_ready(true)
    expect(resetRoot).toHaveBeenCalledTimes(1)
  })

  test('consumes a pending tab reset when the navigation ref is already ready', async () => {
    const resetRoot = jest.fn()
    const navigation = {
      isReady: jest.fn(() => true),
      resetRoot
    }
    const reset_state = {
      index: 0,
      routes: [{ name: 'Tabs' }]
    }

    await App.reset_to_tabs()
    await App.set_navigation(navigation)

    expect(resetRoot).toHaveBeenCalledWith(reset_state)

    await App.set_navigation_ready(true)
    expect(resetRoot).toHaveBeenCalledTimes(1)
  })

  test('lets direct webview post open URLs navigate to conversation', async () => {
    const navigation = {
      isReady: jest.fn(() => true),
      navigate: jest.fn()
    }

    await App.set_navigation(navigation)
    await App.set_navigation_ready(true)
    await App.handle_url_from_webview('microblog://open/123')

    expect(navigation.navigate).toHaveBeenCalledWith('Timeline-Conversation', { conversation_id: '123' })
  })

  test.each([
    ['microblog://user/shared.example/alice', 'shared.example/alice'],
    ['microblog://user/shared.example/u/alice', 'shared.example/u/alice'],
    ['microblog://user/shared.example%2Fu%2Fbob/', 'shared.example/u/bob'],
    ['microblog://user/alice%40social.example', 'alice@social.example']
  ])('keeps the full username from %s', async (url, username) => {
    const navigation = { isReady: () => true, navigate: jest.fn(), getState: () => null }
    await App.set_navigation(navigation)
    await App.handle_url_from_webview(url)
    expect(navigation.navigate).toHaveBeenCalledWith('Timeline-Profile', { username })
  })

  test.each([
    ['shared.example/alice42', 'shared.example/alice42'],
    ['shared.example/u/alice/?ref=post', 'shared.example/u/alice'],
    ['shared.example%2Fpeople%2Fbob', 'shared.example/people/bob']
  ])('verifies the full profile link %s', async (path, username) => {
    const navigation = { isReady: () => true, navigate: jest.fn(), getState: () => null }
    await App.set_navigation(navigation)
    MicroBlogApi.get_profile.mockResolvedValueOnce({ _microblog: { username } })
    await App.handle_url_from_webview(`https://micro.blog/${path}`)
    expect(MicroBlogApi.get_profile).toHaveBeenCalledWith(username)
    expect(navigation.navigate).toHaveBeenCalledWith('Timeline-Profile', { username })
  })

  test.each(['shared.example', 'shared.example/alice42', 'shared.example/u/alice'])('opens posts by %s as conversations', async username => {
    const navigation = { isReady: () => true, navigate: jest.fn() }
    await App.set_navigation(navigation)
    await App.handle_url_from_webview(`https://micro.blog/${username}/123`)
    expect(navigation.navigate).toHaveBeenCalledWith('Timeline-Conversation', { conversation_id: '123' })
    expect(MicroBlogApi.get_profile).not.toHaveBeenCalled()
  })

  test('searches for and completes the last username including its path', async () => {
    const post = { post_text: '@shared.example/u/alice @shared.example/u/al', set_post_text: jest.fn() }
    MicroBlogApi.find_users.mockResolvedValueOnce({ contacts: [] })
    await App.check_usernames(post.post_text)
    expect(MicroBlogApi.find_users).toHaveBeenCalledWith('shared.example/u/al')
    await App.update_autocomplete('shared.example/u/alex', post)
    expect(post.set_post_text).toHaveBeenCalledWith('@shared.example/u/alice @shared.example/u/alex ')
  })

  test('opens a verified timeline profile with the username returned by the server', async () => {
    const navigation = { isReady: () => true, navigate: jest.fn(), getState: () => null }
    await App.set_navigation(navigation)
    await App.set_navigation_ready(true)
    MicroBlogApi.get_profile.mockResolvedValueOnce({ _microblog: { username: 'alice' } })

    await App.handle_url_from_webview('https://micro.blog/Alice/?source=timeline#profile')

    expect(MicroBlogApi.get_profile).toHaveBeenCalledWith('Alice')
    expect(navigation.navigate).toHaveBeenCalledWith('Timeline-Profile', { username: 'alice' })
    expect(WebBrowser.openBrowserAsync).not.toHaveBeenCalled()
  })

  test('suppresses a duplicate conversation tap while verifying a profile link', async () => {
    const navigation = { isReady: () => true, navigate: jest.fn(), getState: () => null }
    await App.set_navigation(navigation)
    await App.set_navigation_ready(true)
    let resolve_profile
    MicroBlogApi.get_profile.mockReturnValueOnce(new Promise(resolve => {
      resolve_profile = resolve
    }))

    const link = App.handle_url_from_webview('https://micro.blog/alice')
    await App.handle_url_from_webview('microblog://open/123')
    expect(navigation.navigate).not.toHaveBeenCalled()

    resolve_profile({ _microblog: { username: 'alice' } })
    await link
    expect(navigation.navigate).toHaveBeenCalledTimes(1)
    expect(navigation.navigate).toHaveBeenCalledWith('Timeline-Profile', { username: 'alice' })
  })

  test.each([
    ['move', API_ERROR],
    ['shared.example/u/unknown', API_ERROR],
    ['register?source=timeline', API_ERROR],
    ['unknown', { items: [] }]
  ])('opens the original browser URL for %s when there is no profile', async (path, response) => {
    const navigation = { isReady: () => true, navigate: jest.fn() }
    await App.set_navigation(navigation)
    await App.set_navigation_ready(true)
    MicroBlogApi.get_profile.mockResolvedValueOnce(response)
    const url = `https://micro.blog/${path}`

    await App.handle_url_from_webview(url)

    expect(MicroBlogApi.get_profile).toHaveBeenCalledWith(path.split('?')[0])
    expect(navigation.navigate).not.toHaveBeenCalled()
    expect(WebBrowser.openBrowserAsync).toHaveBeenCalledWith(url, expect.any(Object))
  })

  test.each([
    'https://micro.blog/about/social',
    'https://micro.blog/account/logs/errors',
    'https://example.com/?next=https://micro.blog/alice'
  ])('opens %s in the browser without looking up a profile', async url => {
    await App.handle_url_from_webview(url)

    expect(MicroBlogApi.get_profile).not.toHaveBeenCalled()
    expect(WebBrowser.openBrowserAsync).toHaveBeenCalledWith(url, expect.any(Object))
  })

  test('suppresses a conversation URL immediately after a webview link', async () => {
    const navigation = {
      isReady: jest.fn(() => true),
      navigate: jest.fn()
    }

    await App.set_navigation(navigation)
    await App.set_navigation_ready(true)
    await App.handle_url_from_webview('https://example.com/article')
    await App.handle_url_from_webview('https://micro.blog/example/123')

    expect(navigation.navigate).not.toHaveBeenCalled()

    current_time += 1000
    await App.handle_url_from_webview('microblog://open/456')

    expect(navigation.navigate).toHaveBeenCalledWith('Timeline-Conversation', { conversation_id: '456' })
  })
})

describe('Reply refresh', () => {
  const Reply = jest.requireActual('../../src/stores/Reply').default

  test('keeps authors on the same domain distinct when replying to everyone or removing one', async () => {
    const reply = getType(Reply).create({
      conversation_users: ['shared.example', 'shared.example/u/al', 'shared.example/u/alice'].map(username => ({ username }))
    })
    await reply.set_reply_text('@shared.example/u/alice hello')
    expect(reply.is_user_mentioned('shared.example')).toBe(false)
    expect(reply.is_user_mentioned('shared.example/u/al')).toBe(false)
    await reply.reply_all()
    expect(reply.reply_text).toBe('@shared.example/u/alice hello @shared.example @shared.example/u/al ')
    expect(reply.sorted_conversation_users().map(u => u.username)).toEqual(['shared.example/u/alice', 'shared.example', 'shared.example/u/al'])
    await reply.toggle_mention('shared.example')
    expect(reply.reply_text).toBe('@shared.example/u/alice hello @shared.example/u/al ')
  })

  afterEach(async () => {
    await App.clear_current_web_view_ref()
    await App.set_conversation_screen_focused(false)
  })

  test.each([false, true])('sends a reply without reloading the page (conversation focused: %s)', async conversation_focused => {
    const web_view = { reload: jest.fn(), injectJavaScript: jest.fn() }
    MicroBlogApi.send_reply.mockResolvedValueOnce(true)
    await App.set_current_web_view_ref(web_view)
    await App.set_conversation_screen_focused(conversation_focused)
    await Reply.set_reply_text('Thanks!')

    await expect(Reply.send_reply()).resolves.toBe(true)
    expect(web_view.reload).not.toHaveBeenCalled()
    expect(web_view.injectJavaScript).toHaveBeenCalledTimes(conversation_focused ? 1 : 0)
  })
})

describe('App auth callback URLs', () => {
  let url_event_handler

  beforeEach(async () => {
    Login.is_loading = false
    Login.can_handle_open_url.mockReset()
    Login.trigger_login_from_url.mockReset()
    Login.can_handle_open_url.mockReturnValue(false)
    Linking.getInitialURL = jest.fn(() => Promise.resolve(null))
    if (!url_event_handler) {
      Linking.addEventListener = jest.fn((type, handler) => {
        if (type === 'url') {
          url_event_handler = handler
        }
        return { remove: jest.fn() }
      })
      await App.set_up_url_listener()
    }
  })

  test('resumes external authorization from a cold-launch URL', async () => {
    const callback_url = 'microblog://indieauth?code=abc123&state=compact-state'
    Linking.getInitialURL.mockResolvedValue(callback_url)
    const cold_app = getType(App).create()
    await cold_app.set_up_url_listener()
    expect(Services.check_micropub_credentials_and_proceed_setup).toHaveBeenCalledWith(callback_url)
  })

  test('handles an external callback while the app is running', () => {
    Services.check_micropub_credentials_and_proceed_setup.mockClear()
    const callback_url = 'microblog://indieauth?code=abc123&state=compact-state'
    url_event_handler({ url: callback_url })
    expect(Services.check_micropub_credentials_and_proceed_setup).toHaveBeenCalledWith(callback_url)
  })

  test('does not resume external authorization without a signed-in account', async () => {
    Services.check_micropub_credentials_and_proceed_setup.mockClear()
    Auth.is_logged_in.mockReturnValueOnce(false)
    Linking.getInitialURL.mockResolvedValue('microblog://indieauth?code=abc123&state=compact-state')
    await getType(App).create().set_up_url_listener()
    expect(Services.check_micropub_credentials_and_proceed_setup).not.toHaveBeenCalled()
  })

  test('signs in from a Micro.blog auth callback while the auth sheet is still open', async () => {
    const callback_url = 'microblog://auth/callback?code=27D1AEC374F9F621CB2D&state=4f36064754e102267754952f2535ce21'
    Login.is_loading = true
    Login.can_handle_open_url.mockReturnValue(true)

    url_event_handler({ url: callback_url })

    expect(Login.trigger_login_from_url).toHaveBeenCalledWith(callback_url)
  })
})

describe('Publishing completion', () => {
  afterEach(async () => {
    await App.hide_publishing_progress()
    jest.restoreAllMocks()
  })

  test('shows the third-party Location without polling Micro.blog', async () => {
    MicroBlogApi.check_publishing_progress.mockClear()
    await App.show_publishing_progress(false, 'https://third.example/post/1')
    expect(App.latest_published_url).toBe('https://third.example/post/1')
    expect(App.is_publishing).toBe(false)
    expect(App.publishing_progress_visible).toBe(true)
    expect(MicroBlogApi.check_publishing_progress).not.toHaveBeenCalled()
  })

  test('keeps the existing Micro.blog publishing progress behavior', async () => {
    MicroBlogApi.check_publishing_progress.mockResolvedValue({
      is_publishing: false, publishing_progress: 1, latest_url: 'https://blog.example/post/1'
    })
    await App.show_publishing_progress(true)
    expect(MicroBlogApi.check_publishing_progress).toHaveBeenCalled()
    expect(App.latest_published_url).toBe('https://blog.example/post/1')
  })

  test('does not let an earlier Micro.blog poll replace a third-party result', async () => {
    let finish_poll
    MicroBlogApi.check_publishing_progress.mockReturnValue(new Promise(resolve => { finish_poll = resolve }))
    await App.show_publishing_progress(true)
    await App.show_publishing_progress(false, 'https://third.example/post/1')
    finish_poll({ is_publishing: false, publishing_progress: 1, latest_url: 'https://blog.example/old-post' })
    await Promise.resolve()
    expect(App.latest_published_url).toBe('https://third.example/post/1')
  })

  test('finishes without polling when a third-party response has no Location', async () => {
    const toast = jest.spyOn(App, 'show_toast').mockImplementation(() => {})
    MicroBlogApi.check_publishing_progress.mockClear()
    await App.show_publishing_progress(false)
    expect(App.is_publishing).toBe(false)
    expect(App.publishing_progress_visible).toBe(false)
    expect(toast).toHaveBeenCalledWith('Post sent.')
    expect(MicroBlogApi.check_publishing_progress).not.toHaveBeenCalled()
  })
})
