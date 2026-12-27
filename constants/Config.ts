import { Platform } from "react-native";

// 1. Environment Variable (Ideally injected by EAS or .env)
const ENV_API_URL = process.env.EXPO_PUBLIC_API_URL;

// 2. Hardcoded Fallbacks (Safety Nets)
const LOCAL_IP = "http://192.168.0.16:4000"; // Your computer's IP
const PROD_URL = "https://f-and-p-backend.onrender.com"; // Your real backend

// 3. Smart URL Selection
const getBaseUrl = () => {
  // Scenario A: We have a valid Env Var (Ideal)
  if (ENV_API_URL) {
    return ENV_API_URL.replace(/\/api$/, "");
  }

  // Scenario B: We are in Development Mode (Running 'npx expo start')
  // __DEV__ is a global React Native variable that is TRUE in dev, FALSE in builds.
  if (__DEV__) {
    return LOCAL_IP;
  }

  // Scenario C: We are in Production (APK/IPA) but Env Var is missing
  // Fallback to the live URL so the app doesn't break.
  return PROD_URL;
};

const BASE_URL = getBaseUrl();

export const Config = {
  // Server Root (for Socket.io)
  SERVER_URL: BASE_URL,
  
  // API Endpoint (for Axios)
  API_URL: `${BASE_URL}/api`,
};
// import { Platform } from "react-native";

// // 1. YOUR NGROK URL (Copy this from your terminal where ngrok is running)
// // Ensure there is NO trailing slash
// const NGROK_URL = "https://aphanitic-foraminate-chanelle.ngrok-free.dev";

// // 2. OLD CONFIGS (Keep for reference)
// const LOCAL_IP = "http://192.168.0.16:4000"; 
// const PROD_URL = "https://f-and-p-backend.onrender.com";

// // 3. SET THIS TO TRUE TO USE NGROK
// // This is critical for testing M-Pesa and new Routes locally
// const USE_NGROK = true; 

// const BASE_URL = USE_NGROK ? NGROK_URL : (__DEV__ ? LOCAL_IP : PROD_URL);

// export const Config = {
//   SERVER_URL: BASE_URL,
//   API_URL: `${BASE_URL}/api`,
// };