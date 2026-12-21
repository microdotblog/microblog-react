import { SafeAreaInsetsContext } from 'react-native-safe-area-context'
import SafeAreaSheet from '../../src/components/sheets/safe_area_sheet'

jest.mock('mobx-react', () => ({ observer: component => component }))
jest.mock('react-native-actions-sheet', () => 'ActionSheet')

test('sheet content follows the side insets while the sheet keeps its original padding', () => {
  const containerStyle = { padding: 15 }
  const sheet = new SafeAreaSheet({ id: 'notifications_sheet', containerStyle, children: 'Notifications' })
  expect(SafeAreaSheet.contextType).toBe(SafeAreaInsetsContext)

  for (const [left, right] of [[0, 84], [44, 0], [0, 0]]) {
    sheet.context = { left, right, top: 20, bottom: 34 }
    const { props } = sheet.render()
    expect(props.containerStyle).toEqual({ padding: 15 })
    expect(props.children.props.style).toMatchObject({ paddingLeft: left, paddingRight: right })
    expect(props.children.props.children).toBe('Notifications')
  }
})
