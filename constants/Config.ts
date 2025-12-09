import { Platform } from "react-native";

// 1. YOUR NGROK URL (Copy this from your terminal where ngrok is running)
// Ensure there is NO trailing slash
const NGROK_URL = "https://aphanitic-foraminate-chanelle.ngrok-free.dev";

// 2. OLD CONFIGS (Keep for reference)
const LOCAL_IP = "http://192.168.0.16:4000"; 
const PROD_URL = "https://f-and-p-admin-qojw.vercel.app";

// 3. SET THIS TO TRUE TO USE NGROK
// This is critical for testing M-Pesa and new Routes locally
const USE_NGROK = true; 

const BASE_URL = USE_NGROK ? NGROK_URL : (__DEV__ ? LOCAL_IP : PROD_URL);

export const Config = {
  SERVER_URL: BASE_URL,
  API_URL: `${BASE_URL}/api`,
};