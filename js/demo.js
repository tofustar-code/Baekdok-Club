/* 연습 모드용 가짜 서버: 내 컴퓨터에서 열었을 때만 불러옵니다. 실제 서버(Code.gs)와 같은 요청을 흉내 내며,
   모든 내용은 이 브라우저에만 저장되고 두 시간 뒤 새로 시작합니다. 관리자 비밀번호는 아무 글자나 됩니다. */
window.DEMO = (() => {
  const KEY = "baekdok_demo_v1", { store, today } = BD;
  let db = store.get(KEY, null);
  if (!db || Date.now() - db.at > 72e5) db = null;
  const save = () => store.set(KEY, db);
  const uid = p => p + Date.now().toString(36) + Math.random().toString(36).slice(2, 6);
  const fail = (message, code) => { throw Object.assign(new Error(message), { code, known: true }); };
  const SAMPLE = [{ id: "s1", createdAt: "2026-12-02", cohort: "선생님", nickname: "예시", category: "소설/문학", title: "어린 왕자", description: "인터넷에 연결되지 않아 예시 책을 보여 드립니다.", bookUrl: "", likes: 0, comments: [] }];

  async function ready(fetchReal) {
    if (db) return;
    let real = null;
    try { real = await fetchReal(); } catch {}
    const books = real && real.ok ? real.books : SAMPLE;
    db = { at: Date.now(), settings: { notice: "", todayBook: "", joinCode: "" }, members: [], likes: [],
      books: books.map(({ comments, ...b }) => ({ ...b, by: b.by || "" })),
      comments: books.flatMap(b => b.comments.map(c => ({ ...c, id: c.id || uid("cm"), by: c.by || "", bookId: b.id }))) };
    save();
  }
  const list = async fetchReal => {
    await ready(fetchReal);
    const { joinCode, ...open } = db.settings;
    return { ok: true, settings: { ...open, needCode: !!joinCode },
      books: db.books.filter(b => !b.hidden).map(b => ({ ...b, comments: db.comments.filter(c => c.bookId === b.id && !c.hidden) })) };
  };

  const member = p => { const m = db.members.find(x => "t_" + x.id === p.token); return !m ? fail("다시 로그인해 주세요.", "login") : m.stopped ? fail("이용이 정지된 계정입니다.", "login") : m; };
  const session = m => ({ token: "t_" + m.id, member: { id: m.id, nick: m.nick, cohort: m.cohort }, liked: db.likes.filter(l => l[1] === m.id).map(l => l[0]) });
  const get = (kind, id) => db[kind].find(x => x.id === id) || fail("찾을 수 없습니다.");
  const own = (kind, p) => { const x = get(kind, p.id); return x.by === member(p).id ? x : fail("내가 쓴 글만 고치거나 지울 수 있습니다."); };
  const drop = (kind, id) => { db[kind] = db[kind].filter(x => x.id !== id); if (kind === "books") db.comments = db.comments.filter(c => c.bookId !== id); };
  const fields = p => ({ title: p.title, category: p.category, description: p.description, bookUrl: p.bookUrl });
  const admin = p => p.token === "admin" || fail("다시 로그인해 주세요.", "login");
  const flip = (kind, p) => { admin(p); const x = get(kind, p.id); if (p.op === "delete") drop(kind, p.id); else if (p.op === "save") Object.assign(x, fields(p)); else if (p.op === "category") x.category = p.category; else x.hidden = p.op === "hide"; };

  const actions = {
    signup(p) {
      if (db.settings.joinCode && p.code !== db.settings.joinCode) fail("가입 코드가 맞지 않습니다.");
      if (db.members.some(m => m.nick === p.nick)) fail("이미 쓰고 있는 닉네임입니다. 다른 닉네임을 골라 주세요.");
      const m = { id: uid("m"), nick: p.nick, cohort: p.cohort, joined: today(), pin: p.pin };
      db.members.push(m);
      return session(m);
    },
    login(p) { const m = db.members.find(x => x.nick === p.nick && x.pin === p.pin); return m ? session(m) : fail("닉네임이나 핀번호가 맞지 않습니다. (연습 모드에서는 새로 가입해 주세요)"); },
    changePin(p) { const m = member(p); if (m.pin !== p.pin) fail("지금 핀번호가 맞지 않습니다."); m.pin = p.newPin; return session(m); },
    submit(p) { const m = member(p), b = { id: uid("bk"), createdAt: today(), cohort: m.cohort, nickname: m.nick, ...fields(p), likes: 0, by: m.id }; db.books.push(b); return { book: { ...b, comments: [] } }; },
    editBook(p) { Object.assign(own("books", p), fields(p)); },
    deleteBook(p) { own("books", p); drop("books", p.id); },
    comment(p) { const m = member(p), c = { id: uid("cm"), bookId: p.bookId, nick: m.nick, text: p.text, date: today().replaceAll("-", "."), by: m.id }; db.comments.push(c); return { comment: c }; },
    deleteComment(p) { own("comments", p); drop("comments", p.id); },
    like(p) {
      const m = member(p), b = get("books", p.id), at = db.likes.findIndex(l => l[0] === p.id && l[1] === m.id);
      if (p.on && at < 0) { db.likes.push([p.id, m.id]); b.likes++; } else if (!p.on && at >= 0) { db.likes.splice(at, 1); b.likes--; }
      return { likes: b.likes };
    },
    adminLogin: () => ({ token: "admin" }),
    adminData(p) { admin(p); return JSON.parse(JSON.stringify({ books: db.books, comments: db.comments, members: db.members.map(({ pin, ...m }) => m), settings: db.settings, server: 4 })); },
    adminBook: p => flip("books", p),
    adminComment: p => flip("comments", p),
    adminBulk(p) {
      admin(p);
      const work = actions[{ books: "adminBook", comments: "adminComment", members: "adminMember" }[p.kind]];
      return { results: p.list.map(x => { try { return { ok: true, ...work({ ...x, token: p.token }) }; } catch (err) { if (!err.known) throw err; return { ok: false, message: err.message }; } }) };
    },
    adminPassword(p) { admin(p); return { token: "admin" }; },
    adminMember(p) {
      admin(p);
      if (p.op === "add") {
        if (db.members.some(m => m.nick === p.nick)) fail("이미 쓰고 있는 닉네임입니다.");
        const pin = String(2050 + Math.floor(Math.random() * 7000)), m = { id: uid("m"), nick: p.nick, cohort: p.cohort, joined: today(), stopped: false };
        db.members.push({ ...m, pin });
        return { member: m, pin };
      }
      const m = get("members", p.id);
      if (p.op === "delete") drop("members", p.id);
      else if (p.op === "resetPin") return { pin: m.pin = String(2050 + Math.floor(Math.random() * 7000)) };
      else if (p.op === "save") { Object.assign(m, { nick: p.nick, cohort: p.cohort }); db.books.forEach(b => { if (b.by === m.id) Object.assign(b, { nickname: p.nick, cohort: p.cohort }); }); db.comments.forEach(c => { if (c.by === m.id) c.nick = p.nick; }); }
      else m.stopped = p.op === "stop";
    },
    adminSettings(p) { admin(p); const { token, action, ...rest } = p; db.settings = { ...db.settings, ...rest }; return { settings: db.settings }; }
  };
  async function run(p) {
    await new Promise(r => setTimeout(r, 250));
    if (!db) await BD.list();
    try { const out = actions[p.action](p); save(); return { ok: true, ...out }; }
    catch (err) { if (!err.known) throw err; return { ok: false, message: err.message, code: err.code }; }
  }
  return { list, run };
})();
