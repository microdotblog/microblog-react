import * as React from 'react'
import { View, Text } from 'react-native'
import { observer } from 'mobx-react'
import App from '../../stores/App'
import SwipeableRow from './swipeable_row'

@observer
export default class CollectionCell extends React.Component {
  render() {
    const { collection, manager } = this.props;
    return (
      <SwipeableRow onDelete={() => manager.prompt_delete(collection)}>
        <View
          accessible={true}
          accessibilityLabel={`${collection.name}, uploads: ${collection.uploads_count}`}
          accessibilityActions={this.props.accessibilityActions}
          onAccessibilityAction={this.props.onAccessibilityAction}
          key={collection.id}
          style={{
            paddingHorizontal: 14,
            paddingVertical: 14,
            flexDirection: "row",
            alignItems: "center",
            justifyContent: "space-between",
            marginRight: 5,
          }}
        >
          <Text style={{ color: App.theme_text_color() }}>
            {collection.name}
          </Text>
          <Text style={{ color: App.theme_text_color() }}>
            {collection.uploads_count}
          </Text>
        </View>
      </SwipeableRow>
    );
  }
}
