import React, { useEffect, useRef, useState } from "react"
import { observer } from "mobx-react"
import { View, Text, Animated, Platform } from "react-native"
import App from "../../stores/App"

const FILL_MS = 180
const DISMISS_DELAY_MS = FILL_MS + 50
const SLIDE_MS = 150

const LoadingBanner = observer(({ visible, loading_text = "Loading posts...", topOffset, progress }) => {
  const slideAnim = useRef(new Animated.Value(-100)).current
  const progressAnim = useRef(new Animated.Value(0)).current
  const sweepAnim = useRef(new Animated.Value(0)).current
  const [wasVisible, setWasVisible] = useState(false)
  const hasProgress = progress !== undefined && progress !== null && typeof progress === 'number' && !isNaN(progress)
  const progressValue = hasProgress ? Math.max(0, Math.min(1, progress)) : 0
  const progressPercent = Math.round(progressValue * 100)

  const finishing = Platform.OS === 'ios' && !visible && wasVisible && progressValue === 1

  useEffect(() => {
    if (visible) {
      setWasVisible(true)
      progressAnim.setValue(0)
      Animated.spring(slideAnim, {
        toValue: 0,
        useNativeDriver: true,
        tension: 120,
        friction: 8,
      }).start()
    }
    else if (finishing) {
      // Let the bar fill before sliding away. A new pull cancels this dismissal.
      const slide = Animated.timing(slideAnim, {
        toValue: -100,
        delay: DISMISS_DELAY_MS,
        duration: SLIDE_MS,
        useNativeDriver: true,
      })
      slide.start()
      const timeout = setTimeout(() => setWasVisible(false), DISMISS_DELAY_MS + SLIDE_MS)
      return () => {
        clearTimeout(timeout)
        slide.stop()
      }
    }
    else {
      slideAnim.setValue(-100)
      setWasVisible(false)
    }
  }, [visible, finishing, slideAnim, progressAnim])

  useEffect(() => {
    if (hasProgress && (visible || finishing)) {
      Animated.timing(progressAnim, {
        toValue: progressValue,
        duration: FILL_MS,
        useNativeDriver: false,
      }).start()
    }
    else if (!hasProgress && visible) {
      const loopAnimation = Animated.loop(
        Animated.sequence([
          Animated.timing(sweepAnim, {
            toValue: 1,
            duration: 1000,
            useNativeDriver: true,
          }),
          Animated.timing(sweepAnim, {
            toValue: 0,
            duration: 1000,
            useNativeDriver: true,
          }),
        ])
      )
      loopAnimation.start()
      return () => loopAnimation.stop()
    }
    else {
      if (hasProgress) {
        progressAnim.setValue(0)
      }
      else {
        sweepAnim.setValue(0)
      }
    }
  }, [visible, finishing, hasProgress, progressAnim, progressValue, sweepAnim])

  if (!visible && !wasVisible) {
    return null
  }

  const defaultTop = Platform.OS === "ios" ? 12 : 8
  const top = topOffset !== undefined ? topOffset : defaultTop
  const is_dark_mode = App.is_dark_mode()

  return (
    <Animated.View
      pointerEvents="none"
      style={{
        position: "absolute",
        top: top,
        left: 12,
        right: 12,
        zIndex: 1000,
        backgroundColor: App.theme_loading_banner_background_color(),
        borderRadius: 12,
        padding: 12,
        shadowColor: "#000",
        shadowOffset: {
          width: 0,
          height: is_dark_mode ? 4 : 1,
        },
        shadowOpacity: is_dark_mode ? 0.3 : 0.08,
        shadowRadius: is_dark_mode ? 8 : 3,
        elevation: is_dark_mode ? 8 : 2,
        borderWidth: 0.5,
        borderColor: App.theme_border_color(),
        transform: [{ translateY: slideAnim }],
      }}
      accessible={true}
      accessibilityRole={hasProgress ? "progressbar" : "text"}
      accessibilityLabel={loading_text}
      accessibilityLiveRegion="polite"
      accessibilityValue={hasProgress ? { min: 0, max: 100, now: progressPercent } : undefined}
    >
      <View style={{ flexDirection: "row", alignItems: "center", justifyContent: "space-between" }}>
        <Text style={{ fontSize: 15, fontWeight: "500", color: App.theme_text_color() }}>
          {loading_text}
        </Text>
        <View
          style={{
            width: 60,
            height: 4,
            backgroundColor: App.theme_section_background_color(),
            borderRadius: 2,
            overflow: "hidden",
            marginLeft: 12,
          }}
        >
          {hasProgress ? (
            <Animated.View
              style={{
                height: "100%",
                width: progressAnim.interpolate({
                  inputRange: [0, 1],
                  outputRange: ["0%", "100%"],
                  extrapolate: "clamp",
                }),
                backgroundColor: App.theme_accent_color(),
                borderRadius: 2,
              }}
            />
          ) : (
            <Animated.View
              style={{
                height: "100%",
                width: "40%",
                backgroundColor: App.theme_accent_color(),
                borderRadius: 2,
                transform: [
                  {
                    translateX: sweepAnim.interpolate({
                      inputRange: [0, 1],
                      outputRange: [0, 36],
                    }),
                  },
                ],
              }}
            />
          )}
        </View>
      </View>
    </Animated.View>
  )
})

export default LoadingBanner
