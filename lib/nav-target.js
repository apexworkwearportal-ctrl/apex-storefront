// The page a link click is heading to (set by components/NavigationProgress.js), so the loading
// placeholder can match the page being opened: while it shows, the address may still be the old page.
let target = null;
export const setNavTarget = (path) => { target = path ? { path, at: Date.now() } : null; };
/** The clicked page's path if the click was in the last 20 seconds, else null. */
export const navTarget = () => (target && Date.now() - target.at < 20000 ? target.path : null);
