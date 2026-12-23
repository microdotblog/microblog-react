import * as React from 'react'
import { Alert, Platform, StyleSheet } from 'react-native'
import ContextMenu from 'react-native-context-menu-view'
import Clipboard from '@react-native-clipboard/clipboard'
import ReplyCell from '../../src/components/cells/reply_cell'
import PostCell from '../../src/components/cells/post_cell'
import PageCell from '../../src/components/cells/page_cell'
import SwipeableRow from '../../src/components/cells/swipeable_row'
import App from '../../src/stores/App'
import Auth from '../../src/stores/Auth'
import MicroBlogApi, { API_ERROR } from '../../src/api/MicroBlogApi'

jest.mock('mobx-react', () => ({ observer: component => component }))
jest.mock('react-native-context-menu-view', () => 'ContextMenu')
jest.mock('react-native-gesture-handler/Swipeable', () => 'Swipeable')
jest.mock('react-native-gesture-handler', () => ({ RectButton: 'RectButton' }))
jest.mock('react-native-sfsymbols', () => ({ SFSymbol: 'SFSymbol' }))
jest.mock('react-native-svg', () => ({ __esModule: true, default: 'Svg', Path: 'Path' }))
jest.mock('@react-native-clipboard/clipboard', () => ({ setString: jest.fn() }))
jest.mock('react-native-simple-toast', () => ({ showWithGravity: jest.fn(), SHORT: 0, CENTER: 1 }))
jest.mock('../../src/components/common/MBImage', () => 'MBImage')
jest.mock('../../src/stores/Auth', () => ({}))
jest.mock('../../src/stores/App', () => ({
  navigate_to_screen: jest.fn(),
  open_url: jest.fn(),
  open_sheet: jest.fn(),
  theme_alt_background_div_color: () => '#ccc',
  theme_background_color_secondary: () => '#fff',
  theme_section_background_color: () => '#eee',
  theme_button_text_color: () => '#111',
  theme_text_color: () => '#000',
  theme_default_font_size: () => 16
}))
jest.mock('../../src/api/MicroBlogApi', () => ({
  __esModule: true,
  API_ERROR: 5,
  default: { get_conversation_id_for_url: jest.fn() }
}))

beforeEach(() => {
  jest.clearAllMocks()
  jest.spyOn(Alert, 'alert').mockImplementation(() => {})
})
afterEach(() => jest.restoreAllMocks())

const makeReply = () => ({
  id: '12345', url: 'https://micro.blog/alice/12345', content_text: 'A reply',
  can_edit: jest.fn(() => true), relative_date: () => '1 hour ago',
  trigger_edit: jest.fn(), trigger_delete: jest.fn()
})

test('Replies wraps the row in a context menu with Delete last', () => {
  const reply = makeReply()
  const cell = new ReplyCell({ reply })
  const menu = cell.render().props.children
  expect(menu.type).toBe(ContextMenu)
  expect(menu.props.actions.map(action => action.title)).toEqual(['Edit', 'Copy Link', 'Open in Browser', 'Show Conversation', 'Delete'])
  expect(menu.props.actions.find(action => action.title === 'Delete').destructive).toBe(true)

  for (const name of ['Edit', 'Copy Link', 'Open in Browser', 'Show Conversation', 'Delete']) {
    menu.props.onPress({ nativeEvent: { name } })
  }
  expect(reply.trigger_edit).toHaveBeenCalledTimes(1)
  expect(reply.trigger_delete).toHaveBeenCalledTimes(1)
  expect(Clipboard.setString).toHaveBeenCalledWith(reply.url)
  expect(App.open_url).toHaveBeenCalledWith(reply.url)
  expect(App.navigate_to_screen).toHaveBeenCalledWith('open', reply.id)
})

test('older replies keep Edit disabled and cannot invoke the editor through the menu', () => {
  const reply = makeReply()
  reply.can_edit.mockReturnValue(false)
  const cell = new ReplyCell({ reply })
  expect(cell.make_context_menu(reply).find(action => action.title === 'Edit').disabled).toBe(true)
  const menu = cell.render().props.children
  menu.props.onPress({ nativeEvent: { name: 'Edit' } })
  expect(menu.props.children.props.accessibilityActions.map(action => action.name)).not.toContain('Edit')
  expect(reply.trigger_edit).not.toHaveBeenCalled()
})

test('a reply without a URL cannot copy or open a missing link', () => {
  const reply = { ...makeReply(), url: null }
  const cell = new ReplyCell({ reply })
  expect(cell.make_context_menu(reply).find(action => action.title === 'Copy Link').disabled).toBe(true)
  expect(cell.make_context_menu(reply).find(action => action.title === 'Open in Browser').disabled).toBe(true)
  const menu = cell.render().props.children
  menu.props.onPress({ nativeEvent: { name: 'Copy Link' } })
  menu.props.onPress({ nativeEvent: { name: 'Open in Browser' } })
  expect(menu.props.children.props.accessibilityActions.map(action => action.name)).toEqual(['Edit', 'Show Conversation', 'Delete'])
  expect(Clipboard.setString).not.toHaveBeenCalled()
  expect(App.open_url).not.toHaveBeenCalled()
})

function swipeLeft(cell) {
  const row = cell.render()
  expect(row.type).toBe(SwipeableRow)
  const swipeable = new SwipeableRow(row.props).render()
  const close = jest.fn()
  const actions = swipeable.props.renderRightActions({ interpolate: () => 1 }, null, { close })
  return { actions, buttons: React.Children.toArray(actions.props.children), close }
}

