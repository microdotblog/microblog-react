import * as React from 'react'
import { View } from 'react-native'
import { observer } from 'mobx-react'
import ActionSheet from 'react-native-actions-sheet'
import { SafeAreaInsetsContext } from 'react-native-safe-area-context'

@observer
export default class SafeAreaSheet extends React.Component {
  static contextType = SafeAreaInsetsContext

  render() {
    const { children, ...props } = this.props
    const { left = 0, right = 0 } = this.context ?? {}

    // Keep the sheet background and drag handle full width.
    return (
      <ActionSheet {...props}>
        <View style={{ flexShrink: 1, paddingLeft: left, paddingRight: right }}>
          {children}
        </View>
      </ActionSheet>
    )
  }
}
