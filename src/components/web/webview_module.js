import * as React from 'react'
import { observer } from 'mobx-react'
import { RefreshControl, Platform, View, InteractionManager } from "react-native"
import { useIsFocused } from '@react-navigation/native'
import { useSafeAreaInsets } from 'react-native-safe-area-context'
import Auth from '../../stores/Auth'
import App from '../../stores/App'
import Reply from '../../stores/Reply'
import { ScrollView } from 'react-native-gesture-handler'
import WebView from 'react-native-webview'
import WebErrorViewModule from './error_view'
import LoadingBanner from './loading_banner'
import HorizontalSafeAreaView from '../common/horizontal_safe_area_view'
import {
  build_webview_source_uri,
  createWebViewHealthCheck,
  get_base_webview_path,
  is_signin_webview_path,
  is_webview_endpoint_url,
  should_attempt_webview_recovery,
} from '../../utils/webview_recovery'
import { tabBarBottomInset } from '../../utils/ui'

const FOCUS_SETTLE_TIMEOUT_MS = 120
const REFRESH_TIMEOUT_MS = 8000
const PAGE_READY_MESSAGE = '__microblog_page_ready__'

const WebViewModule = observer((props) => {
  const insets = useSafeAreaInsets()
  const isFocused = useIsFocused()
  const webViewRef = React.useRef(null)
  const hasSetDidLoadRef = React.useRef(false)
  const hasAttemptedRecoveryRef = React.useRef(false)
  const loadedPageRef = React.useRef(null)
  const needsHealthCheckRef = React.useRef(false)
  const app_state = App.app_state
  const previousAppStateRef = React.useRef(app_state)
  const is_reply_sheet_open = Reply.is_sheet_open
  const wasReplySheetOpenRef = React.useRef(is_reply_sheet_open)
  const [health_check] = React.useState(createWebViewHealthCheck)
  const [web_view_recovery, set_web_view_recovery] = React.useState(0)
  const [is_focus_settled, set_is_focus_settled] = React.useState(isFocused)
  const [state, setState] = React.useState({
    opacity: 0.0,
    is_pull_to_refresh_enabled: true,
    is_loading: true,
    is_initial_load: true,
    loading_progress: 0,
    refresh_status: null,
  })

  const web_url = "https://micro.blog"
  const web_view_key = `${props.endpoint}:${App.web_view_epoch}:${web_view_recovery}`
  const source_uri = build_webview_source_uri({
    did_load_one_or_more_webviews: Auth.did_load_one_or_more_webviews,
    endpoint: props.endpoint,
    theme: App.theme,
    token: Auth.selected_user?.token?.() ?? '',
    web_url,
  })
  const should_inject_web_view_padding = Platform.OS === 'ios' || Platform.OS === 'android'
  const web_view_bottom_padding = tabBarBottomInset(insets.bottom)
  const web_view_css_properties_javascript = `
    void function() {
      const bottom_padding = '${web_view_bottom_padding}px'
      const apply_bottom_padding = () => {
        document.documentElement.style.setProperty('--microblog-webview-bottom-padding', bottom_padding)

        if (document.body) {
          document.body.style.setProperty('padding-bottom', 'var(--microblog-webview-bottom-padding)')
        }
      }

      apply_bottom_padding()

      if (!document.body) {
        document.addEventListener('DOMContentLoaded', apply_bottom_padding, { once: true })
      }
    }()
    true
  `
  const web_view_tap_guard_javascript = `
    void function() {
      if (window.__microblogTapGuardInstalled) {
        return
      }

      window.__microblogTapGuardInstalled = true

      const closest = (target, selector) => {
        return target && target.closest ? target.closest(selector) : null
      }

      const open_photo = image => {
        const src = image?.getAttribute('src')
        if (!src) {
          return
        }

        window.location.href = 'microblog://photo/' + encodeURI(src)
      }

      const should_ignore_post_touch = event => {
        const target = event.target
        return closest(target, 'a[href], button, input, label, select, textarea')
      }

      document.addEventListener('touchend', event => {
        if (should_ignore_post_touch(event)) {
          return
        }

        const photo = closest(event.target, '.post_text img')
        if (photo) {
          event.stopPropagation()
          open_photo(photo)
        }
      }, true)
    }()
    true
  `
  const web_view_injected_javascript = Platform.OS === 'ios' ? `
    const meta = document.querySelector('meta[name="viewport"]') || document.createElement('meta')
    meta.setAttribute('content', 'width=device-width, initial-scale=1')
    meta.setAttribute('name', 'viewport')
    document.getElementsByTagName('head')[0].appendChild(meta)
    // WebKit can apply percentage text-size-adjust again to bold and italic text.
    document.documentElement.style.setProperty('--hybrid-font-scale', '${App.web_font_scale()}')
    ${web_view_css_properties_javascript}
    ${web_view_tap_guard_javascript}
    // WebKit runs this at document end, before slow images and videos finish.
    if (document.querySelector('html.hybrid body > .container')) {
      window.ReactNativeWebView?.postMessage('${PAGE_READY_MESSAGE}')
    }
    true
  ` : should_inject_web_view_padding ? `
    ${web_view_css_properties_javascript}
    ${web_view_tap_guard_javascript}
  ` : web_view_tap_guard_javascript
  const has_profile = props.profile != null
  const should_render_direct_webview = Platform.OS === 'ios' && !has_profile
  const should_use_native_pull_to_refresh = should_render_direct_webview && isFocused && is_focus_settled && !is_reply_sheet_open

  React.useEffect(() => {
    let did_cancel = false
    let settle_timeout = null

    set_is_focus_settled(false)

    if (!isFocused) {
      return () => {}
    }

    const interaction = InteractionManager.runAfterInteractions(() => {
      settle_timeout = setTimeout(() => {
        if (!did_cancel) {
          set_is_focus_settled(true)
        }
      }, FOCUS_SETTLE_TIMEOUT_MS)
    })

    return () => {
      did_cancel = true
      clearTimeout(settle_timeout)
      interaction?.cancel?.()
    }
  }, [isFocused])

  React.useEffect(() => {
    if (!isFocused) {
      return
    }

    const current_ref = webViewRef.current
    App.set_current_web_view_ref(current_ref)
    return () => App.clear_current_web_view_ref(current_ref)
  }, [isFocused, web_view_key])

  React.useEffect(() => {
    if (!Auth.did_load_one_or_more_webviews) {
      hasSetDidLoadRef.current = false
    }
  })

  React.useEffect(() => {
    hasAttemptedRecoveryRef.current = false
  }, [props.endpoint])

  React.useEffect(() => {
    if (should_inject_web_view_padding) {
      webViewRef.current?.injectJavaScript(web_view_css_properties_javascript)
    }
  }, [should_inject_web_view_padding, web_view_css_properties_javascript])

  const retryRefresh = React.useCallback(() => {
    // The old document can still respond to JavaScript after a stalled reload.
    // Start a fresh request in just this WebView, keeping the signed-in session.
    setState(prev => ({ ...prev, refresh_status: 'retrying', is_loading: true, loading_progress: 0 }))
    set_web_view_recovery(recovery => recovery + 1)
  }, [])

  React.useEffect(() => {
    if (!isFocused || app_state !== 'active' || is_reply_sheet_open ||
        (state.refresh_status !== 'pending' && state.refresh_status !== 'retrying')) {
      return
    }

    const timeout = setTimeout(() => {
      if (state.refresh_status === 'pending') {
        retryRefresh()
      }
      else {
        setState(prev => ({ ...prev, refresh_status: 'failed', is_loading: false }))
      }
    }, REFRESH_TIMEOUT_MS)
    return () => clearTimeout(timeout)
  }, [state.refresh_status, web_view_key, isFocused, app_state, is_reply_sheet_open, retryRefresh])

  const pageLoaded = ({ nativeEvent: { url } }) => {
    if (!is_webview_endpoint_url({ endpoint: props.endpoint, url })) {
      return
    }

    health_check.cancel()
    needsHealthCheckRef.current = false
    loadedPageRef.current = { key: web_view_key, url }
    // WebKit can start and finish a reload in the same React update.
    setState(prev => prev.refresh_status
      ? { ...prev, refresh_status: null, is_loading: false, loading_progress: 1 }
      : prev)
  }

  const on_refresh = () => {
    setState(prevState => {
      if (!prevState.is_initial_load) {
        return { ...prevState, is_loading: true, opacity: 1.0 }
      }

      return prevState
    })
    webViewRef.current?.reload()
  }

  const trigger_webview_recovery = (url = '') => {
    if (!should_attempt_webview_recovery({
      did_load_one_or_more_webviews: Auth.did_load_one_or_more_webviews,
      has_attempted_recovery: hasAttemptedRecoveryRef.current,
      url,
    })) {
      return false
    }

    console.log("WebViewModule:trigger_webview_recovery", Platform.OS, url)
    hasSetDidLoadRef.current = false
    hasAttemptedRecoveryRef.current = true
    Auth.invalidate_webview_bootstrap()
    App.bump_web_view_epoch()
    setState(prevState => ({
      ...prevState,
      is_loading: true,
      loading_progress: 0,
      refresh_status: null,
    }))

    return true
  }

  const checkWebViewHealth = React.useCallback(() => {
    const web_view = webViewRef.current
    if (web_view == null) {
      return
    }

    health_check.schedule(web_view, () => App.app_state === 'active' && webViewRef.current === web_view, is_healthy => {
      needsHealthCheckRef.current = false
      if (!is_healthy) {
        set_web_view_recovery(recovery => recovery + 1)
      }
    })
  }, [health_check])

  React.useEffect(() => {
    const did_resume = previousAppStateRef.current !== 'active' && app_state === 'active'
    const did_close_reply = wasReplySheetOpenRef.current && !is_reply_sheet_open
    previousAppStateRef.current = app_state
    wasReplySheetOpenRef.current = is_reply_sheet_open
    const should_check_loaded_page = loadedPageRef.current?.key === web_view_key && (did_resume || did_close_reply)
    if (Platform.OS === 'ios' && isFocused && app_state === 'active' && (needsHealthCheckRef.current || should_check_loaded_page)) {
      checkWebViewHealth()
    }
    return health_check.cancel
  }, [app_state, is_reply_sheet_open, isFocused, web_view_key, health_check, checkWebViewHealth])

  const onContentProcessDidTerminate = (event) => {
    // React Native WebView also emits this event without a URL during teardown.
    if (!event.nativeEvent.url) {
      return
    }
    console.log("WebViewModule:onContentProcessDidTerminate")
    needsHealthCheckRef.current = true
    if (isFocused && app_state === 'active') {
      checkWebViewHealth()
    }
  }

  const _webview = () => {
    const web_view = (
      <WebView
        key={web_view_key}
        ref={webViewRef}
        source={{ uri: source_uri }}
        originWhitelist={['http://*', 'https://*', 'microblog://*']}
        containerStyle={{ flex: 1, width: '100%', height: '100%' }}
        pullToRefreshEnabled={should_use_native_pull_to_refresh}
        decelerationRate={0.998}
        startInLoadingState={true}
        renderLoading={() => Platform.OS === 'ios' && !state.is_initial_load ? null : (
          <View style={{ flex: 1, backgroundColor: App.theme_background_color() }} />
        )}
        onLoadStart={({ nativeEvent: { navigationType, url } }) => {
          const loaded_page = loadedPageRef.current
          const same_page = loaded_page?.key === web_view_key && loaded_page.url === url
          const is_refresh = Platform.OS === 'ios' && !state.is_initial_load && (navigationType === 'reload' || same_page)
          health_check.cancel()
          needsHealthCheckRef.current = false
          loadedPageRef.current = null
          setState(prevState => {
            return {
              ...prevState,
              is_loading: true,
              loading_progress: 0,
              refresh_status: is_refresh ? 'pending' : prevState.refresh_status,
            }
          })
        }}
        onLoad={pageLoaded}
        onLoadProgress={event => {
          const progress = event?.nativeEvent?.progress
          if (!Number.isFinite(progress)) {
            return
          }
          const loading_progress = Math.max(0, Math.min(1, progress))
          setState(prev => {
            if (!prev.is_loading || prev.loading_progress === loading_progress) {
              return prev
            }

            // iOS also reports 100% on cancellation. Hide the banner but keep
            // recovery armed until the refreshed document actually arrives.
            if (prev.refresh_status && loading_progress === 1) {
              return { ...prev, loading_progress, is_loading: false }
            }
            return { ...prev, loading_progress }
          })
        }}
        onLoadEnd={(event) => {
          // A late finish for a refreshed page shouldn't scroll back to the top.
          if (state.refresh_status || (Platform.OS === 'ios' && !state.is_loading && !state.is_initial_load)) {
            return
          }
          const url = event?.nativeEvent?.url || ''
          const isSigninUrl = is_signin_webview_path(url)
          const isActualEndpoint = is_webview_endpoint_url({ endpoint: props.endpoint, url })

          setState(prevState => {
            if (isActualEndpoint && !isSigninUrl) {
              if (!hasSetDidLoadRef.current && !Auth.did_load_one_or_more_webviews) {
                Auth.set_did_load_one_or_more_webviews()
                hasSetDidLoadRef.current = true
              }

              hasAttemptedRecoveryRef.current = false

              const newState = {
                ...prevState,
                loading_progress: 1,
              }

              setTimeout(() => {
                setState(nextState => {
                  if (nextState.is_initial_load) {
                    if (App.theme == "light") {
                      return { ...nextState, opacity: 1.0, is_initial_load: false, is_loading: false }
                    }

                    setTimeout(() => {
                      setState(prev => ({ ...prev, opacity: 1.0, is_initial_load: false, is_loading: false }))
                    }, 200)

                    return { ...nextState, is_loading: false }
                  }

                  webViewRef.current?.injectJavaScript('window.scrollTo({ top: 0, behavior: "smooth" })')
                  return { ...nextState, is_loading: false }
                })
              }, 300)

              return newState
            }

            return prevState
          })
        }}
        nestedScrollEnabled={true}
        onShouldStartLoadWithRequest={(event) => {
          const url = event.url
          if (url.startsWith('microblog://')) {
            App.handle_url_from_webview(url)
            return false
          }
          const urlBasePath = get_base_webview_path(url)
          const endpointBasePath = get_base_webview_path(props.endpoint)

          if (urlBasePath === 'hybrid/signin') {
            return true
          }

          if (urlBasePath === endpointBasePath) {
            return true
          }

          App.handle_url_from_webview(event.url)
          return false
        }}
        onScroll={(e) => {
          App.set_is_scrolling()

          if (!should_render_direct_webview && e.nativeEvent.contentOffset != null && e.nativeEvent.contentOffset.y != null) {
            const y = e.nativeEvent.contentOffset.y
            const is_pull_to_refresh_enabled = y <= 0.15
            setState(prevState => {
              if (prevState.is_pull_to_refresh_enabled === is_pull_to_refresh_enabled) {
                return prevState
              }

              return { ...prevState, is_pull_to_refresh_enabled }
            })
          }
        }}
        onMessage={(event) => {
          const { data } = event.nativeEvent
          if (data === PAGE_READY_MESSAGE) {
            if (!state.is_initial_load) {
              pageLoaded(event)
            }
            return
          }
          if (!health_check.handleMessage(data)) {
            App.handle_web_view_message(data)
          }
        }}
        onError={(event) => {
          console.log("WebViewModule:onError", event?.nativeEvent)
          if (state.refresh_status) {
            // A network failure during refresh already shows the WebView's retry UI.
            setState(prev => ({ ...prev, refresh_status: null, is_loading: false }))
            return
          }
          trigger_webview_recovery(event?.nativeEvent?.url ?? source_uri)
        }}
        onHttpError={(event) => {
          console.log("WebViewModule:onHttpError", event?.nativeEvent)
          trigger_webview_recovery(event?.nativeEvent?.url ?? source_uri)
        }}
        onRenderProcessGone={(event) => {
          console.log("WebViewModule:onRenderProcessGone", event?.nativeEvent)
          if (!hasAttemptedRecoveryRef.current) {
            hasAttemptedRecoveryRef.current = true
            set_web_view_recovery(recovery => recovery + 1)
          }
        }}
        style={{ flex: 1, backgroundColor: App.theme_background_color(), opacity: state.opacity }}
        renderError={(name, code, description) => (
          <WebErrorViewModule
            error_name={description}
            on_retry={() => {
              hasAttemptedRecoveryRef.current = false
              webViewRef.current?.reload()
            }}
          />
        )}
        injectedJavaScript={web_view_injected_javascript}
        injectedJavaScriptBeforeContentLoaded={should_inject_web_view_padding ? web_view_css_properties_javascript : null}
        onContentProcessDidTerminate={onContentProcessDidTerminate}
      />
    )

    return (
      <>
        {web_view}
        {state.refresh_status === 'failed' && (
          <WebErrorViewModule error_name="The request timed out." on_retry={retryRefresh} />
        )}
      </>
    )
  }

  const is_conversation = props.endpoint.includes("conversation")
  const loading_banner = !is_conversation ? (
    <LoadingBanner
      visible={state.is_loading}
      loading_text={props.loading_text ?? "Loading posts..."}
      progress={state.loading_progress}
    />
  ) : null

  if (should_render_direct_webview) {
    return (
      <HorizontalSafeAreaView style={{ backgroundColor: App.theme_background_color() }}>
        {loading_banner}
        {_webview()}
      </HorizontalSafeAreaView>
    )
  }

  const scroll_view = (
    <ScrollView
      overScrollMode={Platform.OS === 'ios' ? 'auto' : 'always'}
      style={{ flex: 1, width: '100%', height: '100%', backgroundColor: App.theme_background_color() }}
      contentContainerStyle={{ flex: 1 }}
      refreshControl={
        <RefreshControl
          onRefresh={on_refresh}
          refreshing={false}
          enabled={state.is_pull_to_refresh_enabled}
        />
      }
    >
      {props.profile}
      {has_profile ? (
        <HorizontalSafeAreaView>
          {loading_banner}
          {_webview()}
        </HorizontalSafeAreaView>
      ) : _webview()}
    </ScrollView>
  )

  if (has_profile) {
    return scroll_view
  }

  return (
    <HorizontalSafeAreaView style={{ backgroundColor: App.theme_background_color() }}>
      {loading_banner}
      {scroll_view}
    </HorizontalSafeAreaView>
  )
})

export default WebViewModule
