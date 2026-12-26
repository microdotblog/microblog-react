import * as React from 'react'
import { TouchableOpacity, View } from 'react-native'
import { BorderlessButton } from 'react-native-gesture-handler'
import { HEADER_BUTTON_HIT_SLOP, isLiquidGlass } from '../../utils/ui'

export default class HeaderButton extends React.Component {
  render() {
    const { accessibilityLabel, children, inSidebar, ...props } = this.props
    const accessibility = { accessibilityRole: 'button', accessibilityLabel }

    if (!isLiquidGlass() || inSidebar) {
      return (
        <TouchableOpacity {...props} {...accessibility} hitSlop={HEADER_BUTTON_HIT_SLOP}>
          {children}
        </TouchableOpacity>
      )
    }

    // UIKit treats taps on plain views as taps on the navigation bar itself.
    return (
      <BorderlessButton {...props} hitSlop={HEADER_BUTTON_HIT_SLOP} delayLongPress={500}>
        <View accessible {...accessibility}>
          {children}
        </View>
      </BorderlessButton>
    )
  }
}
