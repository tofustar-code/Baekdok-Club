/* 책 추천: 새 책 등록과 내가 추천한 책 고치기(?edit=책ID) */
{
  const { $, store, KEYS, CAT_NAMES } = BD;
  const FIELDS = ["title", "bookUrl", "category", "description"];
  const params = new URLSearchParams(location.search), editId = params.get("edit");
  const fillCats = () => {
    const cur = $("category").value;
    $("category").length = 1;
    CAT_NAMES.forEach(c => $("category").add(new Option(c, c)));
    $("category").value = CAT_NAMES.includes(cur) ? cur : "";
  };
  fillCats();

  let known = (BD.readCache() || { books: [] }).books;
  const norm = s => String(s).replace(/\s+/g, "").toLowerCase();
  const val = id => $(id).value.trim();

  function refresh() {
    const title = val("title"), url = BD.safeURL(val("bookUrl")), me = BD.account && BD.account.member;
    const same = known.find(b => b.id !== editId && ((title && norm(b.title) === norm(title)) || (url && b.url === url)));
    $("dup").hidden = !same;
    if (same) $("dup").textContent = `『${same.title}』은(는) ${same.nick} 님이 이미 추천한 책입니다. 다른 이유로 추천하고 싶다면 그대로 등록해도 됩니다.`;
    $("urlWarn").hidden = !/\/search|[?&](keyword|query|searchword)=/i.test(url);
    $("counter").textContent = `${$("description").value.length} / 300자`;
    $("cover").innerHTML = BD.cover(title || "책 제목", val("category"));
    $("pTitle").textContent = title || "책 제목";
    $("pBy").textContent = me ? `${me.cohort} ${me.nick} 추천` : "";
    $("need").hidden = !!me;
    BD.loadType("BD Book", 700, title || "책 제목");
  }

  // 새로 쓰던 내용은 이 브라우저에 잠시 저장해 둡니다
  let filled = false;
  function fillEdit() {
    const b = known.find(x => x.id === editId);
    if (!editId || filled || !b) return;
    filled = true;
    $("title").value = b.title; $("bookUrl").value = b.url; $("category").value = b.cat; $("description").value = b.desc;
  }
  if (editId) {
    $("pageTitle").textContent = "추천한 책 고치기";
    $("submit").textContent = "고친 내용 저장";
    $("clear").hidden = true;
    fillEdit();
  } else {
    const draft = store.get(KEYS.draft, {});
    FIELDS.forEach(id => { if (draft[id]) $(id).value = draft[id]; });
  }

  let timer;
  $("form").addEventListener("input", () => {
    if (!editId) store.set(KEYS.draft, Object.fromEntries(FIELDS.map(id => [id, $(id).value])));
    $("msg").textContent = "";
    clearTimeout(timer);
    timer = setTimeout(refresh, 150);
  });
  function reset() {
    store.del(KEYS.draft);
    $("form").reset();
    refresh();
  }
  $("clear").onclick = () => { if (confirm("쓰던 내용을 모두 지울까요?")) { reset(); $("msg").textContent = ""; } };
  $("needLogin").onclick = () => BD.asMember(() => {});
  $("kyobo").onclick = () => {
    const q = val("title");
    window.open(q ? `https://search.kyobobook.co.kr/search?keyword=${encodeURIComponent(q)}` : "https://www.kyobobook.co.kr/", "_blank", "noopener,noreferrer");
  };

  async function send() {
    if ($("submit").disabled) return;
    const url = BD.safeURL(val("bookUrl")), title = val("title"), by = BD.account.member.id;
    if (!title) { $("msg").textContent = "책 제목을 적어 주세요."; return; }
    if (!url) { $("msg").textContent = "도서 링크는 https:// 로 시작하는 주소여야 합니다."; $("bookUrl").focus(); return; }
    const data = { title, bookUrl: url, category: val("category"), description: val("description") };
    const already = new Set(known.map(b => b.id));
    $("submit").disabled = true;
    $("msg").textContent = "저장하고 있습니다.";
    try {
      if (editId) {
        await BD.write("editBook", { id: editId, ...data });
        BD.writeCache(known.map(b => b.id === editId ? { ...b, title, url, cat: data.category, desc: data.description } : b));
        location.href = "index.html#book=" + encodeURIComponent(editId);
        return;
      }
      const res = await BD.write("submit", data, list => list.some(b => !already.has(b.id) && b.title === title && b.by === by));
      if (res.book) BD.addToCache(res.book);
      known = (BD.readCache() || { books: known }).books;
      reset();
      $("msg").innerHTML = '서가에 꽂았습니다. <a href="index.html#books">서가에서 보기</a>';
    } catch (err) {
      $("msg").textContent = `${err.message} 쓴 내용은 그대로 남아 있습니다.`;
    } finally { $("submit").disabled = false; }
  }
  $("form").addEventListener("submit", e => { e.preventDefault(); BD.asMember(send); });
  document.addEventListener("account", refresh);

  refresh();
  BD.recentList().then(b => { known = b; fillCats(); fillEdit(); refresh(); }).catch(() => {});
}
