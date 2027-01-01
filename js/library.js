/* 첫 화면: 오늘의 책, 서가, 책 상세와 댓글, 나의 백독 */
{
  const { $, esc, store, KEYS, CAT_NAMES } = BD;
  const newTag = day => BD.newTag?.(day) || "";
  let books = [];
  let status = "loading";           // loading | ready | stale(저장본) | failed
  let openId = "", limit = SITE.booksPerPage;
  const busy = new Set();
  const find = id => books.find(b => b.id === id);
  const who = b => [b.cohort, b.nick].filter(Boolean).join(" ");
  const liked = id => !!BD.account && BD.account.liked.includes(id);
  const isMine = x => !!x.by && !!BD.account && BD.account.member.id === x.by;

  /* ---------- 서가 ---------- */
  function visible() {
    const q = $("search").value.trim().toLowerCase(), cat = $("cat").value;
    const order = {
      new: (a, b) => (Date.parse(b.created) || 0) - (Date.parse(a.created) || 0),
      like: (a, b) => b.likes - a.likes,
      talk: (a, b) => b.comments.length - a.comments.length
    }[$("sort").value];
    return books.slice().reverse()
      .filter(b => (!cat || b.cat === cat) && (!q || `${b.title} ${b.nick} ${b.cohort} ${b.desc} ${b.cat}`.toLowerCase().includes(q)))
      .sort(order);
  }

  const likeText = (on, n) => `${on ? "♥" : "♡"} ${n}`;
  const likeButton = (b, cls) =>
    `<button type="button" class="${cls}" data-like="${esc(b.id)}" aria-pressed="${liked(b.id)}" aria-label="좋아요 ${b.likes}개">${likeText(liked(b.id), b.likes)}</button>`;

  const entry = b => `
    <article class="entry">
      <button type="button" class="open" data-open="${esc(b.id)}">
        ${BD.cover(b.title, b.cat)}
        <span><b>${esc(b.title)}${newTag(b.created)}</b><small>${esc(who(b))} · ${esc(b.cat)}</small>${b.desc ? `<span class="excerpt">${esc(b.desc)}</span>` : ""}</span>
      </button>
      <div class="meta">${likeButton(b, "quiet")}<button type="button" class="quiet" data-open="${esc(b.id)}" data-talk="1">댓글 ${b.comments.length}</button></div>
    </article>`;

  function renderShelf() {
    const list = visible();
    let html = "";
    if (!books.length) html = status === "loading" ? '<div class="entry wait"></div>'.repeat(4) : "";
    else if (!list.length) html = '<div class="none"><p>찾는 책이 아직 서가에 없습니다.</p><button type="button" class="btn line" data-reset="1">전체 서가 보기</button></div>';
    else html = list.slice(0, limit).map(entry).join("");
    $("shelf").innerHTML = html;
    $("more").hidden = list.length <= limit;
    $("more").textContent = `더 보기 (${list.length - limit}권)`;
  }

  function renderCats() {
    const cur = $("cat").value, n = {};
    books.forEach(b => { n[b.cat] = (n[b.cat] || 0) + 1; });
    $("cat").innerHTML = '<option value="">모든 주제</option>' + CAT_NAMES.filter(c => n[c]).map(c => `<option value="${c}">${c} (${n[c]})</option>`).join("");
    $("cat").value = n[cur] ? cur : "";
  }

  function renderSummary() {
    if (!books.length) {
      $("summary").innerHTML = status === "ready" ? '아직 등록된 책이 없습니다. <a href="register.html">첫 책을 추천해 주세요.</a>' : status === "failed" ? "" : "서가를 불러오고 있습니다.";
      return;
    }
    const month = BD.today().slice(0, 7), fresh = books.filter(b => b.created.startsWith(month)).length;
    $("summary").textContent = `모두 ${books.length}권${fresh ? `, 이번 달에 ${fresh}권이 새로 꽂혔습니다.` : "이 꽂혀 있습니다."}`;
  }

  function renderState() {
    const bad = { failed: "서가를 불러오지 못했습니다. 인터넷 연결을 확인해 주세요.", stale: "서버에 연결하지 못해 마지막으로 저장해 둔 서가를 보여 드립니다." }[status];
    $("state").innerHTML = bad ? `${bad} <button type="button" class="link" data-retry="1">다시 불러오기</button>` : "";
  }

  // 책장: 최근에 꽂힌 책부터 책등으로 세웁니다. 키와 두께는 제목에 따라 늘 같게 정해집니다
  function renderCase() {
    $("caseBand").hidden = !books.length || BD.hides("case");
    $("case").innerHTML = books.slice().reverse().slice(0, 38).map(b => {
      const n = [...b.title].reduce((sum, c) => (sum * 31 + c.charCodeAt(0)) % 997, 7);
      return `<button type="button" class="spine p${n % 4}" data-open="${esc(b.id)}" title="${esc(b.title)}" style="${BD.cover(b.title, b.cat).match(/style="([^"]*)"/)[1]};--h:${(76 + n % 23) / 100};--w:${42 + n % 5 * 5}px"><span>${esc(b.title)}</span></button>`;
    }).join("") + '<a class="spine add" href="register.html"><span>책 추천하기</span></a>';
  }

  // 최근 댓글: 어느 책에서 이야기가 오가는지
  function renderTalks() {
    const last = books.flatMap(b => b.comments.map((c, i) => ({ b, c, i }))).sort((x, y) => y.c.date.localeCompare(x.c.date) || y.i - x.i).slice(0, 4);
    $("talks").hidden = !last.length;
    $("talkList").innerHTML = last.map(({ b, c }) => `<li><button type="button" data-open="${esc(b.id)}" data-talk="1"><span>${esc(c.text)}</span><small>${esc(c.nick)} · ${esc(b.title)}${newTag(c.date)}</small></button></li>`).join("");
  }

  // 이달의 함께 읽기: 관리자가 정한 책과 질문. 시작한 날부터 그 책에 달린 댓글이 답이 됩니다
  const monthly = () => { const b = find(BD.setting("monthBook")); return b && BD.setting("monthAsk") ? b : null; };
  const monthName = from => (/^\d{4}-\d{2}/.test(from) ? `${+from.slice(5, 7)}월` : "이달");
  function renderMonth() {
    const b = monthly();
    $("month").hidden = !b;
    if (!b) return;
    const from = BD.setting("monthFrom"), list = b.comments.filter(c => c.date.replaceAll(".", "-") >= from).reverse();
    $("monthCover").innerHTML = BD.cover(b.title, b.cat);
    $("monthCover").dataset.open = $("monthAll").dataset.open = b.id;
    $("monthTitle").textContent = monthName(from) + "의 함께 읽기";
    $("monthBook").textContent = `${b.title} · ${who(b)} 추천`;
    $("monthAsk").textContent = BD.setting("monthAsk");
    $("monthList").innerHTML = list.length
      ? list.slice(0, 3).map(c => `<li><span>${esc(c.text)}</span> <small>${esc(c.nick)}${newTag(c.date)}</small></li>`).join("")
      : '<li class="muted">아직 답이 없습니다. 첫 답을 이어 주세요.</li>';
    $("monthAll").hidden = list.length <= 3;
    $("monthAll").textContent = `답 ${list.length}개 모두 보기`;
    BD.headType();
  }
  // 책을 열었을 때 그 책으로 나눈 질문을 댓글 위에 보여 줍니다
  function renderAsked(b) {
    const past = BD.setting("monthPast").split("\n").map(l => l.split("|")).filter(x => x.length > 2 && x[1] === b.id).map(x => [x[0], x.slice(2).join("|")]);
    const all = monthly() === b ? [[BD.setting("monthFrom"), BD.setting("monthAsk")], ...past] : past;
    $("dAsk").hidden = !all.length;
    $("dAsk").innerHTML = all.map(([from, ask]) => `<li><small>${esc(from.slice(0, 4))}년 ${monthName(from)}의 질문</small>${esc(ask)}</li>`).join("");
  }

  // 오늘의 책: 관리자가 정한 책, 없으면 날마다 한 권씩 차례로
  function renderToday() {
    const el = $("today");
    if (!books.length) { el.innerHTML = ""; return; }
    const b = books.find(x => x.title === BD.setting("todayBook").trim()) || books[Math.floor(Date.parse(BD.today()) / 864e5) % books.length];
    el.innerHTML = `<button type="button" data-open="${esc(b.id)}">${BD.cover(b.title, b.cat)}<span>
      <b>${esc(b.title)}</b>${b.desc ? `<q>${esc(b.desc)}</q>` : ""}<small>${esc(who(b))}</small></span></button>`;
    BD.loadType("BD Quote", 400, b.desc);
  }

  // 첫 화면의 표어(원고지)와 소개 글. 표어는 한 줄에 7자까지, 두 줄이 한 행이 됩니다
  const firstHero = $("slogan").innerHTML, firstIntro = $("intro").textContent, firstLabel = $("hero").getAttribute("aria-label");
  let slogan = "";
  function renderHero() {
    $("intro").textContent = BD.setting("intro") || firstIntro;
    const text = BD.setting("slogan").trim();
    if (text === slogan) return;
    slogan = text;
    $("hero").setAttribute("aria-label", text.replace(/\s*\n\s*/g, " ") || firstLabel);
    $("slogan").innerHTML = text ? text.split("\n").slice(0, 4).map((line, i) => [...line.trim().slice(0, 7).padEnd(7)].map(c => `<i>${esc(c.trim())}</i>`).join("") + (i % 2 ? "" : '<i class="sep"></i>')).join("") : firstHero;
    BD.headType();
  }

  function renderAll() {
    renderHero();
    renderCats(); renderSummary(); renderState(); renderShelf(); renderCase(); renderMonth(); renderToday(); renderTalks(); renderPicker();
    BD.loadType("BD Book", 700, books.map(b => b.title).join(""));
  }

  let loading = false;
  async function load(force) {
    if (loading) return;
    loading = true;
    const cached = BD.readCache();
    if (!books.length && cached) books = cached.books;
    status = "loading";
    renderAll();
    const mark = () => JSON.stringify([books, ["todayBook", "slogan", "intro", "categories", "hide", "monthBook", "monthAsk", "monthFrom", "monthPast"].map(BD.setting)]), before = mark();
    const slow = setTimeout(() => {
      if (!books.length) $("state").textContent = "조금만 기다려 주세요. 처음 연결할 때는 몇 초 걸릴 수 있습니다.";
    }, 3500);
    try {
      books = await (force ? BD.list() : BD.recentList(1));   // 1분 안에 다시 들어오면 서버에 묻지 않음
      status = "ready";
    } catch {
      status = books.length ? "stale" : "failed";
    }
    clearTimeout(slow);
    loading = false;
    if (mark() !== before || !books.length) renderAll();      // 바뀐 것이 없으면 다시 그리지 않음
    else { renderSummary(); renderState(); }
    if (openId && find(openId)) renderDetail(); else openFromHash();
  }

  /* ---------- 좋아요 ---------- */
  async function toggleLike(id) {
    const b = find(id);
    if (!b || busy.has(id)) return;
    busy.add(id);
    const was = liked(id), before = b.likes;
    const paint = (on, n) => {
      const cur = find(id), acc = BD.account;
      if (cur) cur.likes = n;
      if (acc && liked(id) !== on) BD.setAccount({ ...acc, liked: on ? [...acc.liked, id] : acc.liked.filter(x => x !== id) });
      document.querySelectorAll(`[data-like="${CSS.escape(id)}"]`).forEach(el => {
        el.setAttribute("aria-pressed", on);
        el.setAttribute("aria-label", `좋아요 ${n}개`);
        el.textContent = likeText(on, n);
      });
    };
    paint(!was, Math.max(0, before + (was ? -1 : 1)));
    try {
      const res = await BD.write("like", { id, on: !was });
      paint(!was, res.likes);                                 // 서버 숫자가 항상 기준
      BD.writeCache(books);
    } catch (err) {
      paint(was && !!BD.account, before);
      BD.toast(err.message);
    } finally { busy.delete(id); }
  }

  /* ---------- 책 상세 ---------- */
  const dlg = $("dlg");
  function renderDetail() {
    const b = find(openId);
    if (!b) return;
    $("dCover").innerHTML = BD.cover(b.title, b.cat);
    $("dTitle").textContent = b.title;
    $("dBy").textContent = `${who(b)} 추천 · ${b.cat}`;
    $("dWhy").textContent = b.desc || "추천 이유가 아직 적혀 있지 않습니다.";
    $("dActions").innerHTML =
      likeButton(b, "btn line") +
      (b.url ? `<a class="btn line" href="${esc(b.url)}" target="_blank" rel="noopener noreferrer">도서 정보</a>` : "") +
      `<button type="button" class="btn line" data-mine="${esc(b.id)}">다시 읽기 기록</button>
       <a class="link" href="studio.html?book=${encodeURIComponent(b.id)}">학습자료 만들기</a>
       <button type="button" class="link" data-copy="1">링크 복사</button>` +
      (isMine(b) ? `<a class="link" href="register.html?edit=${encodeURIComponent(b.id)}">고치기</a><button type="button" class="link" data-remove="1">지우기</button>` : "");
    renderTalk(b);
  }
  function renderTalk(b) {
    renderAsked(b);
    $("dTalkTitle").textContent = `댓글 ${b.comments.length}`;
    $("dTalk").innerHTML = b.comments.length
      ? b.comments.map(c => `<li><b>${esc(c.nick)}</b><small>${esc(c.date)}</small>${newTag(c.date)}${c.id && isMine(c) ? `<button type="button" class="link" data-untalk="${esc(c.id)}">지우기</button>` : ""}<p>${esc(c.text)}</p></li>`).join("")
      : '<li class="muted">아직 댓글이 없습니다. 첫 감상을 남겨 보세요.</li>';
  }
  function openBook(id, toTalk) {
    if (!find(id)) return;
    openId = id;
    renderDetail();
    if (!dlg.open) dlg.showModal();
    dlg.scrollTop = 0;
    $(toTalk ? "talkText" : "dTitle").focus();
    history.replaceState(null, "", "#book=" + encodeURIComponent(id));
  }
  function openFromHash() {
    const m = location.hash.match(/^#book=(.+)$/);
    if (!m || dlg.open) return;
    try { openBook(decodeURIComponent(m[1])); } catch {}
  }
  dlg.addEventListener("close", () => {
    const last = openId;
    openId = "";
    if (location.hash.startsWith("#book=")) history.replaceState(null, "", location.pathname + location.search);
    renderShelf();
    // 서가를 다시 그린 뒤에도 키보드 위치가 보던 책에 남도록
    if (document.activeElement === document.body || dlg.contains(document.activeElement)) $("shelf").querySelector(`.open[data-open="${CSS.escape(last)}"]`)?.focus({ preventScroll: true });
  });
  dlg.addEventListener("click", e => { if (e.target === dlg) dlg.close(); });
  $("dClose").onclick = () => dlg.close();
  window.addEventListener("hashchange", openFromHash);
  document.addEventListener("account", () => { if (!busy.size) { renderShelf(); if (openId) renderDetail(); } });

  // 책 창의 댓글과 첫 화면 '함께 읽기'의 답이 함께 씁니다
  async function sendTalk(id, input, btn, done) {
    const text = input.value.trim();
    if (!find(id) || !text || btn.disabled) return;
    const repaint = () => { if (openId === id) renderTalk(find(id)); renderMonth(); renderTalks(); };
    btn.disabled = true;
    // 서버를 기다리지 않고 먼저 보여 주고, 저장에 실패하면 되돌립니다
    const { nick, id: by } = BD.account.member;
    const temp = { id: "", by, nick, text, date: BD.today().replaceAll("-", ".") };
    find(id).comments.push(temp);
    repaint();
    input.value = "";
    try {
      const res = await BD.write("comment", { bookId: id, text },
        list => { const b = list.find(x => x.id === id); return b && b.comments.some(c => c.by === by && c.text === text); });
      if (res.comment) temp.id = res.comment.id;
      repaint();
      BD.writeCache(books);
      BD.toast(done);
    } catch (err) {
      const b = find(id);
      if (b) b.comments = b.comments.filter(c => c !== temp);
      if (b) repaint();
      if (!input.value && (input.id === "monthText" || openId === id)) input.value = text;   // 쓴 글은 입력칸에 돌려놓습니다
      BD.toast(err.message);
    } finally { btn.disabled = false; }
  }
  $("talkForm").addEventListener("submit", e => { e.preventDefault(); const id = openId; BD.asMember(() => sendTalk(id, $("talkText"), $("talkBtn"), "댓글을 남겼습니다.")); });
  $("monthForm").addEventListener("submit", e => { e.preventDefault(); const b = monthly(); if (b) BD.asMember(() => sendTalk(b.id, $("monthText"), $("monthBtn"), "답을 남겼습니다.")); });

  async function removeTalk(btn) {
    const id = openId;
    if (!confirm("이 댓글을 지울까요? 되돌릴 수 없습니다.")) return;
    btn.disabled = true;
    try {
      await BD.write("deleteComment", { id: btn.dataset.untalk });
      const b = find(id);
      b.comments = b.comments.filter(c => c.id !== btn.dataset.untalk);
      BD.writeCache(books);
      if (openId === id) renderTalk(b);
      renderMonth(); renderTalks();
    } catch (err) { btn.disabled = false; BD.toast(err.message); }
  }
  async function removeBook(btn) {
    const id = openId;
    if (!confirm("이 책과 달린 댓글을 모두 지울까요? 되돌릴 수 없습니다.")) return;
    btn.disabled = true;
    try {
      await BD.write("deleteBook", { id });
      books = books.filter(b => b.id !== id);
      BD.writeCache(books);
      dlg.close();
      renderAll();
      BD.toast("책을 지웠습니다.");
    } catch (err) { btn.disabled = false; BD.toast(err.message); }
  }

  /* ---------- 나의 백독 ---------- */
  let reads = store.get(KEYS.reads, {});   // { 책id: { title, list: [{ d, t }] } }
  let pickId = "", stamp = -1;
  const mine = () => (reads[pickId] ? reads[pickId].list : []);

  function renderPicker() {
    const opts = new Map(books.map(b => [b.id, b.title]));
    Object.entries(reads).forEach(([id, r]) => { if (!opts.has(id)) opts.set(id, r.title); });
    if (!opts.has(pickId)) {
      const last = Object.entries(reads).filter(([, r]) => r.list.length).sort((a, b) => b[1].list.at(-1).d.localeCompare(a[1].list.at(-1).d))[0];
      pickId = last ? last[0] : opts.keys().next().value || "";
      stamp = mine().length - 1;
    }
    $("readBook").innerHTML = [...opts].map(([id, t]) => `<option value="${esc(id)}">${esc(t)}${reads[id] && reads[id].list.length ? ` (${reads[id].list.length}독)` : ""}</option>`).join("") || `<option value="">${status === "loading" ? "서가를 불러오고 있습니다" : "아직 고를 책이 없습니다"}</option>`;
    $("readBook").value = pickId;
    $("readBtn").disabled = !pickId;
    renderCells();
  }
  // 원고지 백 칸. 읽을 때마다 한 칸씩 채워집니다
  function renderCells() {
    const list = mine(), total = Math.max(100, Math.ceil(list.length / 20) * 20);
    $("cells").innerHTML = Array.from({ length: total }, (_, i) => i < list.length
      ? `<button type="button" data-i="${i}" aria-pressed="${i === stamp}" aria-label="${i + 1}번째 읽은 기록">${i + 1}</button>`
      : "<i></i>").join("");
    const r = list[stamp];
    $("note").innerHTML = r
      ? `<b>${stamp + 1}번째 읽은 날, ${esc(r.d.replaceAll("-", "."))}</b><p>${r.t ? esc(r.t) : "남긴 문장이 없습니다."}</p><button type="button" class="link" data-undo="1">이 칸 지우기</button>`
      : "<p>아직 빈 원고지입니다. 채운 칸을 누르면 그날 남긴 문장이 다시 보입니다.</p>";
  }
  const saveReads = () => { if (!store.set(KEYS.reads, reads)) BD.toast("이 브라우저에는 기록을 저장할 수 없습니다. 시크릿 창인지 확인해 주세요."); };

  $("readBook").onchange = e => { pickId = e.target.value; stamp = mine().length - 1; renderCells(); };
  $("readForm").addEventListener("submit", e => {
    e.preventDefault();
    if (!pickId) return;
    const b = find(pickId);
    reads[pickId] ??= { title: b ? b.title : "", list: [] };
    reads[pickId].list.push({ d: BD.today(), t: $("readText").value.trim() });
    stamp = mine().length - 1;
    $("readText").value = "";
    saveReads();
    renderPicker();
  });
  $("cells").onclick = e => {
    const i = e.target.dataset.i;
    if (i === undefined) return;
    stamp = +i;
    renderCells();
    $("cells").children[stamp].focus();
  };
  $("note").onclick = e => {
    if (!e.target.dataset.undo || !confirm(`${stamp + 1}번째 기록을 지울까요?`)) return;
    mine().splice(stamp, 1);
    if (!mine().length) delete reads[pickId];
    stamp = mine().length - 1;
    saveReads();
    renderPicker();
  };
  $("exportBtn").onclick = () => {
    if (!Object.keys(reads).length) return BD.toast("아직 저장할 기록이 없습니다.");
    BD.saveFile(new Blob([JSON.stringify(reads, null, 1)], { type: "application/json" }), `나의백독_${BD.today()}.json`);
  };
  $("importBtn").onclick = () => $("importFile").click();
  $("importFile").onchange = async e => {
    const file = e.target.files[0];
    e.target.value = "";
    if (!file) return;
    try {
      const data = JSON.parse(await file.text());
      const next = {};
      for (const [id, r] of Object.entries(data)) {
        if (!r || !Array.isArray(r.list)) throw 0;
        const all = [...(reads[id] ? reads[id].list : [])];
        const count = (arr, x) => arr.filter(y => y.d === x.d && y.t === x.t).length;
        const add = r.list.filter(x => /^\d{4}-\d{2}-\d{2}$/.test(x.d)).map(x => ({ d: x.d, t: String(x.t || "").slice(0, 120) }));
        const base = all.slice();
        add.forEach((x, i) => { if (count(add.slice(0, i + 1), x) > count(base, x)) all.push(x); });   // 이미 있는 기록은 겹치지 않게
        next[id] = { title: String(r.title || ""), list: all.sort((a, b) => a.d.localeCompare(b.d)) };
      }
      reads = { ...reads, ...next };
      pickId = "";
      saveReads();
      renderPicker();
      BD.toast("기록을 불러왔습니다.");
    } catch { BD.toast("백독 기록 파일이 아닙니다. 저장했던 json 파일을 골라 주세요."); }
  };

  /* ---------- 공통 클릭 ---------- */
  document.addEventListener("click", async e => {
    const el = e.target.closest("[data-like],[data-open],[data-retry],[data-reset],[data-mine],[data-copy],[data-remove],[data-untalk]");
    if (!el) return;
    const d = el.dataset;
    if (d.like) BD.asMember(() => toggleLike(d.like));
    else if (d.open) openBook(d.open, d.talk);
    else if (d.untalk) removeTalk(el);
    else if (d.remove) removeBook(el);
    else if (d.retry) load(true);
    else if (d.reset) { $("cat").value = ""; $("search").value = ""; restart(); }
    else if (d.mine) {
      pickId = d.mine; stamp = mine().length - 1;
      dlg.close();
      renderPicker();
      $("mine").scrollIntoView();
      $("readText").focus({ preventScroll: true });
    }
    else if (d.copy) {
      const ok = await BD.copy(location.href.split("#")[0] + "#book=" + encodeURIComponent(openId));
      BD.toast(ok ? "이 책으로 바로 오는 링크를 복사했습니다." : "링크를 복사하지 못했습니다. 주소창의 주소를 복사해 주세요.");
    }
  });
  let timer;
  const restart = () => { limit = SITE.booksPerPage; renderShelf(); };
  $("search").addEventListener("input", () => { clearTimeout(timer); timer = setTimeout(restart, 120); });
  $("sort").onchange = $("cat").onchange = restart;
  $("more").onclick = () => {
    const from = limit;
    limit += SITE.booksPerPage;
    renderShelf();
    $("shelf").children[from]?.querySelector(".open").focus({ preventScroll: true });
  };

  load();
  BD.onReturn(() => load(true));
}
