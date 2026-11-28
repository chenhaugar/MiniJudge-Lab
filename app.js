import { initializeApp } from "https://www.gstatic.com/firebasejs/11.10.0/firebase-app.js";
import { getAuth, GoogleAuthProvider, signInWithPopup, onAuthStateChanged, signOut } from "https://www.gstatic.com/firebasejs/11.10.0/firebase-auth.js";
import { getFirestore, doc, getDoc, collection, getDocs, query, where, addDoc, updateDoc, deleteDoc, serverTimestamp } from "https://www.gstatic.com/firebasejs/11.10.0/firebase-firestore.js";

const firebaseConfig = {
  apiKey: "AIzaSyAIraLqKY5vHuo1oXKHiOJbbFhDOGQDkpM",
  authDomain: "minijudge-lab.firebaseapp.com",
  projectId: "minijudge-lab",
  storageBucket: "minijudge-lab.firebasestorage.app",
  messagingSenderId: "1007586935541",
  appId: "1:1007586935541:web:27593b485fa2ae17defbbc"
};
const app = initializeApp(firebaseConfig);
const auth = getAuth(app);
const db = getFirestore(app);
const provider = new GoogleAuthProvider();
provider.setCustomParameters({ prompt: "select_account" });
const $ = (s) => document.querySelector(s);
let currentUser = null, isAdmin = false, questions = [];

