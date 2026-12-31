import * as React from 'react'
import { act, create } from 'react-test-renderer'
import { runInNewContext } from 'node:vm'
import WebErrorViewModule from '../../src/components/web/error_view'
import WebViewModule from '../../src/components/web/webview_module'
import ProfileScreen from '../../src/screens/profile/profile'
import FollowingScreen from '../../src/screens/following/following'
import App from '../../src/stores/App'
import Auth from '../../src/stores/Auth'

jest.mock('mobx-react', () => ({ observer: component => component }))
jest.mock('@react-navigation/native', () => ({ useIsFocused: () => true }))
jest.mock('react-native-safe-area-context', () => ({ useSafeAreaInsets: () => ({ bottom: 0 }) }))
jest.mock('react-native-gesture-handler', () => ({ ScrollView: 'ScrollView' }))
jest.mock('react-native-webview', () => 'WebView')
jest.mock('../../src/components/profile/profile_header', () => 'ProfileHeader')
jest.mock('../../src/components/info/muted_message', () => 'MutedMessage')
jest.mock('../../src/components/common/horizontal_safe_area_view', () => 'SafeArea')
jest.mock('../../src/utils/ui', () => ({ tabBarBottomInset: () => 0 }))
jest.mock('../../src/stores/Reply', () => ({}))
jest.mock('../../src/stores/Auth', () => ({
  is_logged_in: () => true,
  selected_user: { token: () => 'test' },
  set_did_load_one_or_more_webviews: jest.fn()
}))
jest.mock('../../src/stores/App', () => ({
  theme: 'light',
  app_state: 'active',
  web_font_scale: () => 1,
  theme_background_color: () => '#fff',
  theme_loading_banner_background_color: () => '#fff',
  theme_border_color: () => '#ddd',
  theme_section_background_color: () => '#eee',
  theme_accent_color: () => '#f80',
  theme_text_color: () => '#000',
  is_dark_mode: () => false,
  should_reload_web_view: () => false,
  set_current_web_view_ref: jest.fn(),
  clear_current_web_view_ref: jest.fn()
}))

const url = 'https://micro.blog/hybrid/posts?theme=light'
const native = { reload: jest.fn(), injectJavaScript: jest.fn() }
let screen
const instance = () => screen.root.findByType('WebView')
const webView = () => instance().props
const bannerVisible = () => screen.root.findAllByProps({ accessibilityLabel: 'Loading posts...' }).length > 0
const advance = ms => act(() => jest.advanceTimersByTime(ms))
const bannerProgress = () => screen.root.findByProps({ accessibilityLabel: 'Loading posts...' }).props.accessibilityValue.now
const expectBannerCompletion = () => {
  expect(bannerProgress()).toBe(100)
  advance(200)
  expect(bannerVisible()).toBe(true)
  advance(200)
  expect(bannerVisible()).toBe(false)
}
const start = navigationType => act(() => webView().onLoadStart({ nativeEvent: { navigationType, url } }))
const progress = value => act(() => webView().onLoadProgress({ nativeEvent: { progress: value, url } }))
const finish = () => act(() => {
  webView().onLoad({ nativeEvent: { url } })
  webView().onLoadEnd({ nativeEvent: { url } })
})

function documentReady() {
  const style = { setProperty: jest.fn() }
  const postMessage = data => webView().onMessage({ nativeEvent: { data, url } })
  act(() => {
    runInNewContext(webView().injectedJavaScript, {
      window: { ReactNativeWebView: { postMessage } },
      document: {
        documentElement: { style },
        body: { style },
        querySelector: () => ({ setAttribute: jest.fn() }),
        getElementsByTagName: () => [{ appendChild: jest.fn() }],
        addEventListener: jest.fn()
      }
    })
  })
}

