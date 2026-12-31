import * as React from 'react';
import { observer } from 'mobx-react';
import App from '../../stores/App'
import Auth from './../../stores/Auth';
import GenericScreenComponent from '../../components/generic/generic_screen'

@observer
export default class FollowingScreen extends React.Component{
  
  render() {
    const { username } = this.props.route.params
    const path = username === Auth.selected_user?.username ? 'following' : 'users/discover'
    return (
      <GenericScreenComponent
        can_show_web_view={Auth.is_logged_in() && !Auth.is_selecting_user && !App.should_reload_web_view()}
        endpoint={`hybrid/${path}/${encodeURIComponent(username)}`}
        component_id={this.props.componentId}
        title="Users following"
        loading_text="Loading users..."
        shold_show_loading
      />
    )
  }
  
}
