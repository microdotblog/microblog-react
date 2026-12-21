import * as React from 'react'
import { observer } from 'mobx-react'
import { View, TextInput, TouchableOpacity, Text } from 'react-native'
import ActionSheet from 'react-native-actions-sheet'
import { SafeAreaInsetsContext } from 'react-native-safe-area-context'
import Reply from '../../stores/Reply'
import ReplyToolbar from '../keyboard/reply_toolbar'
import App from '../../stores/App'
import { SFSymbol } from 'react-native-sfsymbols'
import LoadingComponent from '../generic/loading'

@observer
export default class ReplySheet extends React.Component {
  static contextType = SafeAreaInsetsContext

  handleClose = () => {
    App.close_sheet('reply_sheet')
  }

  handleSend = async () => {
    let sent = await Reply.send_reply()
    if (sent) {
      App.close_sheet('reply_sheet')
    }
  }

  render() {
    const { left = 0, right = 0 } = this.context ?? {}

    return (
      <ActionSheet
        id={this.props.sheetId}
        useBottomSafeAreaPadding={true}
        gestureEnabled={true}
        containerStyle={{ backgroundColor: App.theme_modal_background_color(), padding: 0 }}
        overdrawEnabled={true}
        overlayColor={'transparent'}
        snapPoints={[70]}
        closeOnTouchBackdrop={false}
        backdropProps={{ accessible: false }}
        onOpen={() => Reply.set_sheet_open(true)}
        onClose={() => Reply.set_sheet_open(false)}
        isModal={true}
      >
        <View
          onAccessibilityEscape={this.handleClose}
          style={{
            flexDirection: 'row',
            alignItems: 'center',
            justifyContent: 'space-between',
            paddingLeft: left + 12,
            paddingRight: right + 12,
            paddingBottom: 12,
            borderBottomWidth: 1,
            borderColor: App.theme_border_color(),
            backgroundColor: App.theme_modal_background_color()
          }}
        >
          <TouchableOpacity
            accessibilityRole="button"
            accessibilityLabel="Close reply"
            onPress={this.handleClose}
            hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}
          >
            <SFSymbol name={'xmark'} color={App.theme_text_color()} style={{ height: 20, width: 20 }} />
          </TouchableOpacity>
          <TouchableOpacity accessibilityRole="button" onPress={this.handleSend} disabled={Reply.is_sending_reply || !Reply.replying_enabled()} style={{ opacity: Reply.is_sending_reply || !Reply.replying_enabled() ? 0.5 : 1 }}>
            <Text style={{ color: App.theme_accent_color(), fontWeight: '700', fontSize: 16 }}>Send</Text>
          </TouchableOpacity>
        </View>
        <View onAccessibilityEscape={this.handleClose} style={{ backgroundColor: App.theme_modal_background_color() }}>
          <TextInput
            accessibilityLabel="Reply body"
            placeholderTextColor="lightgrey"
            style={{
              minHeight: 120,
              maxHeight: 240,
              textAlignVertical: 'top',
              fontSize: 18,
              justifyContent: 'flex-start',
              alignItems: 'flex-start',
              marginTop: 3,
              marginBottom: 8,
              padding: 8,
              color: App.theme_text_color(),
              paddingBottom: Reply.reply_text_length() > 0 ? 35 : 0
            }}
            editable={!Reply.is_sending_reply}
            multiline={true}
            scrollEnabled={true}
            returnKeyType={'default'}
            keyboardType={'default'}
            autoFocus={true}
            autoCorrect={true}
            clearButtonMode={'while-editing'}
            enablesReturnKeyAutomatically={true}
            underlineColorAndroid={'transparent'}
            value={Reply.reply_text}
            onChangeText={text => !Reply.is_sending_reply ? Reply.set_reply_text_from_typing(text) : null}
            onSelectionChange={({ nativeEvent: { selection } }) => {
              Reply.set_text_selection(selection)
            }}
          />
          <LoadingComponent should_show={Reply.is_sending_reply} size={'small'} />
          <LoadingComponent should_show={Reply.is_loading_conversation} size={'small'} message={'Loading conversation...'} />
        </View>
        <ReplyToolbar reply={Reply} />
      </ActionSheet>
    )
  }
}