beforeEach(() => {
  jest.useFakeTimers()
  jest.clearAllMocks()
  Auth.did_load_one_or_more_webviews = false
  Auth.set_did_load_one_or_more_webviews.mockImplementation(() => {
    Auth.did_load_one_or_more_webviews = true
  })
  App.app_state = 'active'
  App.web_view_epoch = 0
  act(() => {
    screen = create(<WebViewModule endpoint="hybrid/posts" />, {
      createNodeMock: node => node.type === 'WebView' ? native : null
    })
  })
  start('other')
})

afterEach(() => {
  act(() => screen.unmount())
  jest.useRealTimers()
})

test('the profile header gets the full name and hybrid requests encode it as one segment', () => {
  Auth.did_load_one_or_more_webviews = true
  const route = { params: { username: 'shared.example/u/bob' } }
  act(() => screen.update(<ProfileScreen route={route} />))
  expect(screen.root.findByType('ProfileHeader').props.username).toBe(route.params.username)
  expect(webView().source.uri).toContain('/hybrid/posts/shared.example%2Fu%2Fbob?')
  act(() => screen.update(<FollowingScreen route={route} />))
  expect(webView().source.uri).toContain('/hybrid/users/discover/shared.example%2Fu%2Fbob?')
})

test('iOS waits for the first native sign-in load but can display subsequent tabs before images finish', () => {
  documentReady()
  progress(1)
  advance(9000)
  expect(bannerVisible()).toBe(true)
  expect(Auth.set_did_load_one_or_more_webviews).not.toHaveBeenCalled()
  finish()
  expectBannerCompletion()
  act(() => screen.update(<WebViewModule key="next" endpoint="hybrid/posts" />))
  progress(0.1)
  start('other')
  expect(bannerProgress()).toBe(10)
  documentReady()
  expectBannerCompletion()
  expect(Auth.set_did_load_one_or_more_webviews).toHaveBeenCalledTimes(1)
})

test('iOS refresh dismisses the banner before images finish and a late finish does not scroll', () => {
  finish()
  advance(500)
  expect(bannerVisible()).toBe(false)

  start('reload')
  expect(bannerVisible()).toBe(true)
  const original = instance()
  documentReady()
  expectBannerCompletion()
  advance(9000)
  expect(instance()).toBe(original)
  finish()
  advance(500)
  expect(native.injectJavaScript).not.toHaveBeenCalledWith(expect.stringContaining('scrollTo'))
})

test('iOS preserves progress before reload starts and fills the bar when the page is ready', () => {
  finish()
  advance(500)
  progress(0.1)
  expect(bannerVisible()).toBe(false)
  start('reload')
  expect(bannerProgress()).toBe(10)
  progress(0.3)
  progress(0.2)
  expect(bannerProgress()).toBe(30)
  documentReady()
  progress(1)
  finish()
  expectBannerCompletion()
})

test('a second pull cancels the previous banner dismissal', () => {
  finish()
  advance(500)
  start('reload')
  documentReady()
  advance(250)
  start('reload')
  progress(0.4)
  advance(500)
  expect(bannerProgress()).toBe(40)
  finish()
  expectBannerCompletion()
})

test('100% hides the banner even if WebKit cancelled the refresh and left the old page visible', () => {
  finish()
  advance(500)
  const original = instance()
  start('reload')
  progress(0.5)
  expect(bannerVisible()).toBe(true)
  progress(1)
  expectBannerCompletion()
  progress(0.8)
  expect(bannerVisible()).toBe(false)
  advance(8000)
  expect(instance()).not.toBe(original)
  start('other')
  documentReady()
  expectBannerCompletion()
})

test.each(['reload', 'other'])('a fresh document prevents recovery after a same-page %s navigation reaches full progress', navigationType => {
  finish()
  advance(500)
  const original = instance()
  start(navigationType)
  progress(1)
  expectBannerCompletion()
  documentReady()
  advance(9000)
  expect(instance()).toBe(original)
  start('reload')
  expect(bannerVisible()).toBe(true)
  finish()
  expectBannerCompletion()
})

