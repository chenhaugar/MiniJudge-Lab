import { initializeApp } from "https://www.gstatic.com/firebasejs/11.10.0/firebase-app.js";
import { getAuth, GoogleAuthProvider, signInWithPopup, onAuthStateChanged, signOut } from "https://www.gstatic.com/firebasejs/11.10.0/firebase-auth.js";
import { getFirestore, doc, getDoc, collection, getDocs, query, where, addDoc, setDoc, updateDoc, deleteDoc, onSnapshot, serverTimestamp } from "https://www.gstatic.com/firebasejs/11.10.0/firebase-firestore.js";
import { starterQuestions } from "./starter-questions.js";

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
let currentUser = null, isAdmin = false, questions = [], stopQuestionWatcher = null, stopCompetitionWatcher = null;
let pyodidePromise = null, draftSaveTimer = null, activeDraftQuestionId = null;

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
  watchQuestionChanges();
  await loadSubmissions();
  await loadCompetitions();
  watchCompetitionChanges();
  $("#competition-admin-panel").classList.toggle("hidden", !isAdmin);
  showPage("dashboard");
});

onAuthStateChanged(auth, async user => {
  currentUser = user;
  if (!user) {
    isAdmin = false;
    if (stopCompetitionWatcher) { stopCompetitionWatcher(); stopCompetitionWatcher = null; }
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
function watchQuestionChanges() {
  if (stopQuestionWatcher) stopQuestionWatcher();
  const ref = isAdmin ? collection(db, "questions") : query(collection(db, "questions"), where("published", "==", true));
  let firstSnapshot = true;
  stopQuestionWatcher = onSnapshot(ref, snapshot => {
    if (firstSnapshot) { firstSnapshot = false; return; }
    if (snapshot.docChanges().length) $("#update-notice").classList.remove("hidden");
  }, error => console.warn("題目更新監聽失敗：", error));
}
$("#refresh-questions").addEventListener("click", async () => {
  await loadQuestions();
  $("#update-notice").classList.add("hidden");
});
async function importStarterQuestions() {
  if (!isAdmin) return;
  const button = $("#import-starter-questions");
  button.disabled = true;
  button.textContent = "正在匯入…";
  try {
    let added = 0;
    await Promise.all(starterQuestions.map(async (item, index) => {
      const id = "starter-" + String(index + 1).padStart(3, "0");
      const ref = doc(db, "questions", id);
      const existing = await getDoc(ref);
      if (existing.exists()) return;
      await setDoc(ref, { ...item, published: true, createdAt: serverTimestamp(), updatedAt: serverTimestamp() });
      added++;
    }));
    await loadQuestions();
    alert(added ? "已新增 " + added + " 題練習題！" : "這 20 題已經匯入過了，沒有重複新增。");
  } catch (error) {
    alert("匯入失敗：" + (error.message || "請確認管理員權限。"));
  } finally {
    button.disabled = false;
    button.textContent = "匯入 20 題練習題";
  }
}
$("#import-starter-questions").addEventListener("click", importStarterQuestions);

function card(q) {
  const tags = (q.tags || []).slice(0,3).map(t => '<span class="tag">' + esc(t) + '</span>').join("");
  return '<article class="question-card"><div class="question-card-top"><span class="difficulty">' + esc(q.difficulty || "入門") + '</span></div><h3>' + esc(q.title || "未命名題目") + '</h3><p>' + esc((q.description || "").slice(0,105)) + '</p><div class="tag-row">' + tags + '<span class="tag">' + esc(q.category || "未分類") + '</span></div><div class="card-footer"><small>更新於 ' + dateText(q.updatedAt || q.createdAt) + '</small><button class="link-button" data-open-question="' + esc(q.id) + '" type="button">開始練習 →</button></div></article>';
}
function renderAll() {
  const visible = questions.filter(q => isAdmin || q.published === true);
  $("#stat-total").textContent = questions.length;
  $("#stat-published").textContent = questions.filter(q => q.published).length;
  $("#stat-role").textContent = isAdmin ? "管理員" : "學生";
  $("#admin-question-count").textContent = questions.length;
  $("#recent-questions").innerHTML = visible.slice(0,3).map(card).join("") || '<div class="empty-state">目前還沒有題目。</div>';
  renderStudentList();
  renderAdminList();
}
function renderStudentList() {
  const term = ($("#question-search").value || "").trim().toLowerCase();
  const level = $("#difficulty-filter").value;
  const list = questions.filter(q => (isAdmin || q.published) && (!level || q.difficulty === level) && (!term || [q.title,q.category,q.description,...(q.tags || [])].join(" ").toLowerCase().includes(term)));
  $("#question-list").innerHTML = list.map(card).join("") || '<div class="empty-state">找不到符合條件的題目。</div>';
}
function renderAdminList() {
  if (!isAdmin) return;
  $("#admin-question-list").innerHTML = questions.map(q =>
    '<article class="admin-row"><div class="admin-row-main"><span class="difficulty">' + esc(q.difficulty || "入門") + '</span><h3>' + esc(q.title || "未命名題目") + '</h3><small>' + esc(q.category || "未分類") + ' · ' + (q.published ? "已發布" : "草稿") + '</small></div><div class="admin-row-actions"><button class="small-button" data-manage-tests="' + esc(q.id) + '" type="button">測資</button><button class="small-button" data-edit-question="' + esc(q.id) + '" type="button">編輯</button><button class="small-button danger-button" data-delete-question="' + esc(q.id) + '" type="button">刪除</button></div></article>'
  ).join("") || '<div class="empty-state">還沒有題目，按「新增題目」建立第一題。</div>';
}
function showPage(name) {
  if (name === "manage" && !isAdmin) name = "questions";
  document.querySelectorAll(".page-view").forEach(el => el.classList.add("hidden"));
  $("#page-" + name).classList.remove("hidden");
  if (name === "competitions") loadCompetitions();
  document.querySelectorAll(".nav-item[data-page]").forEach(el => el.classList.toggle("active", el.dataset.page === name));
}
document.querySelectorAll(".nav-item[data-page]").forEach(b => b.addEventListener("click", () => showPage(b.dataset.page)));
document.querySelectorAll("[data-go]").forEach(b => b.addEventListener("click", () => showPage(b.dataset.go)));
$("#question-search").addEventListener("input", renderStudentList);
$("#difficulty-filter").addEventListener("change", renderStudentList);
$("#back-to-questions").addEventListener("click", () => showPage("questions"));

async function openDetail(id) {
  const q = questions.find(item => item.id === id);
  if (!q) return;
  activeDraftQuestionId = id;
  if (draftSaveTimer) clearTimeout(draftSaveTimer);
  let savedCode = "";
  try {
    const draft = await getDoc(doc(db, "codeDrafts", currentUser.uid + "_" + id));
    if (draft.exists()) savedCode = draft.data().code || "";
  } catch (error) { console.warn("讀取程式草稿失敗：", error); }
  if (activeDraftQuestionId !== id) return;
  $("#question-detail").innerHTML = '<div class="detail-meta"><span class="difficulty">' + esc(q.difficulty || "入門") + '</span><span class="tag">' + esc(q.category || "未分類") + '</span></div><h1>' + esc(q.title) + '</h1><div class="detail-description">' + esc(q.description || "").replace(/\n/g,"<br>") + '</div>' +
    '<div class="sample-grid"><section><h3>範例輸入</h3><pre>' + esc(q.sampleInput || "（無範例）") + '</pre></section><section><h3>範例輸出</h3><pre>' + esc(q.sampleOutput || "（無範例）") + '</pre></section></div>' +
    '<section class="python-judge"><div class="judge-heading"><div><p class="eyebrow">PYTHON 3</p><h2>程式作答</h2></div><span class="language-pill">Python</span></div>' +
    '<p class="muted">請使用標準輸入 input() 讀取資料，並使用 print() 輸出答案。</p>' +
    '<textarea id="python-code" spellcheck="false" aria-label="Python 程式碼" placeholder="# 在這裡輸入 Python 程式碼\ntext = input()\nprint(text)" rows="13">' + esc(savedCode || "# 在這裡輸入 Python 程式碼\ntext = input()\nprint(text)") + '</textarea><p id="draft-status" class="muted">程式碼會自動儲存，下次開啟仍會保留。</p>' +
    '<div class="judge-actions"><button id="run-python" class="secondary-button" type="button">▶ 執行測試</button><button id="submit-python" class="primary-button" type="button">提交答案</button><span id="judge-runtime" class="muted">首次啟動需下載 Python 執行環境</span></div>' +
    '<div id="judge-result" class="judge-result" aria-live="polite">執行結果會顯示在這裡。</div></section>' +
    '<p class="muted judge-disclaimer">目前為免費瀏覽器端 Python 練習模式，會測試公開範例及管理員開放的練習測資。隱藏測資不會提供給學生，但目前尚未有伺服器端正式評測，因此結果不等同 ZeroJudge 的正式 AC。</p>';
  $("#python-code").addEventListener("input", () => {
    $("#draft-status").textContent = "正在儲存程式碼…";
    if (draftSaveTimer) clearTimeout(draftSaveTimer);
    draftSaveTimer = setTimeout(() => saveCodeDraft(q.id), 700);
  });
  $("#python-code").addEventListener("blur", () => {
    if (draftSaveTimer) clearTimeout(draftSaveTimer);
    saveCodeDraft(q.id);
  });
  if (isAdmin) $("#run-python").textContent = "測試全部自訂測資";
  $("#run-python").addEventListener("click", () => runPython(q, false));
  $("#submit-python").addEventListener("click", () => runPython(q, true));
  showPage("detail");
}

async function saveCodeDraft(questionId) {
  if (!currentUser || activeDraftQuestionId !== questionId || !$("#python-code")) return;
  const code = $("#python-code").value;
  try {
    await setDoc(doc(db, "codeDrafts", currentUser.uid + "_" + questionId), {
      userId: currentUser.uid, questionId, code, updatedAt: serverTimestamp()
    });
    if (activeDraftQuestionId === questionId) $("#draft-status").textContent = "✓ 程式碼已儲存";
  } catch (error) {
    if (activeDraftQuestionId === questionId) $("#draft-status").textContent = "自動儲存失敗，請確認 Firebase 權限";
    console.warn("儲存程式草稿失敗：", error);
  }
}

async function getPyodide() {
  if (!pyodidePromise) {
    $("#judge-runtime").textContent = "正在載入 Python 3…";
    pyodidePromise = (async () => {
      if (!window.loadPyodide) {
        await new Promise((resolve, reject) => {
          const script = document.createElement("script");
          script.src = "https://cdn.jsdelivr.net/pyodide/v0.27.7/full/pyodide.js";
          script.onload = resolve;
          script.onerror = () => reject(new Error("無法下載 Python 執行環境，請檢查網路連線。"));
          document.head.appendChild(script);
        });
      }
      return await window.loadPyodide();
    })();
  }
  try { return await pyodidePromise; }
  catch (error) { pyodidePromise = null; throw error; }
}

async function runPython(question, submit = false) {
  const button = submit ? $("#submit-python") : $("#run-python");
  const result = $("#judge-result");
  const code = $("#python-code").value;
  button.disabled = true;
  result.className = "judge-result running";
  result.textContent = "正在啟動 Python 並執行測試…";
  const started = performance.now();
  try {
    const pyodide = await getPyodide();
    let testCases = [{ label: "公開範例", input: question.sampleInput || "", expectedOutput: question.sampleOutput || "", points: 0, hidden: false }];
    let testSource = "公開範例";
    try {
      const testsRef = collection(db, "questions", question.id, "privateTests");
      const snap = isAdmin
        ? await getDocs(testsRef)
        : await getDocs(query(testsRef, where("hidden", "==", false)));
      const configuredCases = snap.docs.map(d => ({ id:d.id, ...d.data() }));
      if (configuredCases.length) {
        testCases = configuredCases;
        testSource = isAdmin ? "管理員全部測資" : "管理員開放的練習測資";
      } else if (!submit) {
        $("#judge-runtime").textContent = isAdmin
          ? "尚未建立自訂測資，改用公開範例測試"
          : "管理員尚未開放練習測資，改用公開範例測試";
      }
    } catch (error) {
      console.warn("測資讀取失敗：", error);
      if (!submit) throw new Error("無法讀取測資，請確認 Firestore Rules 已發布。");
      throw error;
    }
    const normalize = value => String(value).replace(/\\r\\n/g,"\\n").trim();
    const results = [];
    for (let index = 0; index < testCases.length; index++) {
      const test = testCases[index];
      pyodide.globals.set("judge_input_text", test.input || "");
      pyodide.globals.set("judge_user_code", code);
      const output = await pyodide.runPythonAsync(`
import sys, io, traceback
_judge_old_stdin, _judge_old_stdout, _judge_old_stderr = sys.stdin, sys.stdout, sys.stderr
_judge_out, _judge_err = io.StringIO(), io.StringIO()
sys.stdin, sys.stdout, sys.stderr = io.StringIO(judge_input_text), _judge_out, _judge_err
_judge_status = "ok"
try:
    exec(compile(judge_user_code, "<student>", "exec"), {"__name__": "__main__"})
except BaseException:
    _judge_status = "error"
    traceback.print_exc(file=_judge_err)
finally:
    sys.stdin, sys.stdout, sys.stderr = _judge_old_stdin, _judge_old_stdout, _judge_old_stderr
{"status": _judge_status, "output": _judge_out.getvalue(), "error": _judge_err.getvalue()}
`);
      const actual = output.get("output") || "";
      const error = output.get("error") || "";
      const passed = output.get("status") === "ok" && normalize(actual) === normalize(test.expectedOutput || "");
      results.push({label:test.label || "測資 "+(index+1),actual,expected:test.expectedOutput || "",error,passed,points:Number(test.points || 0),hidden:!!test.hidden});
    }
    const elapsed = Math.round(performance.now() - started);
    const passedCount = results.filter(x => x.passed).length;
    const score = results.reduce((sum,x) => sum + (x.passed ? x.points : 0),0);
    const totalPoints = results.reduce((sum,x) => sum + x.points,0);
    const allPassed = passedCount === testCases.length;
    const firstError = results.find(x => x.error)?.error || "";
    result.className = "judge-result " + (allPassed ? "accepted" : "wrong");
    result.innerHTML = '<div class="result-title">' + (allPassed ? "✓ 全部測試通過" : (firstError ? "✕ 程式執行錯誤" : "✕ 尚有測資未通過")) + '</div>' +
      '<div class="result-meta">' + passedCount + ' / ' + testCases.length + ' 組通過 · ' + testSource + ' · ' + elapsed + ' ms' + (isAdmin && totalPoints ? ' · 得分 ' + score + ' / ' + totalPoints : '') + '</div>' +
      results.map((item,index) => '<section class="test-result-row"><strong>' + (item.passed ? '✓ ' : '✕ ') + esc(item.label) + (isAdmin && item.points ? ' · '+item.points+' 分' : '') + '</strong>' +
        '<div class="result-columns"><section><h4>你的輸出</h4><pre>' + esc(item.actual || "（沒有輸出）") + '</pre></section>' +
        (isAdmin || !item.hidden ? '<section><h4>預期輸出</h4><pre>' + esc(item.expected || "（空輸出）") + '</pre></section>' : '') + '</div>' +
        (item.error ? '<h4>錯誤訊息</h4><pre class="error-output">' + esc(item.error) + '</pre>' : '') + '</section>').join("");
    $("#judge-runtime").textContent = "執行完成";
    if (submit) {
      try {
        await addDoc(collection(db, "submissions"), {
          userId: currentUser.uid, questionId: question.id, questionTitle: question.title || "未命名題目",
          language: "python", code, verdict: allPassed ? (testSource === "公開範例" ? "sample_passed" : "practice_passed") : (firstError ? "runtime_error" : "wrong_answer"),
          passed: allPassed, output: results.map(x=>x.actual).join("\\n---\\n"), executionMs: elapsed,
          createdAt: serverTimestamp()
        });
        $("#judge-runtime").textContent = "提交紀錄已儲存";
        await loadSubmissions();
      } catch (saveError) {
        $("#judge-runtime").textContent = "測試完成，但紀錄儲存失敗：" + (saveError.message || "未知錯誤");
      }
    }
  } catch (error) {
    result.className = "judge-result wrong";
    result.textContent = error.message || "Python 執行失敗。";
    $("#judge-runtime").textContent = "執行環境載入失敗";
  } finally {
    button.disabled = false;
  }
}

document.addEventListener("click", async event => {
  const open = event.target.closest("[data-open-question]");
  if (open) openDetail(open.dataset.openQuestion);
  const manageTests = event.target.closest("[data-manage-tests]");
  if (manageTests) openTestsManager(manageTests.dataset.manageTests);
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


function watchCompetitionChanges() {
  if (stopCompetitionWatcher) stopCompetitionWatcher();
  const source = isAdmin
    ? collection(db, "competitions")
    : query(collection(db, "competitions"), where("published", "==", true));
  stopCompetitionWatcher = onSnapshot(source, () => {
    // 管理員結束競賽或延長時間時，所有在線使用者同步更新卡片狀態。
    loadCompetitions();
  }, error => console.error("競賽即時同步失敗：", error));
}

function watchCompetitionChanges() {
  if (stopCompetitionWatcher) stopCompetitionWatcher();
  const source = isAdmin ? collection(db, "competitions") : query(collection(db, "competitions"), where("published", "==", true));
  stopCompetitionWatcher = onSnapshot(source, () => loadCompetitions(), error => console.error("競賽即時同步失敗：", error));
}

async function loadCompetitions() {
  const target = $("#competition-list");
  if (!currentUser) return;
  target.innerHTML = '<div class="empty-state">正在載入競賽…</div>';
  try {
    const snap = isAdmin ? await getDocs(collection(db, "competitions")) : await getDocs(query(collection(db, "competitions"), where("published", "==", true)));
    const items = snap.docs.map(d => ({id:d.id,...d.data()})).sort((a,b)=>(b.createdAt?.seconds||0)-(a.createdAt?.seconds||0));
    const visible = items.filter(c => isAdmin || c.published === true);
    if (!visible.length) {
      target.innerHTML = '<div class="empty-state">'+(isAdmin?'目前還沒有競賽。使用上方表單建立第一場，或先儲存為草稿。':'目前沒有開放中的競賽。')+'</div>';
      return;
    }
    const starts = await Promise.all(visible.map(async c => {
      if (c.mode !== "individual") return null;
      const startSnap = await getDoc(doc(db,"competitionStarts",c.id+"_"+currentUser.uid));
      return startSnap.exists() ? startSnap.data() : null;
    }));
    const contestQuestions = await Promise.all(visible.map(async c => {
      const qSnap = await getDocs(collection(db,"competitions",c.id,"contestQuestions"));
      return qSnap.docs.map(d=>({id:d.id,...d.data()}));
    }));
    target.innerHTML = visible.map((c,i) => {
      const duration = Number(c.durationHours || 2) + Number(c.extraMinutes || 0)/60;
      const personal = c.mode === "individual";
      const startedAt = personal ? starts[i]?.startedAtMs : Number(c.startAtMs || 0);
      const endAt = startedAt ? startedAt + duration*3600000 : 0;
      const now = Date.now();
      const status = c.published !== true ? "草稿" : c.ended ? "管理員已結束" : personal
        ? (!startedAt ? "尚未開始" : now >= endAt ? "已結束" : "進行中")
        : (now < Number(c.startAtMs||0) ? "等待開賽" : now >= endAt ? "已結束" : "進行中");
      const active = c.published === true && !c.ended && status !== "已結束";
      const button = c.published !== true ? '<span class="contest-state-closed">尚未發布</span>' : !active ? '<span class="contest-state-closed">競賽已結束</span>' :
        personal && !startedAt ? '<button class="primary-button" data-start-contest="'+esc(c.id)+'" type="button">開始我的倒數</button>' :
        '<span class="contest-countdown">'+(endAt ? '剩餘 '+Math.max(0,Math.ceil((endAt-now)/60000))+' 分鐘' : '等待開賽')+'</span>';
      const qlist=contestQuestions[i]||[];
      const questionMarkup=qlist.length
        ? '<div class="contest-question-list"><strong>本場專屬題目 · '+qlist.length+' 題</strong>'+qlist.map((q,n)=>'<div class="contest-question-item"><span class="contest-q-number">'+String(n+1).padStart(2,"0")+'</span><div><b>'+esc(q.title||"未命名題目")+'</b><small>'+esc(q.difficulty||"未設定難度")+' · '+Number(q.points||100)+' 分</small></div></div>').join("")+'</div>'
        : '<p class="contest-no-questions">還沒有題目，按「新增本場題目」開始出題</p>';
      const adminActions=isAdmin?'<div class="contest-admin-actions"><button class="small-button contest-edit-action" data-contest-edit="'+esc(c.id)+'" type="button">編輯設定</button><button class="small-button" data-contest-add-question="'+esc(c.id)+'" type="button">＋ 新增本場題目</button><button class="small-button" data-contest-add-time="'+esc(c.id)+'" type="button" '+(c.published!==true||c.ended?'disabled':'')+'>延長時間</button>'+(c.published===true?'<button class="small-button" data-contest-unpublish="'+esc(c.id)+'" type="button">取消發布</button>':'<button class="small-button contest-publish-action" data-contest-publish="'+esc(c.id)+'" type="button">發布給學生</button>')+(c.published===true&&!c.ended?'<button class="small-button danger-button" data-contest-end="'+esc(c.id)+'" type="button">立即結束</button>':'')+'</div>':'';
      return '<article class="competition-card '+(c.ended?'is-ended':'')+'"><div class="competition-card-top"><span class="contest-mode-label">'+(personal?'個人計時':'統一開賽')+'</span><span class="contest-status '+(c.published!==true?'is-draft':active?'is-live':'is-closed')+'">'+status+'</span></div><h2>'+esc(c.title||"未命名競賽")+'</h2><p class="contest-meta">作答時限 '+duration+' 小時'+(personal?' · 開始後計時':' · '+(c.startAtMs?new Date(c.startAtMs).toLocaleString("zh-TW"):"未設定開賽時間"))+'</p>'+questionMarkup+'<div class="contest-card-footer">'+button+'</div>'+adminActions+'</article>';
    }).join("");
  } catch (error) { errorText(target,error); }
}
$("#competition-mode").addEventListener("change", () => {
  $("#competition-start-wrap").classList.toggle("hidden", $("#competition-mode").value !== "unified");
});
async function saveCompetition(publish) {
  if (!isAdmin) return;
  const mode=$("#competition-mode").value;
  const startText=$("#competition-start").value;
  if (mode==="unified" && !startText) { $("#competition-error").textContent="統一開賽模式請設定開賽時間。"; return; }
  const title=$("#competition-title").value.trim();
  if (!title) { $("#competition-error").textContent="請輸入競賽名稱。"; $("#competition-title").focus(); return; }
  const editId=$("#competition-edit-id").value;
  const data={
    title,mode,durationHours:Number($("#competition-duration").value),
    startAtMs:mode==="unified"?new Date(startText).getTime():null,
    published:!!publish,updatedAt:serverTimestamp()
  };
  if (!editId) Object.assign(data,{extraMinutes:0,ended:false,createdBy:currentUser.uid,createdAt:serverTimestamp()});
  $("#competition-save-draft").disabled=true; $("#competition-publish").disabled=true;
  $("#competition-error").textContent="正在儲存…";
  try {
    if(editId) await updateDoc(doc(db,"competitions",editId),data);
    else await addDoc(collection(db,"competitions"),data);
    $("#competition-form").reset(); $("#competition-edit-id").value="";
    $("#competition-duration").value=2; $("#competition-start-wrap").classList.add("hidden");
    $("#competition-form-mode").textContent="建立競賽";
    $("#competition-save-draft").textContent="儲存草稿";
    $("#competition-publish").textContent="建立並發布";
    $("#competition-error").textContent=publish?"競賽已發布。":"草稿已儲存；你可以在下方卡片新增題目。";
    await loadCompetitions();
  } catch(error) { errorText($("#competition-error"),error); }
  finally { $("#competition-save-draft").disabled=false; $("#competition-publish").disabled=false; }
}
$("#competition-form").addEventListener("submit",event=>event.preventDefault());
$("#competition-save-draft").addEventListener("click",()=>saveCompetition(false));
$("#competition-publish").addEventListener("click",()=>saveCompetition(true));
$("#competition-list").addEventListener("click", async event => {
  const startButton=event.target.closest("[data-start-contest]");
  const addQuestion=event.target.closest("[data-contest-add-question]");
  const addTime=event.target.closest("[data-contest-add-time]");
  const end=event.target.closest("[data-contest-end]");
  const edit=event.target.closest("[data-contest-edit]");
  const publish=event.target.closest("[data-contest-publish]");
  const unpublish=event.target.closest("[data-contest-unpublish]");
  if (startButton && currentUser) {
    startButton.disabled=true;
    try {
      const id=startButton.dataset.startContest;
      await setDoc(doc(db,"competitionStarts",id+"_"+currentUser.uid),{competitionId:id,userId:currentUser.uid,startedAtMs:Date.now(),createdAt:serverTimestamp()});
      await loadCompetitions();
    } catch(error) { alert("開始競賽失敗："+(error.message||"請確認 Firestore Rules")); }
  }
  if (edit && isAdmin) {
    try {
      const snap=await getDoc(doc(db,"competitions",edit.dataset.contestEdit));
      if(!snap.exists()) return;
      const c=snap.data();
      $("#competition-edit-id").value=edit.dataset.contestEdit;
      $("#competition-title").value=c.title||"";
      $("#competition-mode").value=c.mode||"individual";
      $("#competition-duration").value=c.durationHours||2;
      $("#competition-start").value=c.startAtMs?new Date(c.startAtMs).toISOString().slice(0,16):"";
      $("#competition-start-wrap").classList.toggle("hidden",c.mode!=="unified");
      $("#competition-form-mode").textContent="編輯競賽設定";
      $("#competition-save-draft").textContent="儲存為草稿";
      $("#competition-publish").textContent=c.published===true?"儲存並維持發布":"儲存並發布";
      $("#competition-error").textContent="正在編輯："+(c.title||"未命名競賽");
      $("#competition-form").scrollIntoView({behavior:"smooth",block:"center"});
    } catch(error) { alert("讀取競賽失敗："+(error.message||"")); }
  }
  if ((publish||unpublish) && isAdmin) {
    const id=(publish||unpublish).dataset.contestPublish||(publish||unpublish).dataset.contestUnpublish;
    try { await updateDoc(doc(db,"competitions",id),{published:!!publish,updatedAt:serverTimestamp()}); await loadCompetitions(); }
    catch(error) { alert("更新發布狀態失敗："+(error.message||"")); }
  }
  if (addQuestion && isAdmin) {
    $("#contest-question-competition-id").value=addQuestion.dataset.contestAddQuestion;
    $("#contest-question-form").reset();
    $("#contest-question-error").textContent="";
    $("#contest-question-dialog").showModal();
  }
  if (addTime && isAdmin) {
    const minutes=Number(prompt("要延長幾分鐘？", "30"));
    if (!Number.isFinite(minutes)||minutes<=0||minutes>1440) return;
    try {
      const ref=doc(db,"competitions",addTime.dataset.contestAddTime);
      const snap=await getDoc(ref); if(!snap.exists()) return;
      await updateDoc(ref,{extraMinutes:Number(snap.data().extraMinutes||0)+minutes,updatedAt:serverTimestamp()});
      await loadCompetitions();
    } catch(error) { alert("延長時間失敗："+(error.message||"")); }
  }
  if (end && isAdmin) {
    if (!confirm("確定立即結束這場競賽？學生將看到競賽已結束。")) return;
    try { await updateDoc(doc(db,"competitions",end.dataset.contestEnd),{ended:true,endedAt:serverTimestamp(),updatedAt:serverTimestamp()}); await loadCompetitions(); }
    catch(error) { alert("結束競賽失敗："+(error.message||"")); }
  }
});
$("#contest-question-form").addEventListener("submit",async event=>{
  event.preventDefault(); if(!isAdmin) return;
  const competitionId=$("#contest-question-competition-id").value;
  const data={title:$("#contest-question-title").value.trim(),difficulty:$("#contest-question-difficulty").value,points:Number($("#contest-question-points").value||100),description:$("#contest-question-description").value.trim(),sampleInput:$("#contest-question-input").value,sampleOutput:$("#contest-question-output").value,createdAt:serverTimestamp(),createdBy:currentUser.uid};
  try {
    await addDoc(collection(db,"competitions",competitionId,"contestQuestions"),data);
    $("#contest-question-error").textContent="本場競賽題目已新增。";
    $("#contest-question-form").reset(); $("#contest-question-dialog").close(); await loadCompetitions();
  } catch(error) { errorText($("#contest-question-error"),error); }
});

async function loadSubmissions() {
  if (!currentUser) return;
  const target = $("#submission-list");
  target.innerHTML = '<div class="empty-state">正在載入作答紀錄…</div>';
  try {
    const snap = await getDocs(query(collection(db, "submissions"), where("userId", "==", currentUser.uid)));
    const rows = snap.docs.map(d => ({id:d.id, ...d.data()})).sort((a,b) => (b.createdAt?.seconds || 0) - (a.createdAt?.seconds || 0));
    target.innerHTML = rows.map(row => { const label = row.verdict === "practice_passed" ? "練習測資通過" : row.verdict === "sample_passed" ? "公開範例通過" : row.verdict === "runtime_error" ? "執行錯誤" : "未通過"; return '<article class="submission-row"><div><strong>' + esc(row.questionTitle || "題目") + '</strong><small>' + dateText(row.createdAt) + ' · Python 3 · ' + Number(row.executionMs || 0) + ' ms</small></div><span class="submission-verdict ' + (row.passed ? 'passed' : 'failed') + '">' + label + '</span></article>'; }).join("") || '<div class="empty-state">目前還沒有提交紀錄，去題庫完成第一題吧！</div>';
  } catch (e) { errorText(target, e); }
}


const testsDialog = $("#tests-dialog");
async function openTestsManager(questionId) {
  if (!isAdmin) return;
  $("#test-question-id").value = questionId;
  $("#edit-test-id").value = "";
  $("#test-form").reset();
  $("#test-hidden").checked = true;
  $("#test-points").value = 10;
  $("#tests-dialog-title").textContent = "測資管理｜" + (questions.find(q => q.id === questionId)?.title || "");
  $("#test-form-error").textContent = "";
  await refreshPrivateTests(questionId);
  testsDialog.showModal();
}
async function refreshPrivateTests(questionId) {
  const target = $("#private-test-list");
  target.innerHTML = '<div class="empty-state">正在載入測資…</div>';
  try {
    const snap = await getDocs(collection(db, "questions", questionId, "privateTests"));
    const rows = snap.docs.map(d => ({id:d.id,...d.data()}));
    target.innerHTML = '<h3>現有測資（取消勾選「隱藏測資」即可開放學生練習）</h3>' + (rows.map(t =>
      '<article class="private-test-row"><div><strong>' + esc(t.label || "未命名測資") + '</strong><small>' + Number(t.points || 0) + ' 分 · ' + (t.hidden === false ? '公開' : '隱藏') + '</small></div><div class="admin-row-actions"><button class="small-button" data-edit-test="' + esc(t.id) + '" type="button">編輯</button><button class="small-button danger-button" data-delete-test="' + esc(t.id) + '" type="button">刪除</button></div></article>'
    ).join("") || '<p class="muted">尚未建立測資。</p>');
  } catch(e) { errorText(target,e); }
}
$("#test-form").addEventListener("submit", async event => {
  event.preventDefault();
  if (!isAdmin) return;
  const questionId = $("#test-question-id").value;
  const testId = $("#edit-test-id").value;
  const data = {
    label: $("#test-label").value.trim(),
    input: $("#test-input").value,
    expectedOutput: $("#test-output").value,
    points: Number($("#test-points").value),
    hidden: $("#test-hidden").checked,
    updatedAt: serverTimestamp()
  };
  $("#save-test").disabled = true;
  $("#test-form-error").textContent = "正在儲存…";
  try {
    if (testId) await updateDoc(doc(db,"questions",questionId,"privateTests",testId),data);
    else await addDoc(collection(db,"questions",questionId,"privateTests"),{...data,createdAt:serverTimestamp()});
    $("#test-form").reset();
    $("#edit-test-id").value = "";
    $("#test-hidden").checked = true;
    $("#test-points").value = 10;
    $("#test-form-error").textContent = "測資已儲存。";
    await refreshPrivateTests(questionId);
  } catch(e) { errorText($("#test-form-error"),e); }
  finally { $("#save-test").disabled = false; }
});
$("#private-test-list").addEventListener("click", async event => {
  const questionId = $("#test-question-id").value;
  const edit = event.target.closest("[data-edit-test]");
  const remove = event.target.closest("[data-delete-test]");
  if (edit) {
    try {
      const snap = await getDoc(doc(db,"questions",questionId,"privateTests",edit.dataset.editTest));
      if (!snap.exists()) return;
      const t = snap.data();
      $("#edit-test-id").value = edit.dataset.editTest;
      $("#test-label").value = t.label || "";
      $("#test-input").value = t.input || "";
      $("#test-output").value = t.expectedOutput || "";
      $("#test-points").value = Number(t.points || 0);
      $("#test-hidden").checked = t.hidden !== false;
      $("#test-form-error").textContent = "正在編輯測資。";
    } catch(e) { errorText($("#test-form-error"),e); }
  }
  if (remove && confirm("確定刪除這組測資？")) {
    try {
      await deleteDoc(doc(db,"questions",questionId,"privateTests",remove.dataset.deleteTest));
      await refreshPrivateTests(questionId);
    } catch(e) { errorText($("#test-form-error"),e); }
  }
});
$("#close-tests-dialog").addEventListener("click", () => testsDialog.close());
$("#cancel-test").addEventListener("click", () => testsDialog.close());
