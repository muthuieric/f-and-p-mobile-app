import { Platform } from "react-native";

// MUST match the IP from your ifconfig
const DEV_API_URL = "http://192.168.0.16:4000"; 

const PROD_API_URL = "https://f-and-p-backend.onrender.com";

// Set this to FALSE to use your local server
const USE_PROD_IN_DEV = false; 

const BASE_URL = (__DEV__ && !USE_PROD_IN_DEV) ? DEV_API_URL : PROD_API_URL;

export const Config = {
  SERVER_URL: BASE_URL,
  API_URL: `${BASE_URL}/api`,
};