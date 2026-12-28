// 다른 사이트가 관리자 화면을 몰래 끼워 넣지 못하게 합니다.
if (window.top !== window) {
  document.documentElement.replaceChildren();
  throw new Error("허용되지 않는 화면입니다.");
}
/* 관리자 페이지: 책, 댓글, 회원, 설정. 권한은 서버가 요청마다 다시 확인합니다 */
{
  const { $, esc } = BD;
  const KEY = "baekdok_admin";          // 창을 닫으면 사라지는 저장소에 보관
  let token = "", data = null, tab = "books", editing = "";
  try { token = sessionStorage.getItem(KEY) || ""; } catch {}
  if (Number(token.split(".")[1]) < Date.now()) token = "";     // 3시간이 지난 로그인은 서버에 묻지 않고 버립니다

  const call = async (action, more = {}) => {
    const used = token;
    try { return await BD.write(action, { token, ...more }); }
    catch (err) { if (err.code === "login" && used === token) leave(err.message); throw err; }   // 늦게 온 예전 응답이 새 로그인을 풀지 않게
  };
  function leave(message = "") {
    token = ""; data = null;
    try { sessionStorage.removeItem(KEY); } catch {}
    document.querySelectorAll("dialog[open]").forEach(d => d.close());
    $("gate").hidden = false;
    $("panel").hidden = $("tabs").hidden = $("logout").hidden = true;
    $("loginMsg").textContent = message;
    $("password").focus();
  }

  function showPassword(on) {
    $("password").type = on ? "text" : "password";
    if (!$("showPw")) return;
    $("showPw").textContent = on ? "비밀번호 가리기" : "비밀번호 보기";
    $("showPw").setAttribute("aria-pressed", on);
  }
  if ($("showPw")) $("showPw").onclick = () => showPassword($("password").type === "password");

  // 휴대폰에서 연결이 잠깐 끊겨도 들어갈 수 있게 한 번만 더 시도합니다. 비밀번호가 틀렸을 때는 다시 보내지 않습니다
  async function signIn(password) {
    try { return await BD.write("adminLogin", { password }); }
    catch (err) {
      if (err.code !== "network") throw err;
      $("loginMsg").textContent = "연결이 늦어 다시 시도하고 있습니다.";
      await new Promise(r => setTimeout(r, 1000));
      return BD.write("adminLogin", { password });
    }
  }

  $("loginForm").addEventListener("submit", async e => {
    e.preventDefault();
    if ($("loginBtn").disabled) return;
    showPassword(false);
    $("loginBtn").disabled = true;
    $("loginMsg").textContent = "확인하고 있습니다.";
    try {
      const res = await signIn($("password").value);
      token = res.token;
      try { sessionStorage.setItem(KEY, token); } catch {}
      $("password").value = "";
      await load(res.data);
    } catch (err) { $("loginMsg").textContent = err.message; }
    finally { $("loginBtn").disabled = false; }
  });

  async function load(given) {
    $("reload").disabled = true;
    try {
      data = given || await call("adminData");
      $("gate").hidden = true;
      $("loginMsg").textContent = "";
      $("panel").hidden = $("tabs").hidden = $("logout").hidden = false;
      fillSettings();
      render();
    } finally { $("reload").disabled = false; }
  }

  /* ---------- 목록 ---------- */
  const title = id => (data.books.find(b => b.id === id) || { title: "지워진 책" }).title;
  const act = (op, id, label) => `<button type="button" class="link" data-op="${op}" data-id="${esc(id)}">${label}</button>`;
  const VIEW = {
    books: {
      name: "책", items: () => data.books.slice().reverse(), text: b => `${b.title} ${b.nickname} ${b.cohort} ${b.category} ${b.description}`,
      row: b => `<div class="item${b.hidden ? " off" : ""}"><div><b>${esc(b.title)}</b>${b.hidden ? "<em>숨김</em>" : ""}
        <small>${esc(b.cohort)} ${esc(b.nickname)} · ${esc(b.category)} · ${esc(b.createdAt)} · 좋아요 ${b.likes}</small><p>${esc(b.description)}</p></div>
        <div class="ops">${act("edit", b.id, "고치기")}${act(b.hidden ? "show" : "hide", b.id, b.hidden ? "다시 보이기" : "숨기기")}${act("delete", b.id, "지우기")}</div></div>`
    },
    comments: {
      name: "댓글", items: () => data.comments.slice().reverse(), text: c => `${c.text} ${c.nick} ${title(c.bookId)}`,
      row: c => `<div class="item${c.hidden ? " off" : ""}"><div><b>${esc(c.nick)}</b>${c.hidden ? "<em>숨김</em>" : ""}
        <small>『${esc(title(c.bookId))}』 · ${esc(c.date)}</small><p>${esc(c.text)}</p></div>
        <div class="ops">${act(c.hidden ? "show" : "hide", c.id, c.hidden ? "다시 보이기" : "숨기기")}${act("delete", c.id, "지우기")}</div></div>`
    },
    members: {
      name: "회원", items: () => data.members.slice().reverse(), text: m => `${m.nick} ${m.cohort}`,
      row: m => `<div class="item${m.stopped ? " off" : ""}"><div><b>${esc(m.nick)}</b>${m.stopped ? "<em>정지</em>" : ""}
        <small>${esc(m.cohort)} · ${esc(m.joined)} 가입 · 추천 ${data.books.filter(b => b.by === m.id).length}권 · 댓글 ${data.comments.filter(c => c.by === m.id).length}개</small></div>
        <div class="ops">${act("edit", m.id, "고치기")}${act("resetPin", m.id, "새 핀번호")}${act(m.stopped ? "resume" : "stop", m.id, m.stopped ? "정지 풀기" : "이용 정지")}${act("delete", m.id, "탈퇴시키기")}</div></div>`
    }
  };

  function render() {
    document.querySelectorAll("[data-tab]").forEach(b => b.setAttribute("aria-current", b.dataset.tab === tab ? "page" : "false"));
    const v = VIEW[tab];
    $("rows").hidden = $("panelTools").hidden = !v;
    $("settings").hidden = !!v;
    if (!v) { $("panelTitle").textContent = "설정"; $("panelNote").textContent = "저장하면 웹페이지를 새로고침한 사람부터 바뀐 내용이 보입니다."; return; }
    const all = v.items(), q = $("find").value.trim().toLowerCase();
    const list = all.filter(x => !q || v.text(x).toLowerCase().includes(q));
    const off = all.filter(x => x.hidden || x.stopped).length;
    $("panelTitle").textContent = v.name;
    $("panelNote").textContent = `모두 ${all.length}${{ books: "권", comments: "개", members: "명" }[tab]}${off ? `, ${tab === "members" ? "정지" : "숨김"} ${off}` : ""}`;
    $("rows").innerHTML = list.map(v.row).join("") || `<p class="none">${q ? "찾는 내용이 없습니다." : `아직 ${tab === "members" ? "가입한 회원이" : v.name + "이"} 없습니다.`}</p>`;
  }

  const ASK = {
    books: { delete: b => `『${b.title}』과(와) 달린 댓글을 모두 지울까요? 되돌릴 수 없습니다. 잠시 감추려면 '숨기기'를 쓰세요.` },
    comments: { delete: () => "이 댓글을 지울까요? 되돌릴 수 없습니다." },
    members: {
      delete: m => `${m.nick} 님을 탈퇴시킬까요? 되돌릴 수 없습니다. 추천한 책과 댓글은 남습니다.`,
      resetPin: m => `${m.nick} 님의 핀번호를 새로 만들까요? 지금 핀번호로는 더 이상 로그인할 수 없습니다.`
    }
  };
  $("rows").onclick = async e => {
    const btn = e.target.closest("[data-op]");
    if (!btn) return;
    const { op, id } = btn.dataset, kind = tab, x = data[kind].find(i => i.id === id);
    if (op === "edit") return kind === "members" ? openPerson(x) : openEdit(x);
    const ask = ASK[kind][op];
    if (ask && !confirm(ask(x))) return;
    btn.disabled = true;
    try {
      const res = await call({ books: "adminBook", comments: "adminComment", members: "adminMember" }[kind], { op, id });
      if (op === "delete") {
        data[kind] = data[kind].filter(i => i !== x);
        if (kind === "books") data.comments = data.comments.filter(c => c.bookId !== id);
      } else if (op === "hide" || op === "show") x.hidden = op === "hide";
      else if (op === "stop" || op === "resume") x.stopped = op === "stop";
      render();
      if (op === "resetPin") alert(`${x.nick} 님의 새 핀번호는 ${res.pin} 입니다.\n이 창을 닫으면 다시 볼 수 없으니 지금 본인에게 알려 주세요.\n로그인한 뒤 핀번호를 바꾸라고 안내해 주세요.`);
      else BD.toast("반영했습니다.");
    } catch (err) { btn.disabled = false; BD.toast(err.message); }
  };

  /* ---------- 책 고치기 ---------- */
  function openEdit(b) {
    editing = b.id;
    $("eCat").replaceChildren(...BD.CAT_NAMES.map(c => new Option(c, c)));
    $("eTitle").value = b.title; $("eCat").value = BD.toBook(b).cat; $("eUrl").value = b.bookUrl; $("eDesc").value = b.description;
    $("edit").showModal();
  }
  $("editForm").addEventListener("submit", async e => {
    e.preventDefault();
    const change = { title: $("eTitle").value.trim(), category: $("eCat").value, bookUrl: $("eUrl").value.trim(), description: $("eDesc").value.trim() };
    $("eSave").disabled = true;
    try {
      await call("adminBook", { op: "save", id: editing, ...change });
      Object.assign(data.books.find(b => b.id === editing), change);
      $("edit").close();
      render();
      BD.toast("고쳤습니다.");
    } catch (err) { BD.toast(err.message); }
    finally { $("eSave").disabled = false; }
  });
  for (const id of ["edit", "person"]) $(id).addEventListener("click", e => { if (e.target === $(id) || "close" in e.target.dataset) $(id).close(); });

  /* ---------- 회원 고치기 ---------- */
  function openPerson(m) {
    editing = m.id;
    $("pNick").value = m.nick; $("pCohort").value = m.cohort;
    $("person").showModal();
  }
  $("personForm").addEventListener("submit", async e => {
    e.preventDefault();
    const change = { nick: $("pNick").value.trim(), cohort: $("pCohort").value.trim() }, id = editing;
    $("pSave").disabled = true;
    try {
      await call("adminMember", { op: "save", id, ...change });
      Object.assign(data.members.find(m => m.id === id), change);
      data.books.forEach(b => { if (b.by === id) Object.assign(b, { nickname: change.nick, cohort: change.cohort }); });
      data.comments.forEach(c => { if (c.by === id) c.nick = change.nick; });
      $("person").close();
      render();
      BD.toast("고쳤습니다.");
    } catch (err) { BD.toast(err.message); }
    finally { $("pSave").disabled = false; }
  });

  /* ---------- 설정 ---------- */
  const GUIDES = { common: ["모든 자료에 붙는 지침", COMMON_GUIDE], ...Object.fromEntries(Object.entries(KINDS).map(([k, v]) => [k, [v.name, v.guide]])) };
  $("guides").innerHTML = Object.entries(GUIDES).map(([k, [name, guide]]) => `<div class="f"><label for="guide_${k}">${name}</label><textarea id="guide_${k}" rows="4" maxlength="${k === "common" ? 1500 : 800}" placeholder="${esc(guide)}"></textarea></div>`).join("");
  const MORE = { slogan: "slogan_", intro: "intro_", cohortFrom: "cohortFrom", cohortTo: "cohortTo", categories: "categories", ...Object.fromEntries(Object.keys(GUIDES).map(k => ["guide_" + k, "guide_" + k])) };
  $("cohortFrom").placeholder = SITE.cohortFrom; $("cohortTo").placeholder = SITE.cohortTo;
  const firstCats = SITE.categories.map(c => `${c.name}: ${c.words.join(", ")}`).join("\n");
  $("categories").placeholder = firstCats;
  const newServer = () => BD.demo || "slogan" in data.settings;     // 서버 코드가 예전 것이면 새 설정은 저장되지 않습니다
  function fillSettings() {
    BD.useCats(data.settings.categories);
    for (const [k, id] of Object.entries(MORE)) $(id).value = data.settings[k] || "";
    if (!data.settings.categories) $("categories").value = firstCats;
    const s = data.settings, titles = [...new Set(data.books.filter(b => !b.hidden).map(b => b.title))];
    $("notice_").value = s.notice;
    $("joinCode").value = s.joinCode;
    $("todayBook").innerHTML = '<option value="">날마다 저절로 바뀜</option>' + titles.map(t => `<option value="${esc(t)}">${esc(t)}</option>`).join("");
    $("todayBook").value = titles.includes(s.todayBook) ? s.todayBook : "";
  }
  $("settings").addEventListener("submit", async e => {
    e.preventDefault();
    const s = { notice: $("notice_").value.trim(), todayBook: $("todayBook").value, joinCode: $("joinCode").value.trim() };
    for (const [k, id] of Object.entries(MORE)) s[k] = $(id).value.trim();
    if (s.categories === firstCats) s.categories = "";
    const from = +s.cohortFrom || SITE.cohortFrom, to = +s.cohortTo || SITE.cohortTo;
    if (from > to || to - from >= 100) return BD.toast("첫 기수와 마지막 기수를 확인해 주세요. 100개까지 넣을 수 있습니다.");
    if (s.slogan.split("\n").some(l => l.trim().length > 7) || s.slogan.split("\n").length > 4) return BD.toast("표어는 한 줄에 7자까지, 네 줄까지 적어 주세요.");
    if (!newServer() && Object.keys(MORE).some(k => s[k] !== (data.settings[k] || ""))) return BD.toast("표어, 기수, 주제, 지침은 구글 서버를 새 버전으로 배포한 뒤에 바꿀 수 있습니다.");
    $("saveSettings").disabled = true;
    try { await call("adminSettings", s); data.settings = s; BD.useCats(s.categories); dirty = false; BD.toast("설정을 저장했습니다."); }
    catch (err) { BD.toast(err.message); }
    finally { $("saveSettings").disabled = false; }
  });

  $("tabs").onclick = e => { if (e.target.dataset.tab) { tab = e.target.dataset.tab; $("find").value = ""; render(); } };
  // 저장하지 않은 설정이 있으면 창을 닫을 때 알려 줍니다
  let dirty = false;
  $("settings").addEventListener("input", () => { dirty = true; });
  window.addEventListener("beforeunload", e => { if (dirty) e.preventDefault(); });
  $("find").oninput = render;
  $("reload").onclick = () => load().then(() => { dirty = false; }).then(() => BD.toast("새로 불러왔습니다."), err => BD.toast(err.message));
  $("logout").onclick = () => leave("로그아웃했습니다.");

  if (token) {
    const first = token;
    $("loginMsg").textContent = "로그인한 화면을 불러오고 있습니다.";
    load().catch(err => { if (token === first) $("loginMsg").textContent = err.message; });
  }
}
