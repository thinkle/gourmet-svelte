import { mount } from "svelte";
import "contain-css-svelte/vars/defaults.css";
// Tabs are underlined, and the underline slides to the tab you pick.
import "contain-css-svelte/vars/underlined-tabs.css";
// Fields are underline style, as in old Gourmet; focus grows the rule.
import "contain-css-svelte/vars/underline-fields.css";
// Every color the app names, for daylight and for the dark.
import "../theme/scheme.css";
import "../theme/gourmet.css";
// Ctrl+P: the open recipe or the shopping list, on paper.
import "../theme/print.css";
import { isSharedRecipePath, sharedRecipeAddress } from "./sharedRecipe.js";
import { oauthReturnPath } from "./oauthReturn.js";
import { initColorScheme } from "./colorScheme.js";

// Before the first paint: the browser's preference, or a pinned scheme.
initColorScheme();

const target = document.getElementById("app");
const resumeOAuth = oauthReturnPath(location);
if (resumeOAuth) history.replaceState(history.state, "", resumeOAuth);
if (location.pathname === "/oauth/authorize") {
  import("../screens/oauth/Authorize.svelte").then(({ default: Authorize }) => mount(Authorize, { target }));
} else if (isSharedRecipePath(location.pathname)) {
  import("../screens/share/SharedRecipe.svelte").then(({ default: SharedRecipe }) => {
    mount(SharedRecipe, { target, props: sharedRecipeAddress(location.pathname) ?? {} });
  });
} else {
  import("./App.svelte").then(({ default: App }) => mount(App, { target }));
}
