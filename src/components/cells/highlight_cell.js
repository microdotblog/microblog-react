import * as React from 'react'
import { View, Text, TouchableOpacity, Platform } from 'react-native'
import { observer } from 'mobx-react'
import App from '../../stores/App'
import Auth from '../../stores/Auth'
import SwipeableRow from './swipeable_row'

@observer
export default class HighlightCell extends React.Component {
  _trigger_delete = () => {
    Auth.selected_user?.delete_highlight(this.props.highlight?.id)
  }

  render() {
    const { highlight } = this.props
    return(
      <SwipeableRow onDelete={this._trigger_delete}>
        <TouchableOpacity
          accessibilityRole="button"
          accessibilityHint="Compose a post with this highlight"
          accessibilityActions={[{ name: 'delete', label: 'Delete' }, { name: 'open', label: 'Open Link' }]}
          onAccessibilityAction={({ nativeEvent }) => {
            if (nativeEvent.actionName === 'delete') {
              this._trigger_delete()
            }
            else if (nativeEvent.actionName === 'open') {
              App.handle_url_from_webview(highlight.url)
            }
          }}
          style={{
            padding: 15,
            borderColor: App.theme_alt_background_div_color(),
            borderBottomWidth: .5,
            backgroundColor: App.theme_highlight_background_color()
          }}
          onPress={() => App.navigate_to_screen("Posting", highlight.markdown())}
        >
          {
            highlight.content_text && 
            <Text style={{color: App.theme_text_color(), fontSize: App.theme_default_font_size()}}>{highlight.content_text}</Text>
          }
          {
            highlight.title &&
            <Text style={{color: App.theme_highlight_meta_text_color(), fontSize: App.theme_default_font_size(), marginTop: 15}}>{highlight.hostname()}: {highlight.title}</Text>
          }
          <View
            style={{
              flexDirection: "row",
              justifyContent: "space-between",
              marginTop: 20
            }}
          >
            <TouchableOpacity onPress={() => App.handle_url_from_webview(highlight.url)}>
              <Text style={{color: App.theme_highlight_meta_text_color(), fontSize: 12}}>
              {highlight.nice_local_published_date()}
              </Text>
            </TouchableOpacity>
            {
              Platform.OS === "android" &&
              <TouchableOpacity onPress={this._trigger_delete} style={{flexDirection: 'row', alignItems: 'center'}}>
                <Text style={{color: "rgb(239,68,68)", fontSize: 15}}>Delete...</Text>
              </TouchableOpacity>
            }
          </View>
        </TouchableOpacity>
      </SwipeableRow>
    )
  }
  
}