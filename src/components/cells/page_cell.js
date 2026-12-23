import * as React from 'react'
import { View, Text, TouchableOpacity } from 'react-native'
import { observer } from 'mobx-react'
import ContextMenu from 'react-native-context-menu-view'
import Clipboard from '@react-native-clipboard/clipboard'
import Toast from 'react-native-simple-toast'
import App from '../../stores/App'
import Auth from '../../stores/Auth'
import MBImage from '../common/MBImage'
import SwipeableRow from './swipeable_row'

@observer
export default class PageCell extends React.Component {
  _trigger_delete = () => {
    Auth.selected_user.posting.selected_service?.trigger_page_delete(this.props.page)
  }

  _render_images = () => {
    const { page } = this.props;
    const images = page.images_from_content().map((url) => {
      return (
        <MBImage
          key={url}
          source={url}
          contentFit="cover"
          style={{ width: 80, height: 80, borderRadius: 5 }}
        />
      );
    });
    return (
      <View
        style={{
          marginTop: 12,
          flexDirection: "row",
          gap: 5,
          flexWrap: "wrap",
        }}
      >
        {images}
      </View>
    );
  };

  make_context_menu = (page) => {
    let menu_items = [
      ...(!page?.template
        ? [
            {
              title: "Edit",
              id: "edit",
              systemIcon: "square.and.pencil",
            },
          ]
        : []),
      {
        title: "Copy Link",
        id: "copy_link",
        systemIcon: "link",
      },
      {
        title: "Open in Browser",
        id: "open_in_browser",
        systemIcon: "safari",
      },
      {
        title: "Delete",
        id: "delete",
        systemIcon: "trash",
        destructive: true,
      },
    ];

    return menu_items;
  };

  _handle_context_menu = (title) => {
    const { page } = this.props
    if (title == "Edit") {
      App.navigate_to_screen("PageEdit", page)
    } else if (title == "Copy Link") {
      Clipboard.setString(page.url)
      Toast.showWithGravity("URL copied", Toast.SHORT, Toast.CENTER)
    } else if (title == "Open in Browser") {
      App.open_url(page.url)
    } else if (title == "Delete") {
      this._trigger_delete()
    }
  }

  render() {
    const { page } = this.props;
    const menu_items = this.make_context_menu(page)
    return (
      <SwipeableRow onDelete={this._trigger_delete}>
        <ContextMenu
          previewBackgroundColor="rgba(0, 0, 0, 0.0)"
          onPress={({ nativeEvent }) => this._handle_context_menu(nativeEvent.name)}
          actions={menu_items}
        >
          <TouchableOpacity
            accessibilityRole={page.template ? undefined : "button"}
            accessibilityActions={menu_items.map(item => ({ name: item.title, label: item.title }))}
            onAccessibilityAction={({ nativeEvent }) => this._handle_context_menu(nativeEvent.actionName)}
            activeOpacity={1}
            style={{
              padding: 15,
              backgroundColor: App.theme_background_color_secondary(),
              opacity: page.template ? 0.5 : 1,
            }}
            onPress={page.template ? undefined : () => App.navigate_to_screen("PageEdit", page)}
            onLongPress={() => {}}
          >
            {page.name && (
              <Text
                style={{
                  color: App.theme_text_color(),
                  fontSize: App.theme_default_font_size(),
                  fontWeight: "700",
                  marginBottom: 15,
                }}
              >
                {page.name}
              </Text>
            )}
            <Text
              style={{
                color: App.theme_text_color(),
                fontSize: App.theme_default_font_size(),
              }}
            >
              {page.plain_text_content()}
            </Text>
            {page.images_from_content()?.length > 0 && this._render_images()}
            <View
              style={{
                flexDirection: "row",
                justifyContent: "space-between",
                marginTop: 20,
              }}
            >
              <TouchableOpacity
                onPress={() => App.handle_url_from_webview(page.url)}
              >
                <Text style={{ color: "gray", fontSize: 12 }}>
                  {page.nice_local_published_date()}
                </Text>
              </TouchableOpacity>
            </View>
          </TouchableOpacity>
        </ContextMenu>
      </SwipeableRow>
    );
  }
}
