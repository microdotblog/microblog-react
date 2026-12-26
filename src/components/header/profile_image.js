import * as React from 'react';
import { observer } from 'mobx-react';
import { View, Image } from 'react-native'
import HeaderButton from './header_button'
import Auth from './../../stores/Auth';
import App from '../../stores/App';
import { isLiquidGlass } from './../../utils/ui'

@observer
export default class ProfileImage extends React.Component{
  
  render() {
    const routeKey = this.props.routeKey || 'default'
    let button_style = {
      width: 28,
      height: 28,
      marginRight: 12
    };
    
    if (isLiquidGlass()) {
      button_style = {
        width: 28,
        height: 28,
        alignItems: 'center',
        justifyContent: 'center'
      }
    }
    
    if(Auth.selected_user != null){
      return(
        <HeaderButton
          style={button_style}
          inSidebar={routeKey === 'sidebar'}
          onPress={() => { App.open_sheet("main_sheet"); Auth.selected_user.check_token_validity()} }
          onLongPress={() => App.navigate_to_screen("user", Auth.selected_user.username)}
          accessibilityLabel={`Profile menu for ${Auth.selected_user.username}`}
        >
          {
            Auth.selected_user.avatar != null && Auth.selected_user.avatar !== "" ?
            <Image
              key={`avatar-${routeKey}`}
              source={{
                uri: `${Auth.selected_user.avatar}?v=${App.now()}`
              }}
              contentFit="contain"
              style={{ width: 28, height: 28, borderRadius: 50 }}
            />
            :
            <View style={{ width: 28, height: 28, borderRadius: 50, backgroundColor: App.theme_border_color() }}></View>
          }
          
        </HeaderButton>
      )
    }
    return <View style={button_style} />
  }
  
}
