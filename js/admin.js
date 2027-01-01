// 다른 사이트가 관리자 화면을 몰래 끼워 넣지 못하게 합니다.
if (window.top !== window) {
  document.documentElement.replaceChildren();
  throw new Error("허용되지 않는 화면입니다.");
}
/* 관리자 페이지: 현황, 회원, 책, 댓글, 설정, 점검과 백업. 권한은 서버가 요청마다 다시 확인합니다 */
{
  const { $, esc } = BD;
  const KEY = "baekdok_admin";          // 창을 닫으면 사라지는 저장소에 보관
  let token = "", data = null, tab = "home", editing = "";
  const picked = new Set(), want = {};       // 표에서 고른 것, 거르기
  try { token = sessionStorage.getItem(KEY) || ""; } catch {}
  if (Number(token.split(".")[1]) < Date.now()) token = "";     // 3시간이 지난 로그인은 서버에 묻지 않고 버립니다

  const call = async (action, more = {}) => {
    const used = token;
    try { return await BD.write(action, { token, ...more }); }
    catch (err) { if (err.code === "login" && used === token) leave(err.message); throw err; }   // 늦게 온 예전 응답이 새 로그인을 풀지 않게
  };
  function leave(message = "") {
    token = ""; data = null; picked.clear();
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

  /* ---------- 표 ---------- */
  const bookOf = id => data.books.find(b => b.id === id), title = id => (bookOf(id) || { title: "지워진 책" }).title;
  const count = (kind, id) => data[kind].filter(x => x.by === id).length;
  const same = s => String(s).replace(/\s+/g, "").toLowerCase();
  const twins = b => data.books.some(x => x !== b && same(x.title) === same(b.title));
  const gens = () => [...new Set(data.members.map(m => m.cohort))].sort((a, b) => a.localeCompare(b, "ko", { numeric: true }));
  const flag = (on, text) => on ? `<em>${text}</em>` : "";
  const name = (id, text) => `<button type="button" class="link" data-edit="${esc(id)}">${esc(text)}</button>`;
  const VIEW = {
    members: {
      name: "회원", unit: "명", heads: ["닉네임", "기수", "가입일", "추천", "댓글"], text: m => `${m.nick} ${m.cohort}`,
      cells: m => [name(m.id, m.nick) + flag(m.stopped, "정지"), esc(m.cohort), esc(m.joined), count("books", m.id) + "권", count("comments", m.id) + "개"],
      filters: () => ({ cohort: ["모든 기수", ...gens().map(g => [g, g])], state: ["모든 상태", ["on", "이용 중"], ["off", "정지"], ["idle", "추천과 댓글 없음"]] }),
      match: (m, f) => (!f.cohort || m.cohort === f.cohort) && (!f.state || { on: !m.stopped, off: m.stopped, idle: !count("books", m.id) && !count("comments", m.id) }[f.state]),
      bulk: [["기수·닉네임 고치기", null, editMembers], ["새 핀번호", null, newPins], ["이용 정지", m => !m.stopped, l => many("이용 정지", "members", l, "stop")], ["정지 풀기", m => m.stopped, l => many("정지 풀기", "members", l, "resume")],
        ["탈퇴", null, async l => await askWord(`${l.length}명을 탈퇴시킬까요?`, `${names(l, m => m.nick)}의 계정을 지웁니다. 추천한 책과 댓글은 남습니다. 되돌릴 수 없습니다.`, "탈퇴") && many("탈퇴", "members", l, "delete")]]
    },
    books: {
      name: "책", unit: "권", heads: ["책", "추천한 사람", "주제", "등록일", "반응"], text: b => `${b.title} ${b.nickname} ${b.cohort} ${b.category} ${b.description}`,
      cells: b => [name(b.id, b.title) + flag(b.hidden, "숨김") + flag(!b.bookUrl, "링크 없음"), esc(`${b.cohort} ${b.nickname}`), esc(b.category), esc(b.createdAt), `♥ ${b.likes} · 댓글 ${data.comments.filter(c => c.bookId === b.id).length}`],
      filters: () => ({ cat: ["모든 주제", ...BD.CAT_NAMES.map(c => [c, c])], state: ["모든 상태", ["on", "보임"], ["off", "숨김"], ["link", "링크 없음"], ["why", "추천 이유 없음"], ["twin", "제목이 같은 책"]] }),
      match: (b, f) => (!f.cat || BD.toBook(b).cat === f.cat) && (!f.state || { on: !b.hidden, off: b.hidden, link: !b.bookUrl, why: !b.description, twin: twins(b) }[f.state]),
      bulk: [["주제 바꾸기", null, newCategory], ["숨기기", b => !b.hidden, l => many("숨기기", "books", l, "hide")], ["다시 보이기", b => b.hidden, l => many("다시 보이기", "books", l, "show")],
        ["지우기", null, async l => await askWord(`책 ${l.length}권을 지울까요?`, `${names(l, b => b.title)}과 달린 댓글을 모두 지웁니다. 되돌릴 수 없습니다. 잠시 감추려면 ‘숨기기’를 쓰세요.`, "지우기") && many("책 지우기", "books", l, "delete")]]
    },
    comments: {
      name: "댓글", unit: "개", heads: ["내용", "쓴 사람", "책", "날짜"], text: c => `${c.text} ${c.nick} ${title(c.bookId)}`,
      cells: c => [esc(c.text) + flag(c.hidden, "숨김"), esc(c.nick), esc(title(c.bookId)), esc(c.date)],
      filters: () => ({ state: ["모든 상태", ["on", "보임"], ["off", "숨김"]] }),
      match: (c, f) => !f.state || (f.state === "off") === c.hidden,
      bulk: [["숨기기", c => !c.hidden, l => many("숨기기", "comments", l, "hide")], ["다시 보이기", c => c.hidden, l => many("다시 보이기", "comments", l, "show")],
        ["지우기", null, async l => await askWord(`댓글 ${l.length}개를 지울까요?`, "되돌릴 수 없습니다. 잠시 감추려면 ‘숨기기’를 쓰세요.", "지우기") && many("댓글 지우기", "comments", l, "delete")]]
    }
  };
  const names = (list, of) => list.slice(0, 6).map(of).join(", ") + (list.length > 6 ? ` 외 ${list.length - 6}건` : "");
  let shown = [], last = -1;

  const NOTE = { home: "오늘 살펴볼 것과 자주 하는 일입니다.", settings: "저장하면 웹페이지를 새로고침한 사람부터 바뀐 내용이 보입니다.", check: "사이트가 잘 돌아가는지 보고, 자료를 파일로 내려받습니다." };
  function render() {
    document.querySelectorAll("[data-tab]").forEach(b => b.setAttribute("aria-current", b.dataset.tab === tab ? "page" : "false"));
    const v = VIEW[tab];
    $("lists").hidden = !v; $("home").hidden = tab !== "home"; $("settings").hidden = tab !== "settings"; $("check").hidden = tab !== "check";
    $("panelTitle").textContent = v ? v.name : { home: "현황", settings: "설정", check: "점검과 백업" }[tab];
    $("panelNote").textContent = NOTE[tab] || "";
    if (tab === "home") return renderHome();
    if (tab === "check") return renderCheck();
    if (!v) return;
    $("addMember").hidden = tab !== "members";
    $("filters").innerHTML = Object.entries(v.filters()).map(([k, [all, ...list]]) => `<select data-want="${k}" aria-label="${all}"><option value="">${all}</option>${list.map(([id, t]) => `<option value="${esc(id)}"${want[k] === id ? " selected" : ""}>${esc(t)}</option>`).join("")}</select>`).join("");
    renderRows();
  }
  function renderRows() {
    const v = VIEW[tab], all = data[tab].slice().reverse(), q = $("find").value.trim().toLowerCase();
    shown = all.filter(x => (!q || v.text(x).toLowerCase().includes(q)) && v.match(x, want));
    last = -1;
    const off = all.filter(x => x.hidden || x.stopped).length;
    $("panelNote").textContent = `모두 ${all.length}${v.unit}${off ? `, ${tab === "members" ? "정지" : "숨김"} ${off}` : ""}${shown.length < all.length ? `, 지금 보이는 것 ${shown.length}` : ""}. 왼쪽 칸에서 여러 개를 고르면 한꺼번에 처리할 수 있습니다.`;
    $("rows").innerHTML = shown.length ? `<table class="grid ${tab}"><thead><tr><th><input type="checkbox" data-all aria-label="보이는 것 모두 고르기"></th>${v.heads.map(t => `<th>${t}</th>`).join("")}</tr></thead><tbody>${shown.map((x, i) =>
      `<tr class="${x.hidden || x.stopped ? "off" : ""}"><td><input type="checkbox" data-pick="${i}"${picked.has(x.id) ? " checked" : ""} aria-label="${esc(x.nick || x.title)} 고르기"></td>${v.cells(x).map(t => `<td>${t}</td>`).join("")}</tr>`).join("")}</tbody></table>`
      : `<p class="none">${q || Object.values(want).some(Boolean) ? "조건에 맞는 것이 없습니다." : `아직 ${tab === "members" ? "가입한 회원이" : tab === "books" ? "추천한 책이" : "댓글이"} 없습니다.`}</p>`;
    renderBulk();
  }
  function renderBulk() {
    const v = VIEW[tab], list = data[tab].filter(x => picked.has(x.id)), away = list.filter(x => !shown.includes(x)).length;
    $("bulk").hidden = !list.length;
    $("bulk").innerHTML = `<b>${list.length}${v.unit} 고름${away ? `<small>지금 안 보이는 ${away}${v.unit} 포함</small>` : ""}</b>` + v.bulk.map(([t, can], i) => { const n = can ? list.filter(can).length : list.length; return n ? `<button type="button" class="btn line" data-bulk="${i}">${t}${n < list.length ? ` ${n}${v.unit}` : ""}</button>` : ""; }).join("") + '<button type="button" class="link" data-clear>고른 것 풀기</button>';
    const all = $("rows").querySelector("[data-all]"), n = shown.filter(x => picked.has(x.id)).length;
    if (all) { all.checked = n > 0 && n === shown.length; all.indeterminate = n > 0 && n < shown.length; }
    $("rows").querySelectorAll("tbody tr").forEach(tr => tr.classList.toggle("on", tr.querySelector("input").checked));
  }
  const set = (x, on) => { if (on) picked.add(x.id); else picked.delete(x.id); };
  $("rows").onclick = e => {
    const d = e.target.dataset;
    if (d.edit) return tab === "members" ? openPerson(data.members.find(m => m.id === d.edit)) : openEdit(bookOf(d.edit));
    if ("all" in d) { shown.forEach(x => set(x, e.target.checked)); return renderRows(); }
    if (d.pick === undefined) return;
    const i = +d.pick, [from, to] = e.shiftKey && last >= 0 ? [Math.min(last, i), Math.max(last, i)] : [i, i];       // Shift를 누르면 사이까지 함께
    for (let k = from; k <= to; k++) { set(shown[k], e.target.checked); $("rows").querySelector(`[data-pick="${k}"]`).checked = e.target.checked; }
    last = i;
    renderBulk();
  };
  $("bulk").onclick = e => {
    const d = e.target.dataset, v = VIEW[tab];
    if ("clear" in d) { picked.clear(); return renderRows(); }
    if (!d.bulk) return;
    const [, can, work] = v.bulk[d.bulk], list = data[tab].filter(x => picked.has(x.id) && (!can || can(x)));
    work(list);
  };
  $("filters").onchange = e => { want[e.target.dataset.want] = e.target.value; renderRows(); };

  /* ---------- 창 ---------- */
  // 내용이 든 창을 띄우고, 닫히면 지웁니다
  function open(heading, body, wide) {
    const d = document.createElement("dialog");
    d.className = wide ? "wide" : "";
    d.innerHTML = `<button type="button" class="x" data-close aria-label="닫기">×</button><h2>${esc(heading)}</h2>${body}`;
    d.addEventListener("click", e => { if ("close" in e.target.dataset) d.close(); });
    d.addEventListener("close", () => d.remove());
    document.body.append(d);
    d.showModal();
    BD.headType();
    return d;
  }
  // 묻는 창. 되돌릴 수 없는 일은 낱말을 적어야 눌립니다
  const askWord = (heading, text, word) => ask(heading, text, word, true);
  function ask(heading, text, yes, strict) {
    return new Promise(done => {
      let ok = false;
      const d = open(heading, `<form><p>${esc(text)}</p>${strict ? `<div class="f"><label>계속하려면 ‘${yes}’라고 적어 주세요<input autocomplete="off"></label></div>` : ""}<div class="row"><button class="btn${strict ? " red" : ""}"${strict ? " disabled" : ""}>${yes}</button><button type="button" class="link" data-close>취소</button></div></form>`);
      if (strict) d.querySelector("input").oninput = e => { d.querySelector(".btn").disabled = e.target.value.trim() !== yes; };
      d.querySelector("form").onsubmit = e => { e.preventDefault(); ok = true; d.close(); };
      d.addEventListener("close", () => done(ok));
    });
  }

  /* ---------- 한꺼번에 처리 ---------- */
  const ONE = { books: "adminBook", comments: "adminComment", members: "adminMember" }, PACK = 10;
  const label = x => x.nick || x.title || x.text || "";
  // 처리한 결과를 화면의 자료에도 반영합니다
  function apply(kind, job, res) {
    const { op, id } = job, x = data[kind].find(i => i.id === id);
    if (op === "add") data.members.push(res.member);
    else if (!x) return;
    else if (op === "delete") { data[kind] = data[kind].filter(i => i !== x); picked.delete(id); if (kind === "books") data.comments = data.comments.filter(c => c.bookId !== id); }
    else if (op === "hide" || op === "show") x.hidden = op === "hide";
    else if (op === "stop" || op === "resume") x.stopped = op === "stop";
    else if (op === "category") x.category = job.category;
    else if (op === "save" && kind === "members") {
      Object.assign(x, { nick: job.nick, cohort: job.cohort });
      data.books.forEach(b => { if (b.by === id) Object.assign(b, { nickname: job.nick, cohort: job.cohort }); });
      data.comments.forEach(c => { if (c.by === id) c.nick = job.nick; });
    }
  }
  // 열 건씩 묶어 보냅니다. 서버가 예전 판이면 한 건씩 보냅니다
  async function send(heading, kind, jobs) {
    const d = open(heading, `<progress max="${jobs.length}" value="0"></progress><p role="status">준비하고 있습니다.</p><ul class="fails"></ul><div class="row"><button type="button" class="btn line">여기서 멈추기</button></div>`);
    const bar = d.querySelector("progress"), say = d.querySelector("p"), btn = d.querySelector(".btn"), hold = e => e.preventDefault();
    let stop = false, unsure = false;
    const done = [], failed = [], closed = new Promise(r => d.addEventListener("close", r));
    d.querySelector(".x").hidden = true;
    d.addEventListener("cancel", hold); window.addEventListener("beforeunload", hold);
    btn.onclick = () => { stop = true; btn.disabled = true; };
    const size = data.server >= 3 ? PACK : 1;
    for (let i = 0; i < jobs.length && !stop; i += size) {
      const part = jobs.slice(i, i + size);
      say.textContent = `${i + 1}~${i + part.length} / ${jobs.length} 처리하고 있습니다.`;
      try {
        let results;
        if (size > 1) results = (await call("adminBulk", { kind, list: part.map(({ name, ...job }) => job) })).results;
        else {
          const { name, ...job } = part[0];
          try { results = [{ ok: true, ...await call(ONE[kind], job.op === "category" ? { ...bookOf(job.id), ...job, op: "save" } : job) }]; }
          catch (err) { if (err.code === "login" || err.code === "network") throw err; results = [{ ok: false, message: err.message }]; }
        }
        results.forEach((r, k) => { if (r.ok) { apply(kind, part[k], r); done.push({ job: part[k], res: r }); } else failed.push({ job: part[k], why: r.message }); });
      } catch (err) {
        if (!data) return { done, failed };              // 로그인이 풀려 처음 화면으로 돌아감
        part.forEach(job => failed.push({ job, why: err.code === "network" ? "연결이 끊겨 결과를 알 수 없습니다. 목록에서 확인해 주세요." : err.message }));
        unsure = err.code === "network";
        break;
      }
      bar.value = i + part.length;
    }
    window.removeEventListener("beforeunload", hold); d.removeEventListener("cancel", hold);
    if (unsure) await load().catch(() => {});
    const left = jobs.length - done.length - failed.length;
    say.textContent = [`${done.length}건을 처리했습니다.`, failed.length && `${failed.length}건은 처리하지 못했습니다.`, left && `${left}건은 손대지 않았습니다.`].filter(Boolean).join(" ");
    d.querySelector(".fails").innerHTML = failed.map(f => `<li><b>${esc(f.job.name)}</b> ${esc(f.why)}</li>`).join("");
    btn.textContent = "확인"; btn.disabled = false; btn.onclick = () => d.close();
    if (!failed.length && !left) { d.close(); BD.toast(say.textContent); }
    await closed;
    if (data) render();
    return { done, failed };
  }
  const many = (heading, kind, list, op, more = {}) => send(heading, kind, list.map(x => ({ id: x.id, op, name: label(x), ...more })));

  async function newPins(list) {
    if (!await ask(`${list.length}명의 핀번호를 새로 만들까요?`, "지금 쓰는 핀번호로는 더 들어올 수 없습니다. 새 핀번호는 끝난 뒤 한 번만 보여 드리니 인쇄하거나 복사해 주세요. 잠긴 계정도 함께 풀립니다.", "새로 만들기")) return;
    const { done } = await many("새 핀번호", "members", list, "resetPin");
    if (done.length) pinSheet(done.map(({ job, res }) => ({ ...list.find(m => m.id === job.id), pin: res.pin })));
  }
  function newCategory(list) {
    const d = open(`${list.length}권의 주제 바꾸기`, `<form><div class="f"><label>새 주제<select>${BD.CAT_NAMES.map(c => `<option>${esc(c)}</option>`).join("")}</select></label></div><button class="btn">바꾸기</button></form>`);
    d.querySelector("form").onsubmit = e => { e.preventDefault(); const category = d.querySelector("select").value; d.close(); many("주제 바꾸기", "books", list, "category", { category }); };
  }
  // 핀번호 안내지. 번호는 이 창에만 보이고 어디에도 저장하지 않습니다
  function pinSheet(list) {
    const site = new URL("index.html", location.href).href.replace(/index\.html$/, "");
    const d = open(`새 핀번호 ${list.length}명`, `<p class="muted">본인에게만 알려 주세요. 이 창을 닫으면 다시 볼 수 없습니다.</p><div class="scroll tall"><table class="grid"><tbody>${list.map(m => `<tr><td>${esc(m.nick)}</td><td>${esc(m.cohort)}</td><td class="pin">${m.pin}</td></tr>`).join("")}</tbody></table></div>
      <div class="row"><button type="button" class="btn" data-print>안내지 인쇄</button><button type="button" class="btn line" data-copy>모두 복사</button><button type="button" class="link" data-close>닫기</button></div>`, true);
    d.querySelector("[data-copy]").onclick = async () => BD.toast(await BD.copy(list.map(m => `${m.cohort} ${m.nick} ${m.pin}`).join("\n")) ? "복사했습니다." : "복사하지 못했습니다. 안내지를 인쇄해 주세요.");
    d.querySelector("[data-print]").onclick = () => {
      const box = document.createElement("div");
      box.className = "print-area";
      box.innerHTML = list.map(m => `<div class="slip"><div><b>${esc(m.nick)}</b><small>${esc(m.cohort)}</small><strong>${m.pin}</strong><p>백독도서관에서 ‘로그인’을 누르고 닉네임과 이 번호를 적으세요. 들어간 뒤 닉네임을 눌러 번호를 바꿔 주세요.</p></div><div class="code"></div></div>`).join("");
      box.querySelectorAll(".code").forEach(el => el.append(BD.qrSvg(site)));
      document.body.append(box); document.body.classList.add("printing");
      window.addEventListener("afterprint", () => { document.body.classList.remove("printing"); box.remove(); }, { once: true });
      window.print();
    };
  }
  // 표로 한꺼번에 고치기: 엑셀에서 복사한 칸을 붙여넣을 수 있고, 바뀐 사람만 저장합니다
  function editMembers(list) {
    const d = open(`${list.length}명 한꺼번에 고치기`, `<p class="muted">칸을 바로 고치거나 엑셀에서 복사한 칸을 붙여넣으세요. 바뀐 칸에 색이 들어옵니다. 추천한 책과 댓글의 이름도 함께 바뀝니다.</p>
      <div class="row fill"><label for="fillAll">기수 모두 바꾸기</label><input id="fillAll" maxlength="20" placeholder="예: 60기"><button type="button" class="btn line" data-fill>채우기</button></div>
      <div class="scroll tall"><table class="grid cells"><thead><tr><th>닉네임</th><th>기수</th></tr></thead><tbody>${list.map(m => `<tr>${["nick", "cohort"].map(k => `<td><input maxlength="20" value="${esc(m[k])}" data-was="${esc(m[k])}" aria-label="${esc(m.nick)} ${k === "nick" ? "닉네임" : "기수"}"></td>`).join("")}</tr>`).join("")}</tbody></table></div>
      <p class="msg" role="alert"></p><div class="row"><button type="button" class="btn" data-save disabled>저장</button><button type="button" class="link" data-close>닫기</button></div>`, true);
    const rows = [...d.querySelectorAll("tbody tr")].map(tr => [...tr.querySelectorAll("input")]), save = d.querySelector("[data-save]");
    const changed = () => rows.map((r, i) => ({ r, m: list[i] })).filter(({ r }) => r.some(x => x.value.trim() !== x.dataset.was));
    const mark = () => { rows.flat().forEach(x => x.classList.toggle("changed", x.value.trim() !== x.dataset.was)); const n = changed().length; save.disabled = !n; save.textContent = n ? `${n}명 저장` : "저장"; };
    d.addEventListener("input", mark);
    d.addEventListener("paste", e => {
      const text = e.clipboardData.getData("text"), r0 = rows.findIndex(r => r.includes(e.target));
      if (r0 < 0 || !/[\t\n]/.test(text.trim())) return;
      e.preventDefault();
      const c0 = rows[r0].indexOf(e.target);
      text.replace(/\r/g, "").replace(/\n$/, "").split("\n").forEach((line, i) => line.split("\t").forEach((v, j) => { const x = (rows[r0 + i] || [])[c0 + j]; if (x) x.value = v.trim().slice(0, 20); }));
      mark();
    });
    d.querySelector("[data-fill]").onclick = () => { const v = d.querySelector("#fillAll").value.trim(); if (v) { rows.forEach(r => { r[1].value = v; }); mark(); } };
    save.onclick = () => {
      const jobs = changed().map(({ r, m }) => ({ id: m.id, op: "save", name: m.nick, nick: r[0].value.trim().replace(/\s+/g, " "), cohort: r[1].value.trim() }));
      const bad = jobs.find(j => !j.nick || !j.cohort);
      if (bad) { d.querySelector(".msg").textContent = `${bad.name} 님의 닉네임과 기수를 확인해 주세요.`; return; }
      d.close(); send("회원 정보 고치기", "members", jobs);
    };
  }
  // 회원 여러 명 넣기: 핀번호는 서버가 만들고 안내지로 나눠 줍니다
  $("addMember").onclick = () => {
    if (!(data.server >= 3)) return BD.toast("구글 서버를 새 판으로 배포한 뒤에 쓸 수 있습니다.");
    const d = open("회원 여러 명 넣기", `<form><p class="muted">한 줄에 한 명씩 닉네임을 적습니다. 기수가 서로 다르면 엑셀에서 닉네임과 기수 두 칸을 복사해 붙여넣으세요. 누구나 볼 수 있으니 실명은 쓰지 마세요.</p>
      <div class="f"><label>기수 (따로 적지 않은 사람에게 넣음)<input id="addGen" maxlength="20" placeholder="예: 60기"></label></div><div class="f"><label>닉네임<textarea rows="8" required></textarea></label></div><p class="msg" role="alert"></p><button class="btn">넣기</button></form>`);
    d.querySelector("form").onsubmit = async e => {
      e.preventDefault();
      const gen = d.querySelector("#addGen").value.trim();
      const jobs = d.querySelector("textarea").value.split("\n").map(l => l.trim()).filter(Boolean).map(l => { const [nick, cohort] = l.split(/\t|,/).map(s => s.trim()); return { op: "add", nick: nick.slice(0, 20), cohort: (cohort || gen).slice(0, 20), name: nick }; });
      const bad = jobs.find(j => !j.cohort) ? "기수를 적어 주세요." : new Set(jobs.map(j => same(j.nick))).size < jobs.length ? "같은 닉네임이 두 번 들어 있습니다." : jobs.length > 100 ? "한 번에 100명까지 넣을 수 있습니다." : "";
      if (bad) { d.querySelector(".msg").textContent = bad; return; }
      d.close();
      const { done } = await send("회원 넣기", "members", jobs);
      if (done.length) pinSheet(done.map(({ res }) => ({ ...res.member, pin: res.pin })));
    };
  };

  /* ---------- 현황 ---------- */
  const SAVED = "baekdok_backup_at";
  const go = (to, more = {}) => { tab = to; picked.clear(); $("find").value = ""; for (const k of ["cohort", "state", "cat"]) want[k] = more[k] || ""; render(); scrollTo(0, 0); };
  function renderHome() {
    const s = data.settings, at = BD.store.get(SAVED, 0), days = at ? Math.floor((Date.now() - at) / 864e5) : -1, month = BD.today().slice(0, 7);
    const n = { link: data.books.filter(b => !b.hidden && !b.bookUrl).length, twin: data.books.filter(b => !b.hidden && twins(b)).length, off: data.books.filter(b => b.hidden).length };
    const todo = [
      data.settings.monthBook && (data.settings.monthFrom || "").slice(0, 7) < BD.today().slice(0, 7) && ["함께 읽기가 지난달 것입니다", "새 책과 질문을 정해 주세요", "settings"],
      !(data.server >= 4) && ["구글 서버가 예전 판입니다", "새 Code.gs를 배포하면 여러 명을 묶어 빠르게 처리합니다", "check"],
      n.link && ["도서 링크가 없는 책", n.link + "권", "books", { state: "link" }],
      n.twin && ["제목이 같은 책", n.twin + "권", "books", { state: "twin" }],
      n.off && ["숨겨 둔 책", n.off + "권", "books", { state: "off" }],
      !s.joinCode && ["가입 코드가 없어 누구나 가입할 수 있습니다", "", "settings"],
      (days < 0 || days > 30) && [days < 0 ? "이 컴퓨터에서 백업한 적이 없습니다" : "백업한 지 오래되었습니다", days < 0 ? "" : days + "일 전", "check"]
    ].filter(Boolean);
    $("home").innerHTML = `<dl class="numbers">${[["회원", data.members.filter(m => !m.stopped).length + "명"], ["책", data.books.filter(b => !b.hidden).length + "권"], ["이번 달 새 책", data.books.filter(b => b.createdAt.startsWith(month)).length + "권"], ["댓글", data.comments.length + "개"], ["좋아요", data.books.reduce((a, b) => a + b.likes, 0) + "번"]].map(([k, v]) => `<div><dt>${k}</dt><dd>${v}</dd></div>`).join("")}</dl>
      <h3>${todo.length ? `살펴볼 것 ${todo.length}가지` : "살펴볼 것이 없습니다"}</h3><div class="todo">${todo.map(([t, more], i) => `<div><span>${t}${more ? `<small>${more}</small>` : ""}</span><button type="button" class="btn line" data-todo="${i}">열기</button></div>`).join("")}</div>
      <h3>자주 하는 일</h3><div class="row"><button type="button" class="btn line" data-go="settings">공지와 오늘의 책 바꾸기</button><button type="button" class="btn line" data-go="members">회원 한꺼번에 관리</button><button type="button" class="btn line" data-go="comments">새 댓글 보기</button></div>`;
    $("home").onclick = e => { const d = e.target.dataset; if (d.go) go(d.go); else if (d.todo) go(todo[d.todo][2], todo[d.todo][3]); };
  }

  /* ---------- 점검과 백업 ---------- */
  // 엑셀에서 수식으로 바뀌지 않게 앞에 작은따옴표를 붙입니다
  const cell = v => { let s = String(v ?? ""); if (/^[=+\-@\t]/.test(s)) s = "'" + s; return `"${s.replace(/"/g, '""')}"`; };
  const sheet = (file, rows) => BD.saveFile(new Blob(["\ufeff" + rows.map(r => r.map(cell).join(",")).join("\r\n")], { type: "text/csv" }), `백독도서관 ${file} ${BD.today()}.csv`);
  const FILES = {
    all: () => { BD.saveFile(new Blob([JSON.stringify({ kind: "baekdok-backup", at: new Date().toISOString(), ...data })], { type: "application/json" }), `백독도서관 백업 ${BD.today()}.json`); BD.store.set(SAVED, Date.now()); },
    members: () => sheet("회원", [["닉네임", "기수", "가입일", "상태", "추천", "댓글"], ...data.members.map(m => [m.nick, m.cohort, m.joined, m.stopped ? "정지" : "이용 중", count("books", m.id), count("comments", m.id)])]),
    books: () => sheet("책", [["제목", "주제", "기수", "닉네임", "추천 이유", "도서 링크", "등록일", "좋아요", "상태"], ...data.books.map(b => [b.title, b.category, b.cohort, b.nickname, b.description, b.bookUrl, b.createdAt, b.likes, b.hidden ? "숨김" : "보임"])])
  };
  function renderCheck() {
    const at = BD.store.get(SAVED, 0);
    $("check").innerHTML = `<h3>사이트 점검</h3><div class="todo" id="checks"></div><div class="row"><button type="button" class="btn line" data-check>점검하기</button><button type="button" class="btn line" data-fresh>이 기기의 화면 파일 새로 받기</button></div><p class="muted">새 파일을 올린 뒤에도 예전 화면이 나오면 화면 파일을 새로 받으세요. 로그인과 ‘나의 백독’ 기록은 그대로입니다.</p>
      <h3>백업</h3><p class="muted">회원 명단, 책, 댓글, 설정을 파일로 내려받습니다. 핀번호는 들어가지 않습니다. ${at ? `이 컴퓨터에서는 ${new Date(at).toLocaleDateString("ko-KR")}에 마지막으로 백업했습니다.` : ""} 원본은 구글 시트에 있고, 실수로 지운 것은 시트의 ‘파일 → 버전 기록’에서 되살릴 수 있습니다.</p><div class="row"><button type="button" class="btn" data-file="all">모두 내려받기</button><button type="button" class="btn line" data-file="members">회원 명단(엑셀)</button><button type="button" class="btn line" data-file="books">책 목록(엑셀)</button></div>
      <h3>관리자 비밀번호 바꾸기</h3><form id="pwForm" class="settings"><input type="text" autocomplete="username" value="admin" hidden><div class="f"><label for="pwNow">지금 비밀번호</label><input id="pwNow" type="password" required autocomplete="current-password"></div><div class="f"><label for="pwNew">새 비밀번호</label><input id="pwNew" type="password" minlength="8" maxlength="100" required autocomplete="new-password"><small>8자 이상. 바꾸면 다른 기기의 관리자 로그인은 모두 풀립니다.</small></div><div class="f"><label for="pwMore">새 비밀번호 한 번 더</label><input id="pwMore" type="password" required autocomplete="new-password"></div><button class="btn">바꾸기</button></form>`;
    $("check").onclick = async e => {
      const d = e.target.dataset;
      if (d.file) { FILES[d.file](); BD.toast("내려받은 파일은 비공개 폴더에 보관해 주세요."); }
      if ("fresh" in d) { try { await caches.delete("baekdok-files"); } catch {} location.reload(); }
      if ("check" in d) { e.target.disabled = true; await check(); e.target.disabled = false; }
    };
    $("pwForm").onsubmit = async e => {
      e.preventDefault();
      if (!(data.server >= 3)) return BD.toast("구글 서버를 새 판으로 배포한 뒤에 쓸 수 있습니다.");
      if ($("pwNew").value !== $("pwMore").value) return BD.toast("새 비밀번호가 서로 다릅니다.");
      const btn = e.target.querySelector(".btn");
      btn.disabled = true;
      try {
        token = (await call("adminPassword", { password: $("pwNow").value, newPassword: $("pwNew").value })).token;
        try { sessionStorage.setItem(KEY, token); } catch {}
        e.target.reset(); BD.toast("관리자 비밀번호를 바꿨습니다.");
      } catch (err) { BD.toast(err.message); }
      finally { btn.disabled = false; }
    };
  }
  async function check() {
    const from = Date.now(), lines = [];
    try { await BD.list(); const s = (Date.now() - from) / 1000; lines.push(["서가 불러오기", `${s.toFixed(1)}초 걸렸습니다.${s > 8 ? " 구글이 잠시 바쁜 것일 수 있으니 조금 뒤 다시 점검해 주세요." : ""}`, s <= 8]); }
    catch { lines.push(["서가 불러오기", "서버에 연결하지 못했습니다. 인터넷과 config.js의 서버 주소를 확인해 주세요.", false]); }
    if (!data) return;
    lines.push(["구글 서버 코드", data.server >= 3 ? `${data.server}판` : "예전 판입니다. 새 Code.gs를 배포하면 일괄 관리가 빨라지고 새 설정을 쓸 수 있습니다.", data.server >= 3]);
    let n = 0;
    try { n = (await (await caches.open("baekdok-files")).keys()).length; } catch {}
    lines.push(["화면 파일", `${BD.V.replace("?v=", "") || "번호 없는"} 판. 이 기기에 ${n}개를 보관하고 있습니다.`, true]);
    if (data.settings.todayBook && !data.books.some(b => !b.hidden && b.title === data.settings.todayBook)) lines.push(["오늘의 책", "정해 둔 책이 서가에 없습니다. 설정에서 다시 골라 주세요.", false]);
    if (!$("checks")) return;
    $("checks").innerHTML = lines.map(([t, more, ok]) => `<div><span>${t}<small>${more}</small></span><b class="${ok ? "ok" : "bad"}">${ok ? "정상" : "확인"}</b></div>`).join("");
  }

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
  const PARTS = [...document.querySelectorAll("[data-show]")];
  const MORE = { bandUrl: "bandUrl", readIntro: "readIntro", writeIntro: "writeIntro", slogan: "slogan_", intro: "intro_", cohortFrom: "cohortFrom", cohortTo: "cohortTo", categories: "categories", ...Object.fromEntries(Object.keys(GUIDES).map(k => ["guide_" + k, "guide_" + k])) };
  $("cohortFrom").placeholder = SITE.cohortFrom; $("cohortTo").placeholder = SITE.cohortTo;
  const firstCats = SITE.categories.map(c => `${c.name}: ${c.words.join(", ")}`).join("\n");
  $("categories").placeholder = firstCats;
  // 함께 읽기: 책이나 시작한 날이 바뀌면 앞의 질문을 '지난 함께 읽기'에 옮겨 둡니다
  const MONTH = ["monthBook", "monthAsk", "monthFrom", "monthPast"];
  function readMonth(s) {
    const old = data.settings, book = $("monthBook").value, ask = $("monthAsk").value.trim();
    if (!!book !== !!ask) throw new Error(book ? "함께 읽을 책의 질문을 적어 주세요." : "질문을 나눌 책을 골라 주세요. 그만하려면 질문도 비워 주세요.");
    Object.assign(s, { monthBook: book, monthAsk: ask, monthFrom: book ? $("monthFrom").value || BD.today() : "", monthPast: old.monthPast || "" });
    if (old.monthBook && old.monthAsk && (old.monthBook !== book || old.monthFrom !== s.monthFrom)) s.monthPast = [[old.monthFrom, old.monthBook, old.monthAsk].join("|"), ...s.monthPast.split("\n").filter(Boolean)].slice(0, 30).join("\n");
    if (!BD.demo && !(data.server >= 4) && MONTH.some(k => s[k] !== (old[k] || ""))) throw new Error("함께 읽기는 구글 서버를 4판으로 배포한 뒤에 쓸 수 있습니다.");
  }
  $("monthBook").onchange = e => { if (!e.target.value) { $("monthAsk").value = ""; $("monthFrom").value = ""; } else if (e.target.value !== data.settings.monthBook) $("monthFrom").value = BD.today(); };
  const newServer = () => BD.demo || "slogan" in data.settings;     // 서버 코드가 예전 것이면 새 설정은 저장되지 않습니다
  function fillSettings() {
    BD.useCats(data.settings.categories);
    for (const [k, id] of Object.entries(MORE)) $(id).value = data.settings[k] || "";
    if (!data.settings.categories) $("categories").value = firstCats;
    const hidden = (data.settings.hide || "").split(",");
    PARTS.forEach(x => { x.checked = !hidden.includes(x.dataset.show); });
    const s = data.settings, titles = [...new Set(data.books.filter(b => !b.hidden).map(b => b.title))];
    $("monthBook").innerHTML = '<option value="">하지 않음</option>' + data.books.filter(b => !b.hidden || b.id === s.monthBook).map(b => `<option value="${esc(b.id)}">${esc(b.title)} (${esc(b.nickname)})${b.hidden ? " - 숨긴 책" : ""}</option>`).join("");
    $("monthBook").value = data.books.some(b => b.id === s.monthBook) ? s.monthBook : "";
    $("monthAsk").value = $("monthBook").value ? s.monthAsk || "" : "";
    $("monthFrom").value = $("monthBook").value ? s.monthFrom || "" : "";
    const got = data.comments.filter(c => c.bookId === s.monthBook && !c.hidden && c.date.replaceAll(".", "-") >= (s.monthFrom || ""));
    $("monthSaid").textContent = "이날부터 그 책에 달린 댓글을 답으로 모읍니다. 비우면 오늘로 정해집니다." + ($("monthBook").value ? ` 지금까지 ${new Set(got.map(c => c.by || c.nick)).size}명이 답 ${got.length}개를 남겼습니다.` : "");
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
    s.hide = PARTS.filter(x => !x.checked).map(x => x.dataset.show).join(",");
    try { readMonth(s); } catch (err) { return BD.toast(err.message); }
    if (s.bandUrl && !BD.safeURL(s.bandUrl)) return BD.toast("밴드 주소는 https:// 로 시작해야 합니다.");
    if (!("hide" in data.settings) && !BD.demo && (s.hide || s.bandUrl || s.readIntro || s.writeIntro)) return BD.toast("밴드 주소, 안내 글, 보일 부분은 구글 서버를 새 판으로 배포한 뒤에 바꿀 수 있습니다.");
    const from = +s.cohortFrom || SITE.cohortFrom, to = +s.cohortTo || SITE.cohortTo;
    if (from > to || to - from >= 100) return BD.toast("첫 기수와 마지막 기수를 확인해 주세요. 100개까지 넣을 수 있습니다.");
    if (s.slogan.split("\n").some(l => l.trim().length > 7) || s.slogan.split("\n").length > 4) return BD.toast("표어는 한 줄에 7자까지, 네 줄까지 적어 주세요.");
    if (!newServer() && Object.keys(MORE).some(k => s[k] !== (data.settings[k] || ""))) return BD.toast("표어, 기수, 주제, 지침은 구글 서버를 새 버전으로 배포한 뒤에 바꿀 수 있습니다.");
    $("saveSettings").disabled = true;
    try { await call("adminSettings", s); data.settings = { ...data.settings, ...s }; fillSettings(); dirty = false; BD.toast("설정을 저장했습니다."); }
    catch (err) { BD.toast(err.message); }
    finally { $("saveSettings").disabled = false; }
  });

  $("tabs").onclick = async e => {
    const to = e.target.dataset.tab;
    if (!to || to === tab) return;
    if (dirty && !await ask("저장하지 않은 설정이 있습니다", "저장하지 않고 다른 곳으로 가면 바꾼 내용이 사라집니다.", "저장하지 않고 가기")) return;
    if (dirty) { dirty = false; fillSettings(); }
    go(to);
  };
  // 저장하지 않은 설정이 있으면 창을 닫을 때 알려 줍니다
  let dirty = false;
  $("settings").addEventListener("input", () => { dirty = true; });
  window.addEventListener("beforeunload", e => { if (dirty) e.preventDefault(); });
  $("find").oninput = renderRows;
  $("reload").onclick = () => load().then(() => { dirty = false; }).then(() => BD.toast("새로 불러왔습니다."), err => BD.toast(err.message));
  $("logout").onclick = () => leave("로그아웃했습니다.");

  if (token) {
    const first = token;
    $("loginMsg").textContent = "로그인한 화면을 불러오고 있습니다.";
    load().catch(err => { if (token === first) $("loginMsg").textContent = err.message; });
  }
}
