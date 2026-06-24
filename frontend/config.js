// Fill these in after running `sam deploy` (see backend/README section).
// All of these are public client-side values - none of them are secrets.
const CONFIG = {
  apiUrl: "https://YOUR_API_ID.execute-api.YOUR_REGION.amazonaws.com",
  cognitoDomain: "https://jlpt-srs-YOUR_ACCOUNT_ID.auth.YOUR_REGION.amazoncognito.com",
  clientId: "YOUR_USER_POOL_CLIENT_ID",
  // http://localhost:8080 while developing locally; your Amplify URL once deployed
  redirectUri: "http://localhost:8080",
};
