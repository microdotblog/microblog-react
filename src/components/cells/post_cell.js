import * as React from 'react'
import { View, Text, TouchableOpacity, Platform, Alert } from 'react-native'
import { observer } from 'mobx-react'
import ContextMenu from 'react-native-context-menu-view'
import Clipboard from '@react-native-clipboard/clipboard'
import Toast from 'react-native-simple-toast'
import App from '../../stores/App'
import Auth from '../../stores/Auth'
import MicroBlogApi, { API_ERROR } from '../../api/MicroBlogApi'
import MBImage from '../common/MBImage'
import SwipeableRow from './swipeable_row'

@observer
export default class PostCell extends React.Component {
  _trigger_delete = () => {
    Auth.selected_user.posting.selected_service?.trigger_post_delete(this.props.post)
  }

  _trigger_publish = () => {
    Auth.selected_user.posting.selected_service?.publish_draft(this.props.post)
  }

  _render_images = () => {
    const { post } = this.props;
    const images = post.images_from_content().map((url) => {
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

  _show_conversation = async () => {
    const id = await MicroBlogApi.get_conversation_id_for_url(this.props.post.url)
    if (id === null || id === API_ERROR) {
      Alert.alert('Could Not Show Conversation', id === null ?
        'Micro.blog could not find a conversation for this post.' :
        'Could not load the conversation. Please try again.')
      return
    }
    App.navigate_to_screen('open', id)
  }

  make_context_menu = (item) => {
    let menu_items = [];

    if (item.post_status == "draft") {
      menu_items.push({
        title: "Publish",
        id: "publish",
        systemIcon: "icloud.and.arrow.up",
      });
      menu_items.push({
        title: "Schedule…",
        id: "schedule",
        systemIcon: "calendar",
      })
    }

    menu_items.push({
      title: "Edit",
      id: "edit",
      systemIcon: "square.and.pencil",
    });

    if (item.post_status != "draft") {
      menu_items.push({
        title: "Copy Link",
        id: "copy_link",
        systemIcon: "link",
      });

      menu_items.push({
        title: "Open in Browser",
        id: "open_in_browser",
        systemIcon: "safari",
      });

      if (item.url && item.published && new Date(item.published).getTime() <= Date.now()) {
        menu_items.push({
          title: 'Show Conversation',
          id: 'show_conversation',
          systemIcon: 'bubble.left.and.bubble.right'
        })
      }
    }

    menu_items.push({
      title: "Delete",
      id: "delete",
      systemIcon: "trash",
      destructive: true,
    });

    return menu_items;
  };

  _handle_context_menu = (title) => {
    const { post } = this.props
    if (title == "Publish") {
      this._trigger_publish()
    } else if (title === "Schedule…") {
      App.open_sheet("schedule_post_sheet", {
        service: Auth.selected_user.posting.selected_service,
        post: { url: post.url }
      })
    } else if (title == "Edit") {
      App.navigate_to_screen("PostEdit", post)
    } else if (title == "Copy Link") {
      Clipboard.setString(post.url)
      Toast.showWithGravity("URL copied", Toast.SHORT, Toast.CENTER)
    } else if (title == "Open in Browser") {
      App.open_url(post.url)
    } else if (title === 'Show Conversation') {
      this._show_conversation()
    } else if (title == "Delete") {
      this._trigger_delete()
    }
  }

  render() {
    const { post } = this.props;
    const is_draft = post.is_draft()
    const is_scheduled = !is_draft && Date.parse(post.published) > Date.now()
    const menu_items = this.make_context_menu(post)
    return (
      <SwipeableRow onDelete={this._trigger_delete} onPublish={is_draft ? this._trigger_publish : undefined}>
        <ContextMenu
          previewBackgroundColor="rgba(0, 0, 0, 0.0)"
          onPress={({ nativeEvent }) => this._handle_context_menu(nativeEvent.name)}
          actions={menu_items}
        >
          <TouchableOpacity
            accessibilityRole="button"
            accessibilityActions={menu_items.map(item => ({ name: item.title, label: item.title }))}
            onAccessibilityAction={({ nativeEvent }) => this._handle_context_menu(nativeEvent.actionName)}
            activeOpacity={1}
            style={{
              padding: 15,
              backgroundColor: App.theme_background_color_secondary(),
            }}
            onPress={() => App.navigate_to_screen("PostEdit", post)}
            onLongPress={() => {}}
          >
            {post.name && (
              <Text
                style={{
                  color: App.theme_text_color(),
                  fontSize: App.theme_default_font_size(),
                  fontWeight: "700",
                  marginBottom: 15,
                }}
              >
                {post.name}
              </Text>
            )}
            <Text
              style={{
                color: App.theme_text_color(),
                fontSize: App.theme_default_font_size(),
              }}
            >
              {post.plain_text_content()}
            </Text>
            {post.images_from_content()?.length > 0 && this._render_images()}
            <View
              style={{
                flexDirection: "row",
                justifyContent: "space-between",
                marginTop: 20,
              }}
            >
              <TouchableOpacity
                onPress={() => App.handle_url_from_webview(post.url)}
              >
                <Text style={{ color: "gray", fontSize: 12 }}>
                  {post.nice_local_published_date()}
                  {is_draft ? <Text> — draft</Text> : null}
                  {is_scheduled ? <Text> — scheduled</Text> : null}
                </Text>
              </TouchableOpacity>
              {Platform.OS === "android" && (
                <TouchableOpacity
                  onPress={this._trigger_delete}
                  style={{ flexDirection: "row", alignItems: "center" }}
                >
                  <Text style={{ color: "rgb(239,68,68)", fontSize: 15 }}>
                    Delete...
                  </Text>
                </TouchableOpacity>
              )}
            </View>
          </TouchableOpacity>
        </ContextMenu>
      </SwipeableRow>
    );
  }
}
