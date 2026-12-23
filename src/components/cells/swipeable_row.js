import * as React from 'react'
import { Animated, Platform, StyleSheet, Text, View } from 'react-native'
import { observer } from 'mobx-react'
import { RectButton } from 'react-native-gesture-handler'
import Swipeable from 'react-native-gesture-handler/Swipeable'
import { SFSymbol } from 'react-native-sfsymbols'
import Svg, { Path } from 'react-native-svg'
import App from '../../stores/App'

@observer
export default class SwipeableRow extends React.Component {
  renderRightActions = (progress, drag, swipeable) => {
    const { onDelete, onPublish } = this.props
    const labelStyle = [styles.label, { color: App.theme_button_text_color() }]
    const opacity = progress.interpolate({
      inputRange: [0, 0.2, 0.85, 1],
      outputRange: [0, 0, 1, 1],
      extrapolate: 'clamp'
    })

    const press = action => {
      swipeable.close()
      action()
    }

    return (
      <Animated.View
        accessibilityElementsHidden={true}
        importantForAccessibility="no-hide-descendants"
        style={[styles.actions, { opacity }]}
      >
        {onPublish && (
          <RectButton style={styles.button} onPress={() => press(onPublish)}>
            <View style={[styles.circle, { backgroundColor: App.theme_section_background_color() }]}>
              {Platform.OS === 'ios' ? (
                <SFSymbol name="icloud.and.arrow.up" color={App.theme_button_text_color()} style={styles.publishIcon} />
              ) : (
                <Svg width={22} height={22} viewBox="0 0 24 24" fill="none" stroke={App.theme_button_text_color()} strokeWidth={2} strokeLinecap="round" strokeLinejoin="round">
                  <Path d="M7 18H6a5 5 0 0 1-.6-10A7 7 0 0 1 19 10a4 4 0 0 1 0 8h-2M12 21V11m-4 4 4-4 4 4" />
                </Svg>
              )}
            </View>
            <Text style={labelStyle} maxFontSizeMultiplier={1.5}>Publish</Text>
          </RectButton>
        )}
        <RectButton style={styles.button} onPress={() => press(onDelete)}>
          <View style={[styles.circle, styles.deleteCircle]}>
            {Platform.OS === 'ios' ? (
              <SFSymbol name="trash" color="#fff" style={styles.deleteIcon} />
            ) : (
              <Svg width={20} height={20} viewBox="0 0 24 24" fill="#fff">
                <Path d="M9 2h6l1 2h5v2H3V4h5zM5 8h14v12a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2z" />
              </Svg>
            )}
          </View>
          <Text style={labelStyle} maxFontSizeMultiplier={1.5}>Delete</Text>
        </RectButton>
      </Animated.View>
    )
  }

  render() {
    // Remeasure the hidden actions when Dynamic Type changes.
    return (
      <Swipeable
        key={App.font_scale}
        friction={1}
        overshootFriction={8}
        overshootRight={false}
        rightThreshold={40}
        enableTrackpadTwoFingerGesture={true}
        childrenContainerStyle={[styles.row, { backgroundColor: App.theme_background_color_secondary() }]}
        renderRightActions={this.renderRightActions}
      >
        {this.props.children}
      </Swipeable>
    )
  }
}

const styles = StyleSheet.create({
  row: {
    minHeight: 76,
    justifyContent: 'center'
  },
  actions: {
    flexDirection: 'row'
  },
  button: {
    minWidth: 74,
    paddingHorizontal: 6,
    height: '100%',
    alignItems: 'center',
    justifyContent: 'center'
  },
  label: {
    marginTop: 4,
    fontSize: 13,
    fontWeight: '500'
  },
  circle: {
    width: 44,
    height: 44,
    borderRadius: 22,
    alignItems: 'center',
    justifyContent: 'center'
  },
  deleteCircle: {
    backgroundColor: '#FF3B30'
  },
  deleteIcon: {
    width: 18,
    height: 18
  },
  publishIcon: {
    width: 22,
    height: 22
  }
})
