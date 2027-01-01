/* 백독도서관 공통 기능: 서버 통신, 책 표지, 알림. 모든 페이지가 함께 씁니다. (설정은 config.js) */
const BD = (() => {
  const V = new URL(document.currentScript.src).search;      // 파일 주소 뒤의 ?v= 값
  const KEYS = {
    cache: "baekdok_books_cache_v13",
    member: "baekdok_member_v1",      // 로그인 정보 { token, member, liked }
    draft: "baekdok_register_draft_v11",
    reads: "baekdok_reads_v1"
  };

  // 책 주제: 관리자 페이지에서 바꾼 것이 있으면 그것을, 없으면 config.js의 것을 씁니다
  let CATS = SITE.categories, lastCat = CATS[CATS.length - 1];
  const CAT_NAMES = CATS.map(c => c.name);
  function parseCats(text) {
    const lines = String(text || "").split("\n").map(l => l.trim()).filter(Boolean).slice(0, 30);
    const names = lines.map(l => l.split(":")[0].trim()), spare = SITE.categories.filter(c => !names.includes(c.name));
    const list = lines.map((l, i) => {
      const same = SITE.categories.find(c => c.name === names[i]), look = same || spare.shift() || SITE.categories[i % SITE.categories.length];
      const words = l.includes(":") ? l.slice(l.indexOf(":") + 1).split(",").map(w => w.trim()).filter(Boolean) : same ? same.words : [names[i]];
      return { name: names[i], cover: look.cover, ink: look.ink, words };
    }).filter((c, i) => c.name && names.indexOf(c.name) === i);
    return list.length ? list : SITE.categories;
  }
  function useCats(text) {
    CATS = parseCats(text);
    lastCat = CATS[CATS.length - 1];
    CAT_NAMES.splice(0, CAT_NAMES.length, ...CATS.map(c => c.name));
  }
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

  function today() {
    const d = new Date();
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
  }

  // 올린 지 7일이 안 된 책과 댓글에 붙는 'new'. 날짜는 2026-12-27이나 2026.12.27
  function newTag(day) {
    const n = (Date.parse(today()) - Date.parse(String(day).slice(0, 10).replace(/\./g, "-"))) / 864e5;
    return n >= 0 && n < 7 ? ' <span class="new">new</span>' : "";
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

  const toComment = c => ({
    id: String(c.id || ""),
    by: String(c.by || ""),
    nick: String(c.nick || "익명독자"),
    text: String(c.text || ""),
    date: String(c.date || "")
  });

  // 시트에서 온 한 줄을 화면에서 쓰는 한 가지 모양으로 정리
  function toBook(b) {
    const url = safeURL(b.bookUrl);
    const cohort = String(b.cohort || "").trim();
    return {
      id: String(b.id || url || `${cohort}_${b.nickname}_${b.title}`).trim(),
      title: String(b.title || "제목 미입력 도서").trim(),
      nick: String(b.nickname || "백독회원").trim(),
      cohort,
      cat: category(b.category),
      desc: String(b.description || "").trim(),
      url,
      created: String(b.createdAt || ""),
      by: String(b.by || ""),
      likes: Math.max(0, Number(b.likes) || 0),
      comments: (Array.isArray(b.comments) ? b.comments : []).map(toComment)
    };
  }

  async function fetchJSON(url, ms, body) {
    const ctl = new AbortController();
    const timer = setTimeout(() => ctl.abort(), ms);
    try {
      const res = await fetch(url, {
        credentials: "omit", cache: "no-store", signal: ctl.signal,
        ...(body && { method: "POST", body: JSON.stringify(body) })   // 핀번호가 주소에 남지 않도록 본문으로 보냄
      });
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

  function readCache() {
    const c = store.get(KEYS.cache, null);
    return c && Array.isArray(c.books) ? c : null;
  }
  // 화면에서 바뀐 것만 고쳐 둡니다. 서버에서 받은 시각(at)은 그대로 둡니다
  function writeCache(books) {
    const c = readCache() || { at: 0 };
    store.set(KEYS.cache, { ...c, books, tag: "" });     // 내용이 달라졌으니 다음에는 서버에서 모두 받습니다
  }
  // 등록에 성공한 책을 저장본에 넣어, 서가로 돌아가면 바로 보이게 합니다
  function addToCache(raw) {
    const c = readCache();
    if (c && !c.books.some(b => b.id === raw.id)) writeCache([...c.books, toBook(raw)]);
  }

  // 관리자 페이지의 설정(공지, 오늘의 책, 가입 코드 필요 여부)
  let settings = (readCache() || {}).settings || {};
  const setting = name => settings[name] || "";
  useCats(setting("categories"));

  // 읽기: 실패하면 잠깐 쉬었다가(한꺼번에 몰리지 않게) 다른 방식으로 한 번 더 시도해도 안전합니다
  async function list() {
    const c = readCache(), url = SITE.apiUrl + "?action=list" + (c && c.tag ? "&have=" + encodeURIComponent(c.tag) : "");
    let data;
    if (demo) data = await (await practice()).list(() => fetchJSON(url, 12000));
    else try { data = await fetchJSON(url, 12000); } catch {
      await new Promise(r => setTimeout(r, 300 + Math.random() * 1200));
      data = await jsonp(url, 12000);
    }
    if (data && data.same && c) {                       // 이 기기에 받아 둔 목록이 가장 새것입니다
      store.set(KEYS.cache, { ...c, at: Date.now() });
      return c.books;
    }
    if (!data || !data.ok || !Array.isArray(data.books)) throw new Error("bad response");
    settings = data.settings || {};
    useCats(setting("categories"));
    const books = data.books.map(toBook);
    store.set(KEYS.cache, { at: Date.now(), tag: data.tag || "", books, settings });
    showNotice(); dress();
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
  async function write(action, data = {}, landed) {
    let res;
    try {
      const body = { token: (account || {}).token, ...data, action };
      res = demo ? await (await practice()).run(body) : await fetchJSON(SITE.apiUrl, action === "adminBulk" ? 120000 : 25000, body);
    } catch (err) {
      if (landed) {
        const books = await list().catch(() => null);
        if (books && landed(books)) return { ok: true };
      }
      throw Object.assign(new Error("서버 응답을 확인하지 못했습니다. 인터넷 연결을 확인하고 잠시 뒤 다시 시도해 주세요."), { code: "network" });
    }
    if (res && res.ok) return res;
    const err = new Error((res && res.message) || "저장하지 못했습니다. 잠시 뒤 다시 시도해 주세요.");
    err.code = res && res.code;
    if (err.code === "login" && !data.token) setAccount(null);
    throw err;
  }

  // 연습 모드: 가짜 서버를 불러와 이 브라우저 안에서만 저장합니다
  let practicing;
  function practice() {
    // '||=' 같은 새 문법은 오래된 태블릿에서 파일 전체를 멈추게 하므로 이 파일에서는 쓰지 않습니다
    practicing = practicing || new Promise((resolve, reject) => {
      const s = document.createElement("script");
      s.src = "js/demo.js" + V;
      s.onload = () => resolve(window.DEMO);
      s.onerror = reject;
      document.head.appendChild(s);
    });
    return practicing;
  }

  // 로그인한 회원. 바뀌면 화면에 알립니다
  let account = store.get(KEYS.member, null);
  function setAccount(next) {
    account = next && next.token ? { token: next.token, member: next.member, liked: next.liked || [] } : null;
    if (account) store.set(KEYS.member, account); else store.del(KEYS.member);
    document.dispatchEvent(new Event("account"));
  }

  // 책 표지
  function cover(title, cat) {
    const { cover: c, ink } = catOf(cat);
    const full = String(title || "");
    const short = full.length > 34 ? full.slice(0, 33) + "…" : full;
    const size = short.length <= 6 ? "s1" : short.length <= 13 ? "s2" : "s3";
    return `<span class="bk ${size}" style="--c:${c};--t:${ink}" aria-hidden="true"><span class="name">${esc(short)}</span></span>`;
  }

  // 명조 글꼴: 화면에 실제로 쓰인 글자만 내려받아 가볍습니다. 실패하면 기기에 있는 글꼴로 보입니다
  const loaded = {};
  async function loadType(family, weight, text) {
    const chars = [...new Set(text.replace(/\s/g, ""))].sort().slice(0, 500).join("");
    if (!chars || loaded[family] === chars) return;
    loaded[family] = chars;
    try {
      const face = async src => document.fonts.add(await new FontFace(family, src, { weight: String(weight) }).load());
      // 한 번 받은 글꼴은 기기에 보관해 다음부터 바로 씁니다
      const key = new URL("font/" + encodeURIComponent(family) + "?" + encodeURIComponent(chars), location.href).href;
      const box = window.caches ? await caches.open("baekdok-fonts").catch(() => null) : null, kept = box && await box.match(key);
      if (kept) return await face(await kept.arrayBuffer());
      const css = await (await fetch(`https://fonts.googleapis.com/css2?family=Nanum+Myeongjo:wght@${weight}&text=${encodeURIComponent(chars)}`)).text();
      const file = await (await fetch(css.match(/url\(([^)]+)\)/)[1])).arrayBuffer();
      await face(file.slice(0));
      if (!box) return;
      const same = (await box.keys()).filter(k => k.url.split("?")[0] === key.split("?")[0]);
      await Promise.all(same.slice(0, Math.max(0, same.length - 5)).map(k => box.delete(k)));     // 글자 묶음이 바뀌므로 여섯 벌까지만 둡니다
      await box.put(key, new Response(file));
    } catch {}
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

  // 관리자 페이지에서 바꾼 밴드 주소, 안내 글, 숨긴 부분을 화면에 입힙니다
  const hides = name => setting("hide").split(",").map(s => s.trim()).includes(name);
  function dress() {
    const band = safeURL(setting("bandUrl"));
    document.querySelectorAll("[data-band]").forEach(a => { if (band) a.href = band; });
    document.querySelectorAll("[data-text]").forEach(el => {
      if (el.dataset.first === undefined) el.dataset.first = el.textContent;
      el.textContent = setting(el.dataset.text) || el.dataset.first;
    });
    document.querySelectorAll("[data-part]").forEach(el => { el.hidden = hides(el.dataset.part); });
  }

  // 화면을 오래 두었다가 돌아오면 새 내용을 받습니다
  function onReturn(run, minutes = 10) {
    let left = 0;
    document.addEventListener("visibilitychange", () => {
      if (document.hidden) left = Date.now();
      else if (left && Date.now() - left > minutes * 6e4 && !document.querySelector("dialog[open]")) { left = 0; run(); }
    });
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
  showNotice(); dress();
  const headType = () => loadType("BD Head", 700, [...document.querySelectorAll(".brand,main h1,main h2,.ask")].map(el => el.textContent).join("") + "로그인 회원가입 내 계정 현황 책 댓글 회원 설정 점검과 백업 추천한 책 고치기 정보 새 핀번호 한꺼번에");
  headType();

  return {
    KEYS, CAT_NAMES, useCats, onReturn, $, esc, store, demo, today, newTag, safeURL, toBook, toComment, list, recentList, write, readCache, writeCache, addToCache,
    V, hides, setting, setAccount, cover, loadType, headType, toast, copy, saveFile,
    get account() { return account; }
  };
})();
