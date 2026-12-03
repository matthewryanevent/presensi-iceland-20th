import { initializeApp } from "firebase/app";
import { getFirestore } from "firebase/firestore";

const firebaseConfig = {
  apiKey: "AIzaSyBbxu2aVTvLszeif7s0gC_dXXYriywv9_g",
  authDomain: "presensi-phinisi-iceland-20th.firebaseapp.com",
  projectId: "presensi-phinisi-iceland-20th",
  storageBucket: "presensi-phinisi-iceland-20th.firebasestorage.app",
  messagingSenderId: "579523369243",
  appId: "1:579523369243:web:e6c6870b4000e85ca6dbbe"
};

const app = initializeApp(firebaseConfig);
export const db = getFirestore(app);