function esc(value = "") {
  return String(value).replace(/[&<>"']/g, c => ({ "&":"&amp;", "<":"&lt;", ">":"&gt;", '"':"&quot;", "'":"&#39;" }[c]));
}
function errorText(target, error) {
  console.error(error);
  target.textContent = error.code === "permission-denied"
    ? "Firebase 權限不足，請確認 Firestore Rules 已發布及管理員 UID 設定正確。"
    : (error.message || "發生錯誤，請稍後重試。");
}
function dateText(ts) {
  return ts && ts.toDate ? ts.toDate().toLocaleDateString("zh-TW") : "剛剛";
}
function sortQuestions(items) {
  return items.sort((a,b) => ((b.updatedAt?.seconds || b.createdAt?.seconds || 0) - (a.updatedAt?.seconds || a.createdAt?.seconds || 0)));
}

$("#google-sign-in").addEventListener("click", async () => {
  $("#auth-message").textContent = "";
  try { await signInWithPopup(auth, provider); } catch (e) { errorText($("#auth-message"), e); }
});
async function logout() { await signOut(auth); }
$("#header-sign-out").addEventListener("click", logout);
$("#sidebar-sign-out").addEventListener("click", logout);
$("#copy-uid").addEventListener("click", async () => {
  try {
    await navigator.clipboard.writeText($("#user-uid").textContent);
    $("#copy-uid").textContent = "已複製！";
  } catch { $("#auth-message-signed-in").textContent = "請直接選取 UID 複製。"; }
});
$("#continue-button").addEventListener("click", async () => {
  $("#auth-screen").classList.add("hidden");
  $("#app-screen").classList.remove("hidden");
  $("#header-sign-out").classList.remove("hidden");
  $("#nav-name").textContent = currentUser.displayName || "使用者";
  $("#nav-role").textContent = isAdmin ? "管理員" : "一般使用者";
  $("#nav-avatar").src = currentUser.photoURL || "";
  $("#admin-nav").classList.toggle("hidden", !isAdmin);
  await loadQuestions();
  showPage("dashboard");
});

onAuthStateChanged(auth, async user => {
  currentUser = user;
  if (!user) {
    isAdmin = false;
    $("#auth-screen").classList.remove("hidden");
    $("#app-screen").classList.add("hidden");
    $("#header-sign-out").classList.add("hidden");
    $("#signed-in-view").classList.add("hidden");
    $("#signed-out-view").classList.remove("hidden");
    return;
  }
  $("#signed-out-view").classList.add("hidden");
  $("#signed-in-view").classList.remove("hidden");
  $("#user-name").textContent = user.displayName || "歡迎回來";
  $("#user-email").textContent = user.email || "";
  $("#user-uid").textContent = user.uid;
  $("#user-avatar").src = user.photoURL || "";
  $("#role-status").className = "role-status";
  $("#role-status").textContent = "正在確認帳號權限…";
  $("#continue-button").disabled = true;
  try {
    const snap = await getDoc(doc(db, "admins", user.uid));
    isAdmin = snap.exists() && snap.data().role === "admin";
    $("#role-status").className = isAdmin ? "role-status is-admin" : "role-status is-user";
    $("#role-status").textContent = isAdmin ? "✓ 管理員身分已確認" : "一般使用者｜可瀏覽已發布題目";
    $("#continue-button").disabled = false;
  } catch (e) {
    isAdmin = false;
    $("#role-status").className = "role-status is-error";
    $("#role-status").textContent = "無法確認權限，請檢查 Firestore Rules。";
    errorText($("#auth-message-signed-in"), e);
  }
});

async function loadQuestions() {
  $("#question-list").innerHTML = '<div class="empty-state">正在載入題目…</div>';
  try {
    const ref = collection(db, "questions");
    const snap = isAdmin ? await getDocs(ref) : await getDocs(query(ref, where("published", "==", true)));
    questions = sortQuestions(snap.docs.map(d => ({ id:d.id, ...d.data() })));
    renderAll();
  } catch (e) {
    errorText($("#question-list"), e);
    $("#question-list").classList.add("empty-state");
  }
}
function card(q, adminMode = false) {
  const tags = (q.tags || []).slice(0,3).map(t => '<span class="tag">' + esc(t) + '</span>').join("");
  return '<article class="question-card"><div class="question-card-top"><span class="difficulty">' + esc(q.difficulty || "入門") + '</span>' +
    (adminMode ? '<span class="publish-state ' + (q.published ? "published" : "draft") + '">' + (q.published ? "已發布" : "草稿") + '</span>' : "") +
    '</div><h3>' + esc(q.title || "未命名題目") + '</h3><p>' + esc((q.description || "").slice(0,105)) +
    '</p><div class="tag-row">' + tags + '<span class="tag">' + esc(q.category || "未分類") +
    '</span></div><div class="card-footer"><small>更新於 ' + dateText(q.updatedAt || q.createdAt) +
    '</small><button class="link-button" data-open-question="' + esc(q.id) + '" type="button">查看題目 →</button></div></article>';
}
function renderAll() {
  const visible = questions.filter(q => isAdmin || q.published === true);
  $("#stat-total").textContent = questions.length;
  $("#stat-published").textContent = questions.filter(q => q.published).length;
  $("#stat-role").textContent = isAdmin ? "管理員" : "學生";
  $("#admin-question-count").textContent = questions.length;
  $("#recent-questions").innerHTML = visible.slice(0,3).map(q => card(q)).join("") || '<div class="empty-state">目前還沒有題目。</div>';
  renderStudentList();
  renderAdminList();
}
function renderStudentList() {
  const term = ($("#question-search").value || "").trim().toLowerCase();
  const level = $("#difficulty-filter").value;
  const list = questions.filter(q => (isAdmin || q.published) && (!level || q.difficulty === level) &&
    (!term || [q.title,q.category,q.description,...(q.tags || [])].join(" ").toLowerCase().includes(term)));
  $("#question-list").innerHTML = list.map(q => card(q)).join("") || '<div class="empty-state">找不到符合條件的題目。</div>';
}
function renderAdminList() {
  if (!isAdmin) return;
  $("#admin-question-list").innerHTML = questions.map(q =>
    '<article class="admin-row"><div class="admin-row-main"><span class="difficulty">' + esc(q.difficulty || "入門") +
    '</span><h3>' + esc(q.title || "未命名題目") + '</h3><small>' + esc(q.category || "未分類") +
    ' · ' + (q.published ? "已發布" : "草稿") + '</small></div><div class="admin-row-actions">' +
    '<button class="small-button" data-edit-question="' + esc(q.id) + '" type="button">編輯</button>' +
    '<button class="small-button danger-button" data-delete-question="' + esc(q.id) + '" type="button">刪除</button></div></article>'
  ).join("") || '<div class="empty-state">還沒有題目，按「新增題目」建立第一題。</div>';
}
function showPage(name) {
  if (name === "manage" && !isAdmin) name = "questions";
  document.querySelectorAll(".page-view").forEach(el => el.classList.add("hidden"));
  $("#page-" + name).classList.remove("hidden");
  document.querySelectorAll(".nav-item[data-page]").forEach(el => el.classList.toggle("active", el.dataset.page === name));
}
document.querySelectorAll(".nav-item[data-page]").forEach(b => b.addEventListener("click", () => showPage(b.dataset.page)));
document.querySelectorAll("[data-go]").forEach(b => b.addEventListener("click", () => showPage(b.dataset.go)));
$("#question-search").addEventListener("input", renderStudentList);
$("#difficulty-filter").addEventListener("change", renderStudentList);
$("#back-to-questions").addEventListener("click", () => showPage("questions"));

function openDetail(id) {
  const q = questions.find(item => item.id === id);
  if (!q) return;
  $("#question-detail").innerHTML = '<div class="detail-meta"><span class="difficulty">' + esc(q.difficulty || "入門") +
    '</span><span class="tag">' + esc(q.category || "未分類") + '</span></div><h1>' + esc(q.title) +
    '</h1><div class="detail-description">' + esc(q.description || "").replace(/\n/g,"<br>") +
    '</div><div class="sample-grid"><section><h3>範例輸入</h3><pre>' + esc(q.sampleInput || "（無範例）") +
    '</pre></section><section><h3>範例輸出</h3><pre>' + esc(q.sampleOutput || "（無範例）") +
    '</pre></section></div><p class="muted">線上程式提交與自動評測功能將於後續階段加入。</p>';
  showPage("detail");
}
document.addEventListener("click", async event => {
  const open = event.target.closest("[data-open-question]");
  if (open) openDetail(open.dataset.openQuestion);
  const edit = event.target.closest("[data-edit-question]");
  if (edit) openEditor(edit.dataset.editQuestion);
  const remove = event.target.closest("[data-delete-question]");
  if (remove) {
    const q = questions.find(item => item.id === remove.dataset.deleteQuestion);
    if (!q || !confirm('確定刪除「' + q.title + '」？此操作無法復原。')) return;
    try { await deleteDoc(doc(db,"questions",q.id)); await loadQuestions(); }
    catch(e) { alert("刪除失敗：" + e.message); }
  }
});

const dialog = $("#question-dialog");
function openEditor(id = "") {
  const q = questions.find(item => item.id === id);
  $("#question-form").reset();
  $("#edit-question-id").value = q ? q.id : "";
  $("#dialog-title").textContent = q ? "編輯題目" : "新增題目";
  $("#field-title").value = q?.title || "";
  $("#field-difficulty").value = q?.difficulty || "入門";
  $("#field-category").value = q?.category || "";
  $("#field-tags").value = (q?.tags || []).join(", ");
  $("#field-description").value = q?.description || "";
  $("#field-sample-input").value = q?.sampleInput || "";
  $("#field-sample-output").value = q?.sampleOutput || "";
  $("#field-published").checked = !!q?.published;
  $("#form-error").textContent = "";
  dialog.showModal();
}
$("#new-question-button").addEventListener("click", () => openEditor());
$("#close-dialog").addEventListener("click", () => dialog.close());
$("#cancel-dialog").addEventListener("click", () => dialog.close());
$("#question-form").addEventListener("submit", async event => {
  event.preventDefault();
  if (!isAdmin) return;
  const id = $("#edit-question-id").value;
  const data = {
    title: $("#field-title").value.trim(),
    difficulty: $("#field-difficulty").value,
    category: $("#field-category").value.trim() || "未分類",
    tags: $("#field-tags").value.split(",").map(t => t.trim()).filter(Boolean),
    description: $("#field-description").value.trim(),
    sampleInput: $("#field-sample-input").value,
    sampleOutput: $("#field-sample-output").value,
    published: $("#field-published").checked,
    updatedAt: serverTimestamp()
  };
  $("#save-question").disabled = true;
  $("#form-error").textContent = "正在儲存…";
  try {
    if (id) await updateDoc(doc(db,"questions",id), data);
    else await addDoc(collection(db,"questions"), { ...data, createdAt:serverTimestamp() });
    dialog.close();
    await loadQuestions();
  } catch(e) { errorText($("#form-error"),e); }
  finally { $("#save-question").disabled = false; }
});