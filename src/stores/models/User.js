import { types, flow, isAlive } from "mobx-state-tree"
import Tokens from "./../Tokens";
import Posting from "./Posting";
import Muting from "./Muting";
import Push from "../Push";
import App from "../App";
import MicroBlogApi, {
  API_ERROR,
  LOGIN_TOKEN_INVALID,
} from "../../api/MicroBlogApi";

const ACCOUNT_REFRESH_INTERVAL_MS = 5 * 60 * 1000

export default User = types
  .model("User", {
    username: types.identifier,
    avatar: types.maybeNull(types.string),
    has_site: types.maybeNull(types.boolean, false),
    default_site: types.maybeNull(types.string),
    full_name: types.maybeNull(types.string),
    posting: types.maybeNull(Posting),
    muting: types.maybeNull(Muting),
    push_enabled: types.optional(types.boolean, false),
    toggling_push: types.optional(types.boolean, false),
    bookmark_tags: types.optional(types.array(types.string), []),
    bookmark_recent_tags: types.optional(types.array(types.string), []),
    selected_tag: types.maybeNull(types.string),
    bookmark_tag_filter_query: types.maybeNull(types.string),
    temporary_tags_for_bookmark: types.optional(types.array(types.string), []), // We'll use this to set the temporary bookmarks for a given bookmark.
    is_fetching_tags_for_bookmark: types.optional(types.boolean, false),
    is_updating_tags_for_bookmark: types.optional(types.boolean, false),
    temporary_bookmark_id: types.maybeNull(types.string),
    is_premium: types.maybeNull(types.boolean),
    is_using_ai: types.maybeNull(types.boolean),
    is_crossposting_reset: types.optional(types.boolean, false),
  })
  .volatile(() => ({
    last_account_check: null,
    verifying_token: null
  }))
  .actions((self) => ({
    hydrate: flow(function* () {
      console.log("User:hydrate", self.username);
      self.check_token_validity();
      if (self.avatar) {
        // expo-image handles caching automatically, no need to preload
      }
      if (self.posting == null) {
        self.posting = Posting.create({ username: self.username });
      } else {
        self.posting.hydrate();
      }
      if (!App.is_share_extension) {
        if (self.muting == null) {
          self.muting = Muting.create({ username: self.username });
        } else {
          self.muting.hydrate();
        }

        self.get_push_info();

        self.fetch_tags();
        self.fetch_recent_tags();
        self.selected_tag = null;
        self.is_fetching_tags_for_bookmark = false;
        self.temporary_tags_for_bookmark = [];
        self.is_updating_tags_for_bookmark = false;
        self.temporary_bookmark_id = null;
      }
      self.toggling_push = false;
    }),

    afterCreate: flow(function* () {
      self.hydrate();
    }),

    refreshAccountSettingsIfNeeded() {
      // Returning from the browser may have resolved a cross-posting reset.
      if (!self.is_crossposting_reset && self.last_account_check != null &&
          Date.now() - self.last_account_check < ACCOUNT_REFRESH_INTERVAL_MS) {
        return
      }
      return self.check_token_validity({ logout_if_invalid: false })
    },

    check_token_validity: flow(function* ({ logout_if_invalid = true } = {}) {
      const token = self.token()
      if (!token || self.verifying_token === token) {
        return
      }
      self.verifying_token = token
      self.last_account_check = Date.now()
      try {
        const data = yield MicroBlogApi.login_with_token(token)
        if (!isAlive(self) || self.token() !== token) {
          return
        }
        if (data === LOGIN_TOKEN_INVALID && logout_if_invalid) {
          App.trigger_logout_for_user(self)
          return
        }
        if (data?.username !== self.username) {
          return
        }

        // The server omits the flag after a service is reauthorized.
        self.is_crossposting_reset = data.is_crossposting_reset === true
        self.is_premium = data.is_premium ?? self.is_premium
        self.is_using_ai = data.is_using_ai ?? self.is_using_ai
        if (data.avatar) {
          self.avatar = data.avatar
        }
        if (data.token && data.token !== token) {
          yield Tokens.add_new_token(self.username, data.token)
        }
      }
      finally {
        if (isAlive(self) && self.verifying_token === token) {
          self.verifying_token = null
        }
      }
    }),

    toggle_push_notifications: flow(function* () {
      self.toggling_push = true;
      if (!self.is_registered_for_push()) {
        yield self.register_for_push();
      } else {
        yield self.unregister_for_push();
      }
      self.toggling_push = false;
    }),

    register_for_push: flow(function* () {
      const registered = yield Push.register_token(self.token());
      if (registered) {
        self.push_enabled = true;
        self.get_push_info();
        return true;
      } else {
        self.push_enabled = false;
        self.get_push_info();
        return false;
      }
    }),

    unregister_for_push: flow(function* () {
      const did_unregister = yield Push.unregister_user_from_push(self.token());
      if (did_unregister) {
        self.push_enabled = false;
        self.get_push_info();
        return true;
      } else {
        self.get_push_info();
        return false;
      }
    }),

    get_push_info: flow(function* () {
      console.log("User::get_push_info");
      const data = yield MicroBlogApi.get_push_info(self.token());
      if (data !== API_ERROR) {
        if (data.length > 0) {
          Push.set_devices_for_user(self.username, data);
        }
      }
    }),

    fetch_data: flow(function* () {
      console.log("User:fetch_data", self.username);
      if (self.posting == null) {
        self.posting = Posting.create({ username: self.username });
      } else {
        self.posting.hydrate();
      }
    }),

    fetch_tags: flow(function* () {
      console.log("User:fetch_tags");
      App.set_is_loading_highlights(true);
      const tags = yield MicroBlogApi.bookmark_tags();
      console.log("User:fetch_tags:tags", tags);
      if (tags !== API_ERROR && tags != null) {
        self.bookmark_tags = tags;
      }
      App.set_is_loading_highlights(false);
      console.log("User:fetch_tags:count", self.bookmark_tags.length);
    }),

    fetch_recent_tags: flow(function* () {
      console.log("User:fetch_recent_tags");
      const tags = yield MicroBlogApi.bookmark_recent_tags(5);
      console.log("User:fetch_recent_tags:tags", tags);
      if (tags !== API_ERROR && tags != null) {
        self.bookmark_recent_tags = tags;
      }
      console.log(
        "User:fetch_recent_tags:count",
        self.bookmark_recent_tags.length
      );
    }),

    set_selected_tag: flow(function* (tag = null) {
      console.log("User:set_selected_tag", tag);
      self.selected_tag = tag;
      if (tag == null) {
        self.set_bookmark_tag_filter_query(null);
      }
    }),

    set_bookmark_tag_filter_query: flow(function* (query = "") {
      console.log("User:set_bookmark_tag_filter_query", query);
      self.bookmark_tag_filter_query = query;
    }),

    fetch_tags_for_bookmark: flow(function* (id) {
      console.log("User:fetch_tags_for_bookmark", id);
      self.is_fetching_tags_for_bookmark = true;
      self.temporary_bookmark_id = id;
      const data = yield MicroBlogApi.bookmark_by_id(id);
      console.log("User:fetch_tags_for_bookmark:data", data);
      if (data !== API_ERROR && data.items[0] != null) {
        self.temporary_tags_for_bookmark = self.tags_to_array(
          data.items[0].tags
        );
      }
      console.log(
        "User:temporary_tags_for_bookmark:array",
        self.temporary_tags_for_bookmark
      );
      self.is_fetching_tags_for_bookmark = false;
    }),

    set_selected_temp_tag: flow(function* (tag) {
      console.log("User:set_selected_temp_tag", tag);
      const existing_tag = self.temporary_tags_for_bookmark.find(
        (t) => t === tag
      );
      if (existing_tag == null) {
        self.temporary_tags_for_bookmark.push(tag);
      }
    }),

    delete_selected_temp_tag: flow(function* (tag) {
      console.log("User:delete_selected_temp_tag", tag);
      const existing_tag_index = self.temporary_tags_for_bookmark.findIndex(
        (t) => t === tag
      );
      if (existing_tag_index > -1) {
        self.temporary_tags_for_bookmark.splice(existing_tag_index, 1);
      }
    }),

    set_selected_temp_tag_from_input: flow(function* () {
      console.log(
        "User:set_selected_temp_tag_from_input",
        self.bookmark_tag_filter_query
      );
      const existing_tag = self.temporary_tags_for_bookmark.find(
        (t) => t === self.bookmark_tag_filter_query
      );
      if (existing_tag == null) {
        self.temporary_tags_for_bookmark.push(self.bookmark_tag_filter_query);
        self.bookmark_tag_filter_query = null;
      }
    }),

    clear_temporary_tags_for_bookmark: flow(function* () {
      self.temporary_tags_for_bookmark = [];
      self.temporary_bookmark_id = null;
    }),

    update_tags_for_bookmark: flow(function* () {
      console.log("User:update_tags_for_bookmark", self.temporary_bookmark_id);
      self.is_updating_tags_for_bookmark = true;
      self.set_bookmark_tag_filter_query(null);
      const data = yield MicroBlogApi.save_tags_for_bookmark_by_id(
        self.temporary_bookmark_id,
        self.temporary_tags_for_bookmark.toString()
      );
      if (data !== API_ERROR) {
        App.set_is_loading_bookmarks(true);
        yield App.close_sheet("add_tags_sheet");
      }
      self.fetch_recent_tags();
      setTimeout(() => {
        App.set_is_loading_bookmarks(false);
      }, 200);
      self.is_updating_tags_for_bookmark = false;
    }),

    prep_posting: flow(function* () {
      console.log("User:prep_posting");
      if (self.posting.selected_service != null) {
        self.posting.selected_service.check_for_categories();
        self.posting.selected_service.check_for_syndicate_to_targets();
        self.posting.reset_post_syndicates();
      }

      if (
        self.is_premium == null ||
        self.is_using_ai == null ||
        (self.is_premium != null && !self.is_premium) ||
        (self.is_using_ai != null && !self.is_using_ai)
      ) {
        self.check_token_validity({ logout_if_invalid: false })
      }

      // for new posts, always default back to published
      self.posting.reset_post_status();
    }),
  }))
  .views((self) => ({
    token() {
      return Tokens.token_for_username(self.username, "user")?.token;
    },

    filtered_tags() {
      return self.bookmark_tag_filter_query != null &&
        self.bookmark_tag_filter_query != "" &&
        self.bookmark_tags.length > 0
        ? self.bookmark_tags.filter((tag) =>
            tag.includes(self.bookmark_tag_filter_query)
          )
        : self.bookmark_tags;
    },

    tags_to_array(tags) {
      return tags !== "" ? tags.split(", ") : [];
    },

    is_registered_for_push() {
      return (
        Push.is_registered_device_for_user(self.username) && self.push_enabled
      );
    },
  }));
