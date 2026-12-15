import { applySnapshot, destroy, getSnapshot } from 'mobx-state-tree'
import MicroBlogApi, { LOGIN_ERROR } from '../../src/api/MicroBlogApi'
import TimelineScreen from '../../src/screens/timeline/timeline'
import App from '../../src/stores/App'
import Auth from '../../src/stores/Auth'
import Tokens from '../../src/stores/Tokens'
import User from '../../src/stores/models/User'

jest.mock('mobx-react', () => ({ observer: component => component }))
jest.mock('react-native-screens/experimental', () => ({ SafeAreaView: 'SafeAreaView' }))
jest.mock('expo-secure-store', () => ({}))
jest.mock('../../src/components/generic/generic_screen', () => 'GenericScreen')
jest.mock('../../src/stores/Auth', () => ({ is_logged_in: () => true }))
jest.mock('../../src/stores/App', () => ({
  open_url: jest.fn(),
  set_is_loading_highlights: jest.fn(),
  should_reload_web_view: () => false,
  theme_input_background_color: () => '#f1f1f1',
  theme_text_color: () => '#000',
  theme_header_button_background_color: () => '#fff',
  theme_button_text_color: () => '#222',
  theme_border_color: () => '#eee'
}))
jest.mock('../../src/stores/Push', () => ({}))
jest.mock('../../src/stores/models/Posting', () => require('mobx-state-tree').types.model({}))
jest.mock('../../src/stores/models/Muting', () => require('mobx-state-tree').types.model({}))
jest.mock('../../src/api/MicroBlogApi', () => ({
  __esModule: true,
  LOGIN_ERROR: 2,
  LOGIN_TOKEN_INVALID: 4,
  default: {
    login_with_token: jest.fn(),
    get_push_info: async () => [],
    bookmark_tags: async () => [],
    bookmark_recent_tags: async () => []
  }
}))

const verify = MicroBlogApi.login_with_token
const banner = () => new TimelineScreen({}).render().props.children

beforeEach(() => {
  jest.spyOn(console, 'log').mockImplementation(() => {})
  verify.mockReset()
  applySnapshot(Tokens, { tokens: [
    { username: 'alice', token: 'alice-token' },
    { username: 'bob', token: 'bob-token' }
  ] })
})

afterEach(() => jest.restoreAllMocks())

test('a single startup check displays a warning only on the affected account’s timeline', async () => {
  verify.mockResolvedValueOnce({ username: 'alice', avatar: 'alice.jpg', is_crossposting_reset: true })
  const alice = User.create({ username: 'alice' })
  Auth.selected_user = alice
  await Promise.resolve()
  expect(verify).toHaveBeenCalledTimes(1)
  expect(verify).toHaveBeenCalledWith('alice-token')
  expect(getSnapshot(alice)).toMatchObject({ avatar: 'alice.jpg', is_crossposting_reset: true })
  const [message, button] = banner().props.children.props.children
  expect(message.props.children).toBe('Cross-posting has been reset and will need to be reauthorized.')
  expect(button.props.children.props.children).toBe('Show Cross-posting')
  button.props.onPress()
  expect(App.open_url).toHaveBeenCalledWith('https://micro.blog/account/crossposting', true)

  verify.mockResolvedValueOnce({ username: 'bob' })
  Auth.selected_user = User.create({ username: 'bob' })
  await Promise.resolve()
  expect(banner()).toBeFalsy()
  Auth.selected_user = alice
  expect(banner()).toBeTruthy()
})

test.each([{}, { is_crossposting_reset: false }])('rechecks pending resets immediately and clears on successful verification %j', async resolved => {
  const now = jest.spyOn(Date, 'now').mockReturnValue(1000)
  verify.mockResolvedValueOnce(LOGIN_ERROR)
  const user = User.create({ username: 'alice', is_crossposting_reset: true, is_premium: true })
  await Promise.resolve()
  expect(user.is_crossposting_reset).toBe(true)
  verify.mockResolvedValueOnce({ username: 'bob' })
  await user.refreshAccountSettingsIfNeeded()
  expect(user.is_crossposting_reset).toBe(true)

  verify.mockResolvedValueOnce({ username: 'alice', ...resolved })
  await user.refreshAccountSettingsIfNeeded()
  expect(user.is_crossposting_reset).toBe(false)
  expect(user.is_premium).toBe(true)
  await user.refreshAccountSettingsIfNeeded()
  expect(verify).toHaveBeenCalledTimes(3)
  now.mockReturnValue(1000 + 5 * 60 * 1000)
  verify.mockResolvedValueOnce({ username: 'alice', is_crossposting_reset: true, token: 'rotated' })
  await user.refreshAccountSettingsIfNeeded()
  expect(user.is_crossposting_reset).toBe(true)
  expect(user.token()).toBe('rotated')
})

test('ignores a pending verification after a new sign-in or sign-out', async () => {
  let finish
  verify.mockReturnValueOnce(new Promise(resolve => { finish = resolve }))
  const user = User.create({ username: 'alice', is_crossposting_reset: true })
  await user.refreshAccountSettingsIfNeeded()
  expect(verify).toHaveBeenCalledTimes(1)
  await Tokens.add_new_token('alice', 'new-token')
  finish({ username: 'alice', token: 'old-token' })
  await Promise.resolve()
  expect(user.token()).toBe('new-token')
  expect(user.is_crossposting_reset).toBe(true)

  verify.mockResolvedValueOnce({ username: 'alice', token: 'stale' })
  const checking = user.refreshAccountSettingsIfNeeded()
  destroy(user)
  await checking
  expect(Tokens.token_for_username('alice').token).toBe('new-token')
})
