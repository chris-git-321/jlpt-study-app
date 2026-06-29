// All of these are public client-side values - none of them are secrets.
const CONFIG = {
  apiUrl: "https://uze1y3c7lh.execute-api.ap-northeast-1.amazonaws.com",
  cognitoDomain: "https://jlpt-srs-309860608764.auth.ap-northeast-1.amazoncognito.com",
  clientId: "48attvmsd30ui44dd0c1v5llgg",
  // Resolves automatically to whichever domain the page is actually
  // running on - http://localhost:8080 locally, the real Amplify URL
  // once deployed. No manual editing needed between environments.
  redirectUri: window.location.origin,
};
