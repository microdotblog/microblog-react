import * as React from 'react';
import { View, ActivityIndicator, Platform, StatusBar, Animated } from 'react-native';
import { observer } from 'mobx-react';
import { autorun } from 'mobx';
import { reportStats } from '../utils/stats'
import { NavigationContainer, DefaultTheme } from '@react-navigation/native';
import { createNativeStackNavigator } from '@react-navigation/native-stack';
import { SheetProvider } from "react-native-actions-sheet";
import { GestureHandlerRootView } from 'react-native-gesture-handler';
import { KeyboardProvider } from "react-native-keyboard-controller";
import {
  SafeAreaProvider,
  initialWindowMetrics,
} from "react-native-safe-area-context";
import App from './../stores/App';
import Auth from './../stores/Auth';
import TabNavigator from './stacks/TabNavigator';
import AuthNavigator from './stacks/AuthNavigator';
import LoginScreen from './login/login';
import AppleUsernameScreen from './login/apple_username';
import ReplyScreen from './conversation/reply';
import CloseModalButton from '../components/header/close';
import Reply from '../stores/Reply';
import PostReplyButton from '../components/header/post_reply';
import HelpScreen from './help/help';
import SettingsScreen from './settings/settings';
import PostOptionsSettingsScreen from './settings/post_options';
import MutingScreen from './settings/muting';
import AddBookmarkScreen from './bookmarks/add_bookmark';
import AddCollectionScreen from './uploads/add_collection';
import ReplyEditScreen from './replies/edit';
import UpdateReplyButton from '../components/header/update_reply';
import PageEditScreen from './pages/edit';
import UpdatePageButton from '../components/header/update_page';
import BackButton from '../components/header/back'
import Posting from './stacks/PostingStack';
import PostEditStack from './stacks/PostEditStack';

import "./../components/sheets/sheets";
import ClosePostClearButton from '../components/header/close_post_clear'
import Share from '../stores/Share'
import ShareMenu from 'react-native-share-menu'
import ShareScreen from './share'
import PublishingProgress from '../components/generic/publishing_progress'
import ImageModalModule from '../components/images/image_modal'
import { SidebarLayoutProvider } from '../components/sidebar/sidebar_context'
import { android_status_bar_options, android_uses_translucent_status_bar, headerLeftElement, headerRightElement } from '../utils/navigation'

const Stack = createNativeStackNavigator();

const renderBackButton = () => <BackButton />

@observer
class MainApp extends React.Component {
  state = { current_route: null }
  overlay_opacity = new Animated.Value(0)
  prev_sheet_open = false
  overlay_disposer = null

  async componentDidMount() {
    App.hydrate().then(() => {
      if (Platform.OS == "android") {
        ShareMenu.addNewShareListener((share) => {
          console.log("App:set_up_url_listener:share", share)
          if (share?.data != null) {
            Share.hydrate_android_share(share)
            App.navigate_to_screen("Share")
          }
        })
        ShareMenu.getInitialShare(async (share) => {
          console.log("App:set_up_url_listener:getInitialShare", share)
          if (share?.data != null) {
            Share.hydrate_android_share(share)
            App.navigate_to_screen("Share")
          }
        })
      }
    })
    this.stats_disposer = autorun(() => {
      if (App.app_state === 'active' && !Auth.is_selecting_user) {
        reportStats(Auth.selected_user?.token())
      }
    })
    this.stats_timer = setInterval(() => {
      reportStats(Auth.selected_user?.token())
    }, 5 * 60 * 1000)
    this.prev_sheet_open = Reply.is_sheet_open
    this.overlay_disposer = autorun(() => {
      this.handle_sheet_overlay(Reply.is_sheet_open)
    })
  }

  componentWillUnmount() {
    this.stats_disposer?.()
    clearInterval(this.stats_timer)
    if (this.overlay_disposer) {
      this.overlay_disposer()
      this.overlay_disposer = null
    }
  }

  handle_sheet_overlay = (sheet_is_open = false) => {
    if (sheet_is_open !== this.prev_sheet_open) {
      this.animate_overlay(sheet_is_open)
      this.prev_sheet_open = sheet_is_open
    }
  }

  animate_overlay = (should_show = false) => {
    let new_opacity = App.is_dark_mode() ? 0.2 : 0.1;
    Animated.timing(this.overlay_opacity, {
      toValue: should_show ? new_opacity : 0,
      duration: 500,
      useNativeDriver: true
    }).start()
  }

