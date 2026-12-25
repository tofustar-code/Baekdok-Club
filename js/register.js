/* 추천 도서 등록 */
{
  const { $, store, KEYS, CAT_NAMES } = BD;
  const FIELDS = ["title", "bookUrl", "category", "cohort", "nickname", "description"];

  CAT_NAMES.forEach(c => $("category").add(new Option(c, c)));
  $("cohort").add(new Option("선생님", "선생님"));
  for (let gen = SITE.cohortFrom; gen <= SITE.cohortTo; gen++) $("cohort").add(new Option(`${gen}기 (${1972 + gen}년 입학)`, `${gen}기`));

  let known = (BD.readCache() || { books: [] }).books;
  const norm = s => String(s).replace(/\s+/g, "").toLowerCase();
  const val = id => $(id).value.trim();

  function refresh() {
    const title = val("title"), url = BD.safeURL(val("bookUrl"));
    const same = known.find(b => (title && norm(b.title) === norm(title)) || (url && b.url === url));
    $("dup").hidden = !same;
    if (same) $("dup").textContent = `『${same.title}』은(는) ${same.nick} 님이 이미 추천한 책입니다. 다른 이유로 추천하고 싶다면 그대로 등록해도 됩니다.`;
    $("urlWarn").hidden = !/\/search|[?&](keyword|query|searchword)=/i.test(url);
    $("counter").textContent = `${$("description").value.length} / 300자`;
    $("cover").innerHTML = BD.cover(title || "책 제목", val("category"), [val("cohort"), val("nickname")].filter(Boolean).join(" ") || "닉네임");
    $("pTitle").textContent = title || "책 제목";
    $("pWhy").textContent = val("description") || "추천 이유를 쓰면 책 옆 카드에 이렇게 보입니다.";
  }

  const draft = store.get(KEYS.draft, {}) || {};
  FIELDS.forEach(id => { if (draft[id]) $(id).value = draft[id]; });
  const want = new URLSearchParams(location.search).get("cat");
  if (CAT_NAMES.includes(want)) $("category").value = want;

  $("form").addEventListener("input", () => {
    store.set(KEYS.draft, Object.fromEntries(FIELDS.map(id => [id, $(id).value])));
    $("msg").textContent = "";
    refresh();
  });

  function reset() {
    store.del(KEYS.draft);
    $("form").reset();
    refresh();
  }
  $("clear").onclick = () => { if (confirm("쓰던 내용을 모두 지울까요?")) { reset(); $("msg").textContent = ""; } };

  $("kyobo").onclick = () => {
    const q = val("title");
    window.open(q ? `https://search.kyobobook.co.kr/search?keyword=${encodeURIComponent(q)}` : "https://www.kyobobook.co.kr/", "_blank", "noopener,noreferrer");
  };

  $("form").addEventListener("submit", async e => {
    e.preventDefault();
    if ($("website").value || $("submit").disabled) return;
    const url = BD.safeURL(val("bookUrl"));
    const title = val("title"), nick = val("nickname");
    if (!title || !nick) { $("msg").textContent = "책 제목과 닉네임을 적어 주세요."; return; }
    if (!url) { $("msg").textContent = "도서 링크는 https:// 로 시작하는 주소여야 합니다."; $("bookUrl").focus(); return; }

    $("submit").disabled = true;
    $("msg").textContent = "서가에 꽂고 있습니다…";
    const already = new Set(known.map(b => b.id));
    try {
      const res = await BD.write({
        action: "submit", cohort: val("cohort"), student: nick, nickname: nick,
        category: val("category"), theme: val("category"), title, description: val("description"),
        bookUrl: url, kyoboUrl: url, url
      }, list => list.some(b => !already.has(b.id) && b.title === title && b.nick === nick));
      if (res.demo) {
        $("msg").textContent = "연습 모드: 정상 작동합니다. 실제 시트에는 등록하지 않았습니다.";
      } else {
        reset();
        $("msg").innerHTML = `등록했습니다. <a href="index.html#books">서가에서 보기</a>`;
        if (res.book) BD.addToCache(res.book);
        known = await (res.book ? BD.readCache()?.books : BD.list().catch(() => null)) || known;
      }
    } catch (err) {
      $("msg").textContent = `${err.message} 쓴 내용은 그대로 남아 있습니다.`;
    } finally { $("submit").disabled = false; }
  });

  refresh();
  BD.recentList().then(b => { known = b; refresh(); }).catch(() => {});
}