test('opening the same URL in a new WebView is not a pull to refresh', () => {
  finish()
  advance(500)
  App.web_view_epoch++
  act(() => screen.update(<WebViewModule endpoint="hybrid/posts" />))
  const replacement = instance()
  start('other')
  advance(9000)
  expect(instance()).toBe(replacement)
  finish()
  advance(500)
  expect(bannerVisible()).toBe(false)
})

test.each([['native load', finish], ['document ready', documentReady]])('a fast reload can start and finish via %s within one React update', (_, complete) => {
  finish()
  advance(500)
  const original = instance()
  act(() => {
    start('reload')
    complete()
  })
  expect(bannerVisible()).toBe(false)
  advance(9000)
  expect(instance()).toBe(original)
})

test('a stalled refresh starts a new WebView request even if the user keeps pulling', () => {
  finish()
  advance(500)
  const original = instance()
  start('reload')
  progress(0.3)
  advance(5000)
  start('reload')
  expect(bannerProgress()).toBe(30)
  advance(2999)
  expect(instance()).toBe(original)
  advance(1)
  const replacement = instance()
  expect(replacement).not.toBe(original)
  expect(webView().source.uri).toBe(url + '&show_actions=true&fontsize=17')
  expect(webView().pullToRefreshEnabled).toBe(true)
  expect(bannerVisible()).toBe(true)
  start('other')
  documentReady()
  expectBannerCompletion()
  advance(9000)
  expect(instance()).toBe(replacement)
  expect(Auth.set_did_load_one_or_more_webviews).toHaveBeenCalledTimes(1)

  start('reload')
  expect(bannerVisible()).toBe(true)
  finish()
  expectBannerCompletion()
  advance(9000)
  expect(instance()).toBe(replacement)
})

test('a stalled replacement offers a manual retry instead of looping', () => {
  finish()
  advance(500)
  start('reload')
  advance(8000)
  const replacement = instance()
  start('other')
  progress(1)
  expectBannerCompletion()
  advance(30000)
  expect(instance()).toBe(replacement)
  expect(bannerVisible()).toBe(false)
  const retry = screen.root.findByType(WebErrorViewModule)
  act(() => retry.props.on_retry())
  expect(instance()).not.toBe(replacement)
  expect(bannerVisible()).toBe(true)
  start('other')
  finish()
  expectBannerCompletion()
  expect(screen.root.findAllByType(WebErrorViewModule)).toHaveLength(0)
})

test('a late response can still replace the timeout message', () => {
  finish()
  advance(500)
  start('reload')
  advance(8000)
  const replacement = instance()
  start('other')
  advance(8000)
  expect(screen.root.findAllByType(WebErrorViewModule)).toHaveLength(1)
  documentReady()
  expect(screen.root.findAllByType(WebErrorViewModule)).toHaveLength(0)
  expect(instance()).toBe(replacement)
})

test('a network failure during refresh leaves retry to the native error view', () => {
  finish()
  advance(500)
  const original = instance()
  start('reload')
  const error = { nativeEvent: { url, code: -1009, description: 'Offline' } }
  act(() => {
    webView().onError(error)
    webView().onLoadEnd(error)
  })
  advance(9000)
  expect(bannerVisible()).toBe(false)
  expect(instance()).toBe(original)
  expect(Auth.did_load_one_or_more_webviews).toBe(true)
})

test('a refresh cannot remount the WebView in the background', () => {
  finish()
  advance(500)
  const original = instance()
  start('reload')
  App.app_state = 'background'
  act(() => screen.update(<WebViewModule endpoint="hybrid/posts" />))
  advance(30000)
  expect(instance()).toBe(original)
  App.app_state = 'active'
  act(() => screen.update(<WebViewModule endpoint="hybrid/posts" />))
  documentReady()
  advance(9000)
  expect(instance()).toBe(original)
})