  render() {
    const is_logged_in = Auth.is_logged_in()
    const is_reply_pane_open = (this.state.current_route === "Reply") || Reply.is_sheet_open
    const android_translucent_status_bar = Platform.OS === 'android' && android_uses_translucent_status_bar()
    if (App.is_loading) {
      return (
        <View style={{ flex: 1, justifyContent: 'center', alignItems: 'center', backgroundColor: App.theme_background_color() }}>
          <ActivityIndicator color={App.theme_accent_color()} size="large" />
        </View>
      )
    }

    if (!is_logged_in) {
      return (
        <SafeAreaProvider initialMetrics={initialWindowMetrics}>
          <GestureHandlerRootView style={{ flex: 1 }}>
            <KeyboardProvider statusBarTranslucent>
              <AuthNavigator />
            </KeyboardProvider>
          </GestureHandlerRootView>
        </SafeAreaProvider>
      )
    }

    return (
      <SafeAreaProvider initialMetrics={initialWindowMetrics} >
        <GestureHandlerRootView style={{ flex: 1 }}>
          <KeyboardProvider statusBarTranslucent={Platform.OS !== 'android' || android_translucent_status_bar} navigationBarTranslucent={!is_reply_pane_open}>
            <SheetProvider>
              {
                Platform.OS === 'android' &&
                <StatusBar
                  barStyle={App.is_dark_mode() ? 'light-content' : 'dark-content'}
                  backgroundColor={android_translucent_status_bar ? 'transparent' : App.theme_navbar_background_color()}
                  translucent={android_translucent_status_bar}
                />
              }
              <NavigationContainer
                onReady={() => {
                  App.set_navigation_ready(true)
                }}
                onStateChange={(state) => {
                  const route = state?.routes?.[state.index]
                  const nested = route?.state?.routes?.[route.state?.index]
                  const name = nested?.name || route?.name
                  this.setState({ current_route: name })
                }}
                theme={{
                  dark: App.is_dark_mode(),
                  colors: {
                    background: App.theme_background_color(),
                    text: App.theme_text_color(),
                    card: App.theme_navbar_background_color()
                  },
                  fonts: DefaultTheme.fonts
                }}
                ref={navigationRef => {
                  App.set_navigation(navigationRef)
                }}
              >
                <Stack.Navigator
                  initialRouteName="Tabs"
                  screenOptions={{
                    headerShown: false,
                    headerTintColor: App.theme_text_color(),
                    ...android_status_bar_options()
                  }}

                >
                  <Stack.Screen name="Tabs" component={TabNavigator} />
                  <Stack.Screen
                    name="Login"
                    component={LoginScreen}
                    options={{
                      title: "",
                      headerTitle: () => null,
                      headerShown: true,
                      headerBackVisible: false,
                      headerBackTitleVisible: false,
                      headerTransparent: true,
                      headerShadowVisible: false,
                      headerStyle: {
                        backgroundColor: 'transparent'
                      },
                      ...headerLeftElement(renderBackButton)
                    }}
                  />
                  <Stack.Screen
                    name="AppleUsername"
                    component={AppleUsernameScreen}
                    options={{
                      title: "Create Account",
                      headerShown: true,
                      headerTransparent: true,
                      headerShadowVisible: false,
                      headerStyle: {
                        backgroundColor: 'transparent'
                      },
                      ...headerLeftElement(renderBackButton)
                    }}
                  />
                  <Stack.Group
                    screenOptions={{
                      presentation: "fullScreenModal",
                      headerShown: true,
                      gestureEnabled: true,
                      ...headerLeftElement(() => <CloseModalButton />)
                    }}
                  >
                    <Stack.Screen
                      name="Reply"
                      component={ReplyScreen}
                      options={({ route }) => ({
                        headerTitle: "New Reply",
                        gestureEnabled: true,
                        ...headerRightElement(() => <PostReplyButton conversation_id={route.params?.conversation_id} />)
                      })}
                    />
                    <Stack.Screen
                      name="Help"
                      component={HelpScreen}
                      options={{
                        title: "Help",
                        gestureEnabled: true,
                      }}
                    />
                    <Stack.Screen
                      name="Settings"
                      component={SettingsScreen}
                      options={{
                        title: "Settings"
                      }}
                    />
                    <Stack.Screen
                      name="PostService"
                      component={PostOptionsSettingsScreen}
                      options={{
                        title: "Posting Options"
                      }}
                    />
                    <Stack.Screen
                      name="muting"
                      component={MutingScreen}
                      options={{
                        title: "Muted Users and Keywords"
                      }}
                    />
                    <Stack.Screen
                      name="AddBookmark"
                      component={AddBookmarkScreen}
                      options={{
                        headerTitle: "Add Bookmark"
                      }}
                    />
                    <Stack.Screen
                      name="AddCollection"
                      component={AddCollectionScreen}
                      options={{
                        headerTitle: "Add Collection"
                      }}
                    />
                    <Stack.Screen
                      name="ReplyEdit"
                      component={ReplyEditScreen}
                      options={{
                        headerTitle: "Update Reply",
                        gestureEnabled: false,
                        ...headerRightElement(() => <UpdateReplyButton />)
                      }}
                    />
                    <Stack.Screen
                      name="PageEdit"
                      component={PageEditScreen}
                      options={{
                        headerTitle: "Edit Page",
                        gestureEnabled: false,
                        ...headerLeftElement(() => <ClosePostClearButton />),
                        ...headerRightElement(() => <UpdatePageButton />)
                      }}
                    />
                    <Stack.Screen
                      name="PostEdit"
                      component={PostEditStack}
                      options={{
                        headerTitle: "Edit Post",
                        gestureEnabled: false,
                        headerShown: false
                      }}
                    />
                    <Stack.Screen
                      name="Posting"
                      component={Posting}
                      options={{
                        headerTitle: "New Post",
                        gestureEnabled: false,
                        headerShown: false
                      }}
                    />
                    {
                      Platform.OS === "android" &&
                      <Stack.Screen
                        name="Share"
                        component={ShareScreen}
                        options={{
                          headerTitle: "Share",
                          gestureEnabled: false,
                          headerShown: false
                        }}
                      />
                    }
                  </Stack.Group>
                </Stack.Navigator>
              </NavigationContainer>
              <ImageModalModule />
              <Animated.View
                pointerEvents={'none'}
                style={{ position: 'absolute', top: 0, bottom: 0, left: 0, right: 0, backgroundColor: '#000', zIndex: 10, opacity: this.overlay_opacity }}
              />
              <PublishingProgress />
            </SheetProvider>
          </KeyboardProvider>
        </GestureHandlerRootView>
      </SafeAreaProvider>
    )
  }

}

export default function AppWithSidebarLayout() {
  return (
    <SidebarLayoutProvider>
      <MainApp />
    </SidebarLayoutProvider>
  )
}
