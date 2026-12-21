import * as React from 'react';
import { observer } from 'mobx-react';
import { Text, TouchableOpacity } from 'react-native'
import { ScrollView } from 'react-native-actions-sheet'
import SafeAreaSheet from './safe_area_sheet'
import Auth from './../../stores/Auth';
import AccountSwitcher from '../menu/account_switcher'
import MenuNavigation from '../menu/nav'
import App from '../../stores/App';

@observer
export default class SheetMenu extends React.Component{
  
  render() {
    return(
      <SafeAreaSheet
        id={this.props.sheetId}
        snapPoints={[ 50, 100 ]}
        initialSnapIndex={1}
        overdrawEnabled={true}
        useBottomSafeAreaPadding={true}
        gestureEnabled={true}
        containerStyle={{
          backgroundColor: App.theme_background_color_secondary()
        }}
      >
        <ScrollView
          contentContainerStyle={{
            padding: 15,
            alignItems: 'center',
          }}
        >
          <MenuNavigation />
          {
            Auth.selected_user != null ?
              <AccountSwitcher />
              :
              <TouchableOpacity
                onPress={() => App.navigate_to_screen_from_menu("Login")}
                style={{
                  padding: 8,
                  paddingHorizontal: 16,
                  backgroundColor: App.theme_button_background_color(),
                  borderRadius: 5,
                }}
              >
                <Text style={{ fontWeight: "700", color: "orange" }}>Please sign in to continue</Text>
              </TouchableOpacity>
          }
        </ScrollView>
      </SafeAreaSheet>
    )
  }
  
}
