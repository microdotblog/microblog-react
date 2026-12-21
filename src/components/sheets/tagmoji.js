import * as React from 'react';
import { observer } from 'mobx-react';
import { View, Text, TouchableOpacity } from 'react-native';
import { ScrollView } from 'react-native-gesture-handler';
import SafeAreaSheet from './safe_area_sheet'
import Discover from '../../stores/Discover'
import App from '../../stores/App'
import SheetHeader from "./header";

@observer
export default class TagmojiMenu extends React.Component{

	_return_tagmoji_menu() {
		return (
			<View
				style={{
					flexDirection: 'row',
					flexWrap: 'wrap',
					padding: 16,
					marginBottom: 20
				}}
			>
				{
					Discover.tagmoji.map((tagmoji, index) => {
						return (
							<TouchableOpacity
								key={index}
								style={{
									flexDirection: 'row',
									alignItems: 'center',
									minWidth: '45%',
									flexBasis: 145 * App.font_scale,
									flexGrow: 1,
									flexShrink: 1,
									padding: 8,
								}}
								onPress={() => { App.close_sheet("tagmoji_menu"); App.navigate_to_screen("discover/topic", tagmoji) }}
							>
								<Text style={{ marginRight: 5, fontSize: 17 }}>{tagmoji.emoji}</Text>
								<Text style={{ flexShrink: 1, fontSize: 17, color: App.theme_text_color() }}>{tagmoji.name}</Text>
							</TouchableOpacity>
						)
					}
					)
				}
			</View>
		)
	}
  
  render() {
    return(
			<SafeAreaSheet
				id={this.props.sheetId}
				snapPoints={[40,95]}
				initialSnapIndex={[0]}
				overdrawEnabled={true}
				useBottomSafeAreaPadding={true}
				gestureEnabled={true}
				containerStyle={{
					backgroundColor: App.theme_background_color_secondary()
				}}
			>
			<SheetHeader title="Topics" />
			<ScrollView 
				nestedScrollEnabled={true}
				showsVerticalScrollIndicator={true}
				style={{ maxHeight: 700, marginBottom: 15 }}
				contentContainerStyle={{ paddingBottom: 20 }}
			>
				{this._return_tagmoji_menu()}
			</ScrollView>
			</SafeAreaSheet>
		)
  }
  
}
