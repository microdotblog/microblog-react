import * as React from 'react'
import { StyleSheet, Text, TouchableOpacity, View } from 'react-native'
import { SafeAreaView } from 'react-native-screens/experimental'
import { observer } from 'mobx-react'
import GenericScreenComponent from '../../components/generic/generic_screen'
import App from '../../stores/App'
import Auth from '../../stores/Auth'

@observer
export default class TimelineScreen extends React.Component {
  renderCrosspostingBanner() {
    return (
      <SafeAreaView
        edges={{ left: true, right: true }}
        style={{ flex: 0, alignSelf: 'stretch', backgroundColor: App.theme_input_background_color() }}
      >
        <View style={styles.banner}>
          <Text accessibilityLiveRegion="polite" style={[styles.message, { color: App.theme_text_color() }]}>
            Cross-posting has been reset and will need to be reauthorized.
          </Text>
          <TouchableOpacity
            accessibilityRole="button"
            accessibilityHint="Opens cross-posting settings in your browser"
            hitSlop={{ top: 10, bottom: 10, left: 6, right: 6 }}
            onPress={() => App.open_url('https://micro.blog/account/crossposting', true)}
            style={[styles.button, { backgroundColor: App.theme_header_button_background_color(), borderColor: App.theme_border_color() }]}
          >
            <Text style={{ fontSize: 13, color: App.theme_button_text_color() }}>Show Cross-posting</Text>
          </TouchableOpacity>
        </View>
      </SafeAreaView>
    )
  }

  render() {
    return (
      <GenericScreenComponent
        can_show_web_view={Auth.is_logged_in() && !Auth.is_selecting_user && !Auth.selected_user.muting?.is_sending_mute && !Auth.selected_user.muting?.is_sending_unmute && !App.should_reload_web_view()}
        endpoint="hybrid/posts"
        component_id={this.props.componentId}
        title="Timeline"
      >
        {Auth.selected_user?.is_crossposting_reset && this.renderCrosspostingBanner()}
      </GenericScreenComponent>
    )
  }
}

const styles = StyleSheet.create({
  banner: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
    minHeight: 50,
    paddingHorizontal: 15,
    paddingVertical: 10,
    columnGap: 12,
    rowGap: 6
  },
  message: {
    flexGrow: 1,
    flexShrink: 1,
    flexBasis: 165
  },
  button: {
    justifyContent: 'center',
    minHeight: 28,
    maxWidth: '100%',
    paddingHorizontal: 6,
    paddingVertical: 4,
    borderRadius: 5,
    borderWidth: 1
  }
})