test('VoiceOver can delete a reply from its row without focusing the swipe buttons', () => {
  const reply = makeReply()
  const cell = new ReplyCell({ reply })
  const { actions, buttons } = swipeLeft(cell)
  expect(actions.props.accessibilityElementsHidden).toBe(true)
  expect(buttons).toHaveLength(1)
  expect(buttons[0].props.children[1].props.children).toBe('Delete')

  const row = cell.render().props.children.props.children
  row.props.onAccessibilityAction({ nativeEvent: { actionName: 'Delete' } })
  expect(reply.trigger_delete).toHaveBeenCalledTimes(1)
})

test.each(['ios', 'android'])('drafts reveal circular Publish and Delete buttons on %s', platform => {
  jest.replaceProperty(Platform, 'OS', platform)
  const service = { publish_draft: jest.fn(), trigger_post_delete: jest.fn() }
  Auth.selected_user = { posting: { selected_service: service } }
  const post = {
    post_status: 'draft', is_draft: () => true, images_from_content: () => [],
    plain_text_content: () => 'Draft', nice_local_published_date: () => 'Today'
  }
  const { buttons, close } = swipeLeft(new PostCell({ post }))
  expect(buttons).toHaveLength(2)
  for (const [index, button] of buttons.entries()) {
    const [circle, label] = button.props.children
    expect(label.props.children).toBe(index === 0 ? 'Publish' : 'Delete')
    expect(StyleSheet.flatten(circle.props.style)).toMatchObject({ width: 44, height: 44, borderRadius: 22 })
    expect(circle.props.children.type).toBe(platform === 'ios' ? 'SFSymbol' : 'Svg')
  }
  buttons[0].props.onPress()
  expect(service.publish_draft).toHaveBeenCalledWith(post)
  expect(service.trigger_post_delete).not.toHaveBeenCalled()
  buttons[1].props.onPress()
  expect(service.trigger_post_delete).toHaveBeenCalledWith(post)
  expect(close).toHaveBeenCalledTimes(2)
})

test('the page swipe button opens the delete confirmation for that page', () => {
  const service = { trigger_page_delete: jest.fn() }
  Auth.selected_user = { posting: { selected_service: service } }
  const page = { images_from_content: () => [], plain_text_content: () => 'About', nice_local_published_date: () => 'Today' }
  const { buttons, close } = swipeLeft(new PageCell({ page }))
  expect(buttons).toHaveLength(1)
  buttons[0].props.onPress()
  expect(service.trigger_page_delete).toHaveBeenCalledWith(page)
  expect(close).toHaveBeenCalledTimes(1)
})

const published_post = { uid: 'blog-post-987', post_status: 'published', published: '2020-01-01T12:00:00Z', url: 'https://alice.example/post.html' }

test('drafts offer Schedule immediately after Publish and open the scheduling sheet', () => {
  const service = {}
  Auth.selected_user = { posting: { selected_service: service } }
  const post = {
    ...published_post, post_status: 'draft', is_draft: () => true,
    plain_text_content: () => 'Draft', images_from_content: () => [], nice_local_published_date: () => 'Today'
  }
  const menu = new PostCell({ post }).render().props.children
  expect(menu.props.actions.map(action => action.title)).toEqual(['Publish', 'Schedule…', 'Edit', 'Delete'])
  menu.props.onPress({ nativeEvent: { name: 'Schedule…' } })
  expect(App.open_sheet).toHaveBeenCalledWith('schedule_post_sheet', { service, post: { url: post.url } })
  App.open_sheet.mockClear()
  menu.props.children.props.onAccessibilityAction({ nativeEvent: { actionName: 'Schedule…' } })
  expect(App.open_sheet).toHaveBeenCalledWith('schedule_post_sheet', { service, post: { url: post.url } })
  expect(new PostCell({ post: published_post }).make_context_menu(published_post).some(action => action.id === 'schedule')).toBe(false)
})

test.each([
  [published_post, true],
  [{ ...published_post, post_status: 'draft' }, false],
  [{ ...published_post, published: '2999-01-01T12:00:00Z' }, false],
  [{ ...published_post, published: undefined }, false],
  [{ ...published_post, url: undefined }, false]
])('offers Show Conversation only for an already published post: %p', (post, visible) => {
  const cell = new PostCell({ post })
  expect(cell.make_context_menu(post).some(action => action.title === 'Show Conversation')).toBe(visible)
})

test('Posts opens the resolved conversation ID instead of its blog post ID', async () => {
  MicroBlogApi.get_conversation_id_for_url.mockResolvedValue('12345')
  const post = {
    ...published_post,
    plain_text_content: () => 'A post', images_from_content: () => [],
    nice_local_published_date: () => 'January 1, 2020', is_draft: () => false
  }
  const cell = new PostCell({ post })
  const menu = cell.render().props.children
  menu.props.onPress({ nativeEvent: { name: 'Show Conversation' } })
  await Promise.resolve()
  expect(MicroBlogApi.get_conversation_id_for_url).toHaveBeenCalledWith(published_post.url)
  expect(App.navigate_to_screen).toHaveBeenCalledWith('open', '12345')
})

test.each([null, API_ERROR])('Posts reports a failed conversation lookup %p without navigating', async result => {
  MicroBlogApi.get_conversation_id_for_url.mockResolvedValue(result)
  await new PostCell({ post: published_post })._show_conversation()
  expect(Alert.alert).toHaveBeenCalledWith('Could Not Show Conversation', expect.any(String))
  expect(App.navigate_to_screen).not.toHaveBeenCalled()
})
