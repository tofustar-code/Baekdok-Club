/* 첫 화면: 쇼윈도, 서가, 책 상세, 나의 백독 */
{
  const { $, esc, store, KEYS, CAT_NAMES, catOf } = BD;
  let books = [];
  let status = "loading";           // loading | ready | stale(저장본) | failed
  let cat = "", openId = "", limit = SITE.booksPerPage;
  const liked = store.get(KEYS.liked, {});
  const busy = new Set();
  const find = id => books.find(b => b.id === id);
  const who = b => [b.cohort, b.nick].filter(Boolean).join(" ");
  const cover = b => BD.cover(b.title, b.cat, who(b));

  /* ---------- 서가 ---------- */
  function visible() {
    const q = $("search").value.trim().toLowerCase();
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
  const likeButton = (b, cls = "") =>
    `<button type="button" class="${cls}" data-like="${esc(b.id)}" aria-pressed="${!!liked[b.id]}" aria-label="좋아요 ${b.likes}개">${likeText(liked[b.id], b.likes)}</button>`;

  const bookSlot = b => `
    <article class="slot">
      <button type="button" class="open" data-open="${esc(b.id)}">
        <span class="stand">${cover(b)}</span>
        <b>${esc(b.title)}</b>
        <span class="by">${esc(who(b))}</span>
        ${b.desc ? `<span class="why">${esc(b.desc)}</span>` : ""}
      </button>
      <div class="meta">
        ${likeButton(b)}
        <button type="button" data-open="${esc(b.id)}" data-talk="1">댓글 ${b.comments.length}</button>
      </div>
    </article>`;

  const waitSlot = `<div class="slot"><span class="stand"><span class="bk wait"></span></span></div>`;
  const addSlot = () => `
    <article class="slot"><a class="open" href="register.html${cat ? "?cat=" + encodeURIComponent(cat) : ""}">
      <span class="stand"><span class="bk add">+</span></span>
      <b>다음 책을 기다립니다</b><span class="by">거듭 읽고 싶은 책을 추천해 주세요</span>
    </a></article>`;

  function renderShelf() {
    const list = visible();
    let html = "";
    if (books.length || status === "ready") {
      html = !list.length && (cat || $("search").value.trim())
        ? `<div class="none"><p>찾는 책이 아직 서가에 없습니다.</p><button type="button" class="btn line" data-reset="1">전체 서가 보기</button></div>`
        : list.slice(0, limit).map(bookSlot).join("") + (list.length <= limit ? addSlot() : "");
    } else if (status === "loading") html = waitSlot.repeat(5);
    $("shelf").innerHTML = html;
    $("more").hidden = list.length <= limit;
    $("more").textContent = `더 보기 (${list.length - limit}권)`;
  }

  function renderChips() {
    const n = {};
    books.forEach(b => { n[b.cat] = (n[b.cat] || 0) + 1; });
    if (cat && !n[cat]) cat = "";
    $("chips").innerHTML = !books.length ? "" :
      `<button type="button" data-cat="" aria-pressed="${!cat}">전체 ${books.length}</button>` +
      CAT_NAMES.filter(c => n[c]).map(c =>
        `<button type="button" data-cat="${c}" aria-pressed="${cat === c}"><i style="--c:${catOf(c).cover}"></i>${c} ${n[c]}</button>`).join("");
  }

  function renderSummary() {
    if (!books.length) {
      $("summary").textContent = status === "ready" ? "아직 등록된 책이 없습니다. 첫 책을 꽂아 주세요." : status === "failed" ? "" : "서가를 불러오고 있습니다.";
      return;
    }
    const month = BD.today().slice(0, 7);
    const by = {};
    books.forEach(b => { if (b.cohort) by[b.cohort] = (by[b.cohort] || 0) + 1; });
    const top = Object.entries(by).sort((a, b) => b[1] - a[1]);
    const parts = [
      `모두 ${books.length}권`,
      `이번 달 ${books.filter(b => b.created.startsWith(month)).length}권`,
      `좋아요 ${books.reduce((s, b) => s + b.likes, 0)}개`
    ];
    // 동점이면 '최다 추천'을 내세우지 않습니다
    if (top[0] && top[0][1] > 1 && (!top[1] || top[0][1] > top[1][1])) parts.push(`최다 추천 ${top[0][0]} ${top[0][1]}권`);
    $("summary").textContent = parts.join(" · ");
  }

  function renderState() {
    const el = $("state");
    el.className = "state" + (status === "failed" || status === "stale" ? " bad" : "");
    el.innerHTML = status === "failed"
      ? `서가를 불러오지 못했습니다. 인터넷 연결을 확인해 주세요. <button type="button" class="link" data-retry="1">다시 불러오기</button>`
      : status === "stale"
        ? `서버에 연결하지 못해 마지막으로 저장해 둔 서가를 보여 드립니다. <button type="button" class="link" data-retry="1">다시 불러오기</button>`
        : "";
  }

  // 쇼윈도: 오늘의 책 한 권과 새로 들어온 책
  function renderWindow() {
    const el = $("display");
    if (!books.length) {
      el.innerHTML = status === "loading"
        ? `<div class="feature"><span class="bk wait"></span></div>`
        : `<p class="closed">${status === "failed" ? "지금은 책을 불러오지 못했습니다." : "첫 책을 기다리고 있습니다."} <a class="btn" href="register.html">책 추천하기</a></p>`;
      return;
    }
    const daily = books[Math.floor(Date.parse(BD.today()) / 864e5) % books.length];   // 날마다 한 권씩 차례로
    const b = books.find(x => x.title === BD.setting("windowBook").trim()) || daily;
    const fresh = books.filter(x => x !== b).slice(-3).reverse();
    el.innerHTML = `
      <button type="button" class="feature" data-open="${esc(b.id)}">
        ${cover(b)}
        <span class="pop"><small>오늘 다시 펼칠 책</small><b>${esc(b.title)}</b>${b.desc ? `<span class="why">${esc(b.desc)}</span>` : ""}<small>${esc(who(b))} 추천</small></span>
      </button>` + (fresh.length ? `
      <div class="fresh"><p>새로 들어온 책</p>${fresh.map(x => `<button type="button" data-open="${esc(x.id)}" aria-label="${esc(x.title)}">${cover(x)}</button>`).join("")}</div>` : "");
  }

  function renderAll() {
    renderChips(); renderSummary(); renderState(); renderShelf(); renderWindow(); renderPicker();
  }

  let loading = false;
  async function load(force) {
    if (loading) return;
    loading = true;
    const cached = BD.readCache();
    if (!books.length && cached) books = cached.books;
    status = "loading";
    renderAll();
    const before = JSON.stringify([books, BD.setting("windowBook")]);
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
    if (JSON.stringify([books, BD.setting("windowBook")]) !== before) renderAll();
    else { renderSummary(); renderState(); if (!books.length) { renderShelf(); renderWindow(); renderPicker(); } }   // 바뀐 것이 없으면 다시 그리지 않음
    if (openId && find(openId)) renderDetail(); else openFromHash();
  }

  /* ---------- 좋아요 ---------- */
  async function toggleLike(id) {
    const b = find(id);
    if (!b || busy.has(id)) return;
    busy.add(id);
    const was = !!liked[id], before = b.likes;
    const paint = (on, n) => {
      const cur = find(id);
      if (cur) cur.likes = n;
      if (on) liked[id] = true; else delete liked[id];
      document.querySelectorAll(`[data-like="${CSS.escape(id)}"]`).forEach(el => {
        el.setAttribute("aria-pressed", on);
        el.setAttribute("aria-label", `좋아요 ${n}개`);
        el.textContent = likeText(on, n);
      });
      renderSummary();
    };
    paint(!was, Math.max(0, before + (was ? -1 : 1)));
    try {
      const res = await BD.write({ action: "like", id, url: b.url || id, voterId: BD.voterId(), unlike: was ? "1" : "0" });
      if (typeof res.likes === "number") paint(!was, res.likes);   // 서버 숫자가 항상 기준
      if (!res.demo) { store.set(KEYS.liked, liked); BD.writeCache(books); }
    } catch (err) {
      paint(was, before);
      BD.toast(err.message);
    } finally { busy.delete(id); }
  }

  /* ---------- 책 상세 ---------- */
  const dlg = $("dlg");
  function renderDetail() {
    const b = find(openId);
    if (!b) return;
    $("dCover").innerHTML = cover(b);
    $("dTitle").textContent = b.title;
    $("dBy").textContent = `${who(b)} 추천 · ${b.cat}`;
    $("dWhy").textContent = b.desc || "추천 이유가 아직 적혀 있지 않습니다.";
    $("dActions").innerHTML =
      likeButton(b, "btn line") +
      (b.url ? `<a class="btn" href="${esc(b.url)}" target="_blank" rel="noopener noreferrer">도서 정보 보기</a>` : "") +
      `<button type="button" class="btn line" data-mine="${esc(b.id)}">다시 읽기 기록</button>
       <a class="btn line" href="studio.html?book=${encodeURIComponent(b.id)}">학습자료 만들기</a>
       <button type="button" class="link" data-copy="1">이 책 링크 복사</button>`;
    renderTalk(b);
  }
  function renderTalk(b) {
    $("dTalkTitle").textContent = `댓글 ${b.comments.length}`;
    $("dTalk").innerHTML = b.comments.length
      ? b.comments.map(c => `<li><b>${esc(c.nick)}</b><small>${esc(c.date)}</small><br>${esc(c.text)}</li>`).join("")
      : `<li class="muted">아직 댓글이 없습니다. 첫 감상을 남겨 보세요.</li>`;
  }
  function openBook(id, toTalk) {
    if (!find(id)) return;
    openId = id;
    renderDetail();
    $("talkNick").value = store.get(KEYS.nick, "");
    if (!dlg.open) dlg.showModal();
    dlg.scrollTop = 0;
    (toTalk ? ($("talkNick").value ? $("talkText") : $("talkNick")) : $("dTitle")).focus();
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

  $("talkForm").addEventListener("submit", async e => {
    e.preventDefault();
    const id = openId, nick = $("talkNick").value.trim(), text = $("talkText").value.trim();
    if (!nick || !text || $("talkBtn").disabled) return;
    $("talkBtn").disabled = true;
    // 서버를 기다리지 않고 먼저 보여 주고, 저장에 실패하면 되돌립니다
    const mineTalk = { nick, text, date: BD.today().replaceAll("-", ".") };
    find(id).comments.push(mineTalk);
    renderTalk(find(id));
    $("talkText").value = "";
    try {
      const res = await BD.write(
        { action: "comment", bookId: id, id, nick, text },
        list => { const b = list.find(x => x.id === id); return b && b.comments.some(c => c.nick === nick && c.text === text); }
      );
      store.set(KEYS.nick, nick);
      if (!res.demo) BD.writeCache(books);
      BD.toast(res.demo ? "연습 모드: 화면에만 표시됩니다." : "댓글을 남겼습니다.");
    } catch (err) {
      const b = find(id);
      if (b) b.comments = b.comments.filter(c => c !== mineTalk);
      if (openId === id) {
        renderTalk(b);
        if (!$("talkText").value) $("talkText").value = text;   // 쓴 글은 입력칸에 돌려놓습니다
      }
      BD.toast(err.message);
    } finally { $("talkBtn").disabled = false; }
  });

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
    renderStamps();
  }
  function renderStamps() {
    const list = mine();
    $("cardTitle").textContent = $("readBook").value ? (reads[pickId] || find(pickId)).title : "백독 카드";
    $("count").textContent = `${list.length}독`;
    const total = Math.max(100, Math.ceil(list.length / 10) * 10);
    $("stamps").innerHTML = Array.from({ length: total }, (_, i) => i < list.length
      ? `<button type="button" data-i="${i}" aria-pressed="${i === stamp}" aria-label="${i + 1}번째 읽은 기록">${i + 1}</button>`
      : `<span aria-hidden="true">${i + 1}</span>`).join("");
    const r = list[stamp];
    $("note").innerHTML = r
      ? `${stamp + 1}번째 · ${esc(r.d.replaceAll("-", "."))}${r.t ? `<q>${esc(r.t)}</q>` : "<br>남긴 문장이 없습니다."} <button type="button" class="link" data-undo="1">이 도장 지우기</button>`
      : "첫 도장을 찍어 보세요. 찍힌 도장을 누르면 그날 남긴 문장이 다시 보입니다.";
  }
  const saveReads = () => { if (!store.set(KEYS.reads, reads)) BD.toast("이 브라우저에는 기록을 저장할 수 없습니다. 시크릿 창인지 확인해 주세요."); };

  $("readBook").onchange = e => { pickId = e.target.value; stamp = mine().length - 1; renderStamps(); };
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
  $("stamps").onclick = e => {
    const i = e.target.dataset.i;
    if (i === undefined) return;
    stamp = +i;
    renderStamps();
    $("stamps").children[stamp].focus();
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
    const el = e.target.closest("[data-like],[data-open],[data-cat],[data-retry],[data-reset],[data-mine],[data-copy]");
    if (!el) return;
    const d = el.dataset;
    if (d.like) toggleLike(d.like);
    else if (d.open) openBook(d.open, d.talk);
    else if (d.retry) load(true);
    else if (d.cat !== undefined) { cat = d.cat; limit = SITE.booksPerPage; renderChips(); renderShelf(); $("chips").querySelector(`[data-cat="${cat}"]`).focus(); }
    else if (d.reset) { cat = ""; $("search").value = ""; renderChips(); renderShelf(); }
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
  $("sort").onchange = restart;
  $("more").onclick = () => {
    const from = limit;
    limit += SITE.booksPerPage;
    renderShelf();
    $("shelf").children[from]?.querySelector(".open").focus({ preventScroll: true });
  };

  $("sheets").innerHTML = Object.keys(KINDS).map(k => `<a href="studio.html?kind=${k}">${kindIcon(k)}${KINDS[k].name}</a>`).join("");
  load();
}
