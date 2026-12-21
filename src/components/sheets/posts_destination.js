import * as React from 'react';
import { observer } from 'mobx-react';
import { View, Text, TouchableOpacity, Image, ScrollView } from 'react-native';
import { SheetManager } from 'react-native-actions-sheet'
import SafeAreaSheet from './safe_area_sheet'
import Auth from '../../stores/Auth';
import App from '../../stores/App'
import CheckmarkIcon from '../../assets/icons/checkmark.png';

@observer
export default class PostsDestinationMenu extends React.Component{
  
  constructor(props){
    super(props);
    this.sheetId = props.sheetId
  }
  
  _render_destinations = () => {
    const { selected_service } = Auth.selected_user.posting
    const { config } = selected_service
    return config.destination.map((destination, index, array) => {
      const is_last = index === array.length - 1;
      const is_selected_blog = config.posts_destination() === destination
      return(
        <TouchableOpacity
          key={destination.uid}
          accessibilityRole="button"
          accessibilityLabel={destination.name}
          accessibilityState={{ selected: is_selected_blog }}
          onPress={() => {
            selected_service.set_active_destination(destination, this.props.payload?.type);
            SheetManager.hide(this.sheetId);
          }}
          style={{
            flexDirection: "row",
            justifyContent: "space-between",
            alignItems: "center",
            paddingVertical: 15,
            borderBottomWidth: is_last ? 0 : 1,
            borderColor: App.theme_border_color()
          }}
        >
          <Text style={{ flexShrink: 1, color: App.theme_button_text_color(), fontWeight: is_selected_blog ? '700' : '400' }}>
            {destination.name}
          </Text>
          {
            is_selected_blog ?
              <Image source={CheckmarkIcon} style={{ width: 15, height: 15, marginLeft: 8, tintColor: App.theme_button_text_color() }} />
            : null
          }
        </TouchableOpacity>
      )
    })
  }
  
  render() {
    if (Auth.selected_user == null) { return null; }
    return(
      <SafeAreaSheet
        id={this.props.sheetId}
        useBottomSafeAreaPadding={true}
        gestureEnabled={true}
        containerStyle={{
          backgroundColor: App.theme_background_color()
        }}
      >
        <ScrollView style={{maxHeight: 700, paddingBottom: 15}} {...this.scrollHandlers}>
          <View
            style={{
              padding: 0,
              alignItems: 'center',
              justifyContent: 'center',
              marginBottom: 25,
              flexDirection: "column"
            }}
          >
            <Text style={{ fontWeight: '800', marginTop: 15, marginBottom: 15, color: App.theme_text_color() }}>Blogs</Text>
            <View style={{ paddingHorizontal: 15, flexDirection: "column", width: "100%" }}>
              {this._render_destinations()}
            </View>
          </View>
        </ScrollView>
      </SafeAreaSheet>
    )
  }
  
}
