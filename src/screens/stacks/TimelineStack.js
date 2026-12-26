import * as React from 'react';
import { Text } from 'react-native'

import { observer } from 'mobx-react';
import { createNativeStackNavigator } from '@react-navigation/native-stack';
import TimelineScreen from '../timeline/timeline';
import ProfileImage from './../../components/header/profile_image';
import { SidebarWidthContext } from '../../components/sidebar/sidebar_context'
import NewPostButton from '../../components/header/new_post';
import BackButton from '../../components/header/back';
import { getSharedScreens } from './SharedStack'
import App from '../../stores/App'
import { android_status_bar_options, headerLeftElement, headerRightElement } from '../../utils/navigation'
import { isLiquidGlass } from '../../utils/ui'

const TimelineStack = createNativeStackNavigator();

// The native title doesn't participate in the bar's tap-to-scroll gesture.
function renderTimelineTitle({ children, tintColor }) {
  return (
    <Text
      accessibilityRole="header"
      accessibilityHint="Scrolls to the top of the timeline"
      numberOfLines={1}
      style={{ color: tintColor, fontSize: 17, fontWeight: '600' }}
      onPress={() => App.scroll_web_view_to_top(App.current_raw_tab_key)}
    >
      {children}
    </Text>
  )
}

@observer
export default class Timeline extends React.Component{
  static contextType = SidebarWidthContext

  render() {
    const sharedScreens = getSharedScreens(TimelineStack, "Timeline", this.context > 0)
    return(
      <TimelineStack.Navigator
        screenOptions={{
          headerTintColor: App.theme_text_color(),
          headerBackVisible: false,
          ...android_status_bar_options()
        }}
      >
        <TimelineStack.Screen
          name="Timeline"
          component={TimelineScreen}
          options={({ route }) => ({
            headerTitle: isLiquidGlass() ? renderTimelineTitle : undefined,
            ...(this.context > 0 ? {} : headerLeftElement(() => <ProfileImage routeKey={route.name} />)),
            ...headerRightElement(() => <NewPostButton />),
          })}
        />
        <TimelineStack.Group
          screenOptions={({ }) => ({
            ...headerLeftElement(() => <BackButton />),
            headerBackTitleVisible: false,
          })}
        >
          {sharedScreens}
        </TimelineStack.Group>
      </TimelineStack.Navigator>
    )
  }

}
