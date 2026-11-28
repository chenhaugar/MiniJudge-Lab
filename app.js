import { initializeApp } from "https://www.gstatic.com/firebasejs/11.10.0/firebase-app.js";
import {
  getAuth,
  GoogleAuthProvider,
  signInWithPopup,
  onAuthStateChanged,
  signOut
} from "https://www.gstatic.com/firebasejs/11.10.0/firebase-auth.js";
import {
  getFirestore,
  doc,
  getDoc
} from "https://www.gstatic.com/firebasejs/11.10.0/firebase-firestore.js";

// Firebase 前端設定：這些值可放在公開網站；資料安全仍必須由 Firebase Rules 保護。
const firebaseConfig = {
  apiKey: "AIzaSyAIraLqKY5vHuo1oXKHiOJbbFhDOGQDkpM",
  authDomain: "minijudge-lab.firebaseapp.com",
  projectId: "minijudge-lab",
  storageBucket: "minijudge-lab.firebasestorage.app",
  messagingSenderId: "1007586935541",
  appId: "1:1007586935541:web:27593b485fa2ae17defbbc"
};

const firebaseApp = initializeApp(firebaseConfig);
const auth = getAuth(firebaseApp);
const db = getFirestore(firebaseApp);
const googleProvider = new GoogleAuthProvider();
googleProvider.setCustomParameters({ prompt: "select_account" });

const signedOutView = document.querySelector("#signed-out-view");
const signedInView = document.querySelector("#signed-in-view");
const signInButton = document.querySelector("#google-sign-in");
const signOutButton = document.querySelector("#sign-out");
const copyUidButton = document.querySelector("#copy-uid");
const authMessage = document.querySelector("#auth-message");
const signedInMessage = document.querySelector("#auth-message-signed-in");
const roleStatus = document.querySelector("#role-status");

function showError(target, error) {
  console.error("Firebase error:", error);
  const messages = {
    "auth/unauthorized-domain": "這個網站網域尚未加入 Firebase Authorized domains。",
    "auth/popup-closed-by-user": "登入視窗已關閉，尚未完成登入。",
    "auth/popup-blocked": "瀏覽器封鎖了登入視窗，請允許彈出式視窗後再試一次。",
    "auth/network-request-failed": "網路連線失敗，請檢查網路後重試。",
    "auth/operation-not-allowed": "Firebase 尚未啟用 Google 登入，請檢查 Authentication 設定。"
  };
  target.textContent = messages[error.code] || `發生問題：${error.message || "請稍後再試。"}`;
}

signInButton.addEventListener("click", async () => {
  authMessage.textContent = "";
  signInButton.disabled = true;
  signInButton.querySelector("span").textContent = "正在開啟 Google 登入…";
  try {
    await signInWithPopup(auth, googleProvider);
  } catch (error) {
    showError(authMessage, error);
  } finally {
    signInButton.disabled = false;
    signInButton.querySelector("span").textContent = "使用 Google 帳號登入";
  }
});

signOutButton.addEventListener("click", async () => {
  signedInMessage.textContent = "";
  signOutButton.disabled = true;
  try {
    await signOut(auth);
  } catch (error) {
    showError(signedInMessage, error);
  } finally {
    signOutButton.disabled = false;
  }
});

copyUidButton.addEventListener("click", async () => {
  const uid = document.querySelector("#user-uid").textContent;
  try {
    await navigator.clipboard.writeText(uid);
    copyUidButton.textContent = "已複製！";
    window.setTimeout(() => { copyUidButton.textContent = "複製 UID"; }, 1800);
  } catch {
    signedInMessage.textContent = "無法自動複製，請直接選取 UID 複製。";
  }
});

let authCheckGeneration = 0;

onAuthStateChanged(auth, async (user) => {
  const checkGeneration = ++authCheckGeneration;

  if (!user) {
    signedInView.classList.add("hidden");
    signedOutView.classList.remove("hidden");
    signedInMessage.textContent = "";
    return;
  }

  signedOutView.classList.add("hidden");
  signedInView.classList.remove("hidden");
  signedInMessage.textContent = "";
  roleStatus.className = "role-status";
  roleStatus.textContent = "正在確認帳號權限…";

  document.querySelector("#user-name").textContent = user.displayName || "歡迎回來";
  document.querySelector("#user-email").textContent = user.email || "";
  document.querySelector("#user-uid").textContent = user.uid;

  const avatar = document.querySelector("#user-avatar");
  if (user.photoURL) {
    avatar.src = user.photoURL;
    avatar.classList.remove("hidden");
  } else {
    avatar.removeAttribute("src");
    avatar.classList.add("hidden");
  }

  try {
    const adminRef = doc(db, "admins", user.uid);
    const adminSnapshot = await getDoc(adminRef);

    // 避免使用者在權限查詢途中登出或切換帳號，舊查詢結果不得覆蓋新畫面。
    if (checkGeneration !== authCheckGeneration) return;

    if (adminSnapshot.exists() && adminSnapshot.data().role === "admin") {
      roleStatus.className = "role-status is-admin";
      roleStatus.textContent = "✓ 管理員身分已確認";
    } else {
      roleStatus.className = "role-status is-user";
      roleStatus.textContent = "一般使用者｜尚未取得管理員權限";
    }
  } catch (error) {
    if (checkGeneration !== authCheckGeneration) return;
    console.error("無法讀取管理員資料：", error);
    roleStatus.className = "role-status is-error";
    roleStatus.textContent = "無法確認權限，請檢查 Firestore Rules 與網路連線。";
  }
});