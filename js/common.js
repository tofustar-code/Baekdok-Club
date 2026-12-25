/* 백독도서관 공통 기능: 서버 통신, 책 표지, 알림. 모든 페이지가 함께 씁니다. (설정은 config.js) */
const BD = (() => {
  const KEYS = {
    cache: "baekdok_books_cache_v12",
    liked: "baekdok_liked_once_v3",   // 기존 사이트와 같은 이름: 이전에 누른 좋아요가 유지됩니다
    voter: "baekdok_voter_uid_v1",
    nick: "baekdok_nick_v1",
    draft: "baekdok_register_draft_v10",
    reads: "baekdok_reads_v1"
  };

  const CATS = SITE.categories;
  const CAT_NAMES = CATS.map(c => c.name);
  const lastCat = CATS[CATS.length - 1];
  const catOf = name => CATS.find(c => c.name === name) || lastCat;

  // 내 컴퓨터에서 열었을 때는 연습 모드: 실제 구글 시트에 쓰지 않습니다
  const demo = location.protocol === "file:" || ["localhost", "127.0.0.1"].includes(location.hostname);

  const $ = id => document.getElementById(id);
  const esc = v => String(v ?? "").replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));

  const store = {
    get(key, fallback) {
      try { return JSON.parse(localStorage.getItem(key)) ?? fallback; } catch { return fallback; }
    },
    set(key, value) {
      try { localStorage.setItem(key, JSON.stringify(value)); return true; } catch { return false; }
    },
    del(key) { try { localStorage.removeItem(key); } catch {} }
  };

  function voterId() {
    try {
      let uid = localStorage.getItem(KEYS.voter);
      if (!uid) {
        uid = "bd_" + Date.now().toString(36) + "_" + Math.random().toString(36).slice(2, 10);
        localStorage.setItem(KEYS.voter, uid);
      }
      return uid;
    } catch { return "bd_guest"; }
  }

  function today() {
    const d = new Date();
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
  }

  function safeURL(v) {
    try {
      const u = new URL(String(v).trim());
      return u.protocol === "https:" || u.protocol === "http:" ? u.href : "";
    } catch { return ""; }
  }

  function category(raw) {
    const s = String(raw ?? "").trim();
    if (CAT_NAMES.includes(s)) return s;
    const has = w => w.length === 1 ? s === w : s.toLowerCase().includes(w.toLowerCase());   // '시'처럼 한 글자는 똑같을 때만
    return (CATS.find(c => c.words.some(has)) || lastCat).name;
  }

  // 시트에서 온 한 줄을 화면에서 쓰는 한 가지 모양으로 정리
  function toBook(b) {
    const url = safeURL(b.bookUrl || b.kyoboUrl || b.url);
    const cohort = String(b.cohort || b.generation || "").trim();
    return {
      id: String(b.id || url || `${cohort}_${b.student}_${b.title}`).trim(),
      title: String(b.title || "제목 미입력 도서").trim(),
      nick: String(b.student || b.nickname || "백독회원").trim(),
      cohort: cohort === "두부쌤" ? "선생님" : cohort,
      cat: category(b.category || b.theme),
      desc: String(b.description || "").trim(),
      url,
      created: String(b.createdAt || ""),
      likes: Math.max(0, Number(b.likes ?? b.likeCount ?? 0) || 0),
      comments: (Array.isArray(b.comments) ? b.comments : []).map(c => ({
        nick: String(c.nick || c.author || "익명독자"),
        text: String(c.text || c.content || ""),
        date: String(c.date || "")
      }))
    };
  }

  async function fetchJSON(url, ms) {
    const ctl = new AbortController();
    const timer = setTimeout(() => ctl.abort(), ms);
    try {
      const res = await fetch(url, { credentials: "omit", cache: "no-store", signal: ctl.signal });
      if (!res.ok) throw new Error("HTTP " + res.status);
      const text = (await res.text()).trim();
      return JSON.parse(text.replace(/^[\w$]+\s*\(/, "").replace(/\);?\s*$/, ""));
    } finally { clearTimeout(timer); }
  }

  function jsonp(url, ms) {
    return new Promise((resolve, reject) => {
      const cb = "bdcb_" + Date.now() + Math.floor(Math.random() * 1e4);
      const s = document.createElement("script");
      const end = () => { clearTimeout(timer); window[cb] = () => {}; s.remove(); };
      const timer = setTimeout(() => { end(); reject(new Error("timeout")); }, ms);
      window[cb] = data => { end(); resolve(data); };
      s.onerror = () => { end(); reject(new Error("network")); };
      s.src = `${url}&callback=${cb}`;
      document.head.appendChild(s);
    });
  }

  const makeURL = params => `${SITE.apiUrl}?${new URLSearchParams(SITE.sheetId ? { ...params, sheetId: SITE.sheetId } : params)}`;

  function readCache() {
    const c = store.get(KEYS.cache, null);
    return c && Array.isArray(c.books) ? c : null;
  }
  // 화면에서 바뀐 것만 고쳐 둡니다. 서버에서 받은 시각(at)은 그대로 둡니다
  function writeCache(books) {
    const c = readCache() || { at: 0 };
    store.set(KEYS.cache, { ...c, books });
  }
  // 등록에 성공한 책을 저장본에 넣어, 서가로 돌아가면 바로 보이게 합니다
  function addToCache(raw) {
    const c = readCache();
    if (c && !c.books.some(b => b.id === raw.id)) writeCache([...c.books, toBook(raw)]);
  }

  // 공지와 쇼윈도 책: 구글 시트의 '설정' 탭이 먼저, 비어 있으면 config.js
  let settings = (readCache() || {}).settings || {};
  const setting = name => settings[name] || SITE[name];

  // 읽기: 실패하면 잠깐 쉬었다가(한꺼번에 몰리지 않게) 다른 방식으로 한 번 더 시도해도 안전합니다
  async function list() {
    const url = makeURL({ action: "list" });
    let data;
    try { data = await fetchJSON(url, 12000); } catch {
      await new Promise(r => setTimeout(r, 300 + Math.random() * 1200));
      data = await jsonp(url, 12000);
    }
    if (!data || !data.ok || !Array.isArray(data.books)) throw new Error("bad response");
    const books = data.books.map(toBook);
    settings = data.settings || {};
    store.set(KEYS.cache, { at: Date.now(), books, settings });
    showNotice();
    return books;
  }

  // 방금 받아 둔 목록이 있으면 서버에 다시 묻지 않습니다
  async function recentList(minutes = 10) {
    const c = readCache();
    const age = c ? Date.now() - c.at : -1;
    return age >= 0 && age < minutes * 6e4 ? c.books : list();
  }

  // 쓰기: 자동으로 다시 보내지 않습니다(중복 등록 방지).
  // 응답이 끊기면 목록을 다시 읽어 저장됐는지 landed()로 확인합니다.
  async function write(params, landed) {
    if (demo) { await new Promise(r => setTimeout(r, 300)); return { ok: true, demo: true }; }
    let res;
    try {
      res = await fetchJSON(makeURL(params), 15000);
    } catch (err) {
      if (landed) {
        const books = await list().catch(() => null);
        if (books && landed(books)) return { ok: true };
      }
      throw new Error("서버 응답을 확인하지 못했어요. 인터넷 연결을 확인하고 잠시 뒤 다시 시도해 주세요.");
    }
    if (!res || !res.ok) throw new Error((res && res.message) || "저장하지 못했어요. 잠시 뒤 다시 시도해 주세요.");
    return res;
  }

  // 책 표지. by를 주면 추천인을 적은 띠지를 두릅니다
  function cover(title, cat, by = "") {
    const { cover: c, ink } = catOf(cat);
    const full = String(title || "");
    const short = full.length > 34 ? full.slice(0, 33) + "…" : full;
    const size = short.length <= 6 ? "s1" : short.length <= 13 ? "s2" : "s3";
    return `<span class="bk ${size}" style="--c:${c};--t:${ink}" aria-hidden="true"><span class="name">${esc(short)}</span>${by ? `<span class="obi"><b>${esc(by)}</b>추천</span>` : ""}</span>`;
  }

  // 간판 글꼴: 제목에 실제로 쓰인 글자만 내려받습니다. 제목 문구를 바꾸면 저절로 따라갑니다
  function loadSignFont() {
    const text = [...document.querySelectorAll(".brand,main h1,main h2")].map(el => el.textContent).join("");
    const chars = [...new Set(text.replace(/\s/g, ""))].sort().join("");
    const link = document.createElement("link");
    link.rel = "stylesheet";
    link.href = "https://fonts.googleapis.com/css2?family=Do+Hyeon&display=swap&text=" + encodeURIComponent(chars);
    document.head.appendChild(link);
  }

  function showNotice() {
    const text = setting("notice");
    let p = $("notice");
    if (!text) return p && p.remove();
    if (!p) {
      p = document.createElement("p");
      p.id = "notice";
      document.body.prepend(p);
    }
    p.textContent = text;
  }

  let toastTimer;
  function toast(msg) {
    let el = $("toast");
    if (!el) {
      el = document.createElement("div");
      el.id = "toast";
      el.setAttribute("role", "status");
      document.body.appendChild(el);
    }
    // 열린 대화창 위에도 보이도록 옮겨 둡니다
    (document.querySelector("dialog[open]") || document.body).appendChild(el);
    el.textContent = msg;
    el.classList.add("show");
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => el.classList.remove("show"), 3200);
  }

  async function copy(text) {
    try { await navigator.clipboard.writeText(text); return true; } catch {}
    const ta = document.createElement("textarea");
    ta.value = text;
    ta.style.cssText = "position:fixed;opacity:0";
    (document.querySelector("dialog[open]") || document.body).appendChild(ta);
    ta.select();
    let ok = false;
    try { ok = document.execCommand("copy"); } catch {}
    ta.remove();
    return ok;
  }

  function saveFile(blob, name) {
    const a = document.createElement("a");
    a.href = URL.createObjectURL(blob);
    a.download = name;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(a.href), 2000);
  }

  if (demo) document.documentElement.classList.add("demo");
  showNotice();
  loadSignFont();

  return { KEYS, CAT_NAMES, catOf, $, esc, store, voterId, today, safeURL, list, recentList, write, readCache, writeCache, addToCache, setting, cover, toast, copy, saveFile };
})();
