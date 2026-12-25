/* 관리자 페이지: 책, 댓글, 회원, 설정. 권한은 서버가 요청마다 다시 확인합니다 */
{
  const { $, esc } = BD;
  const KEY = "baekdok_admin";          // 창을 닫으면 사라지는 저장소에 보관
  let token = "", data = null, tab = "books", editing = "";
  try { token = sessionStorage.getItem(KEY) || ""; } catch {}

  const call = async (action, more = {}) => {
    try { return await BD.write(action, { token, ...more }); }
    catch (err) { if (err.code === "login") leave(err.message); throw err; }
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

  $("loginForm").addEventListener("submit", async e => {
    e.preventDefault();
    $("loginBtn").disabled = true;
    $("loginMsg").textContent = "확인하고 있습니다.";
    try {
      token = (await BD.write("adminLogin", { password: $("password").value })).token;
      try { sessionStorage.setItem(KEY, token); } catch {}
      $("password").value = "";
      await load();
    } catch (err) { $("loginMsg").textContent = err.message; }
    finally { $("loginBtn").disabled = false; }
  });

  async function load() {
    $("reload").disabled = true;
    try {
      data = await call("adminData");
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
        <div class="ops">${act("resetPin", m.id, "새 핀번호")}${act(m.stopped ? "resume" : "stop", m.id, m.stopped ? "정지 풀기" : "이용 정지")}${act("delete", m.id, "탈퇴시키기")}</div></div>`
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
    if (op === "edit") return openEdit(x);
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
  BD.CAT_NAMES.forEach(c => $("eCat").add(new Option(c, c)));
  function openEdit(b) {
    editing = b.id;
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
  $("edit").addEventListener("click", e => { if (e.target === $("edit") || "close" in e.target.dataset) $("edit").close(); });

  /* ---------- 설정 ---------- */
  function fillSettings() {
    const s = data.settings, titles = [...new Set(data.books.filter(b => !b.hidden).map(b => b.title))];
    $("notice_").value = s.notice;
    $("joinCode").value = s.joinCode;
    $("todayBook").innerHTML = '<option value="">날마다 저절로 바뀜</option>' + titles.map(t => `<option value="${esc(t)}">${esc(t)}</option>`).join("");
    $("todayBook").value = titles.includes(s.todayBook) ? s.todayBook : "";
  }
  $("settings").addEventListener("submit", async e => {
    e.preventDefault();
    const s = { notice: $("notice_").value.trim(), todayBook: $("todayBook").value, joinCode: $("joinCode").value.trim() };
    $("saveSettings").disabled = true;
    try { await call("adminSettings", s); data.settings = s; BD.toast("설정을 저장했습니다."); }
    catch (err) { BD.toast(err.message); }
    finally { $("saveSettings").disabled = false; }
  });

  $("tabs").onclick = e => { if (e.target.dataset.tab) { tab = e.target.dataset.tab; $("find").value = ""; fillSettings(); render(); } };
  $("find").oninput = render;
  $("reload").onclick = () => load().then(() => BD.toast("새로 불러왔습니다."), err => BD.toast(err.message));
  $("logout").onclick = () => leave("로그아웃했습니다.");

  if (token) load().catch(err => { $("loginMsg").textContent = err.message; });
}
