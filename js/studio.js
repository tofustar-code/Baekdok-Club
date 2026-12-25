/* 학습자료 제작실: 요청문 만들기 → 답 붙여넣기 → 이미지·PDF */
{
  const { $, esc } = BD;
  const params = new URLSearchParams(location.search);
  let kind = KINDS[params.get("kind")] ? params.get("kind") : "carousel";
  let books = [], canvases = [];

  /* ---------- 입력 ---------- */
  function renderKinds() {
    $("kinds").innerHTML = Object.keys(KINDS).map(k =>
      `<button type="button" data-kind="${k}" aria-pressed="${k === kind}">${kindIcon(k)}${KINDS[k].name}</button>`).join("");
  }
  function clearPages() {
    canvases = [];
    $("pages").innerHTML = "";
    $("msg").textContent = "";
    $("pdf").disabled = $("png").disabled = true;
  }
  function renderPrompt() {
    const b = books.find(x => x.id === $("book").value);
    $("prompt").value = `너는 중학생 대상 독서·학습 콘텐츠 디자이너야. 다음 도서를 바탕으로 ${KINDS[kind].name} 자료를 한국어로 만들어 줘.

도서명: ${$("bookTitle").value.trim() || "(제목 없음)"}${b ? `\n분야: ${b.cat}` : ""}
책 소개와 메모: ${$("source").value.trim() || "제공된 정보 없음"}

제작 지침: ${KINDS[kind].guide}.
- 중학생이 이해하기 쉬운 정확하고 간결한 표현을 사용해.
- 책에 없는 사실이나 인용문을 지어내지 말고, 불확실한 내용은 표시해.
- 책의 문장을 길게 옮기지 말고 핵심을 자기 말로 요약해.
- 제작 안내나 서론 없이 완성된 학습자료만 출력해.`;
  }
  function pick(id) {
    const b = books.find(x => x.id === id);
    $("book").value = b ? id : "";
    if (b) { $("bookTitle").value = b.title; $("source").value = b.desc; }
    renderPrompt();
  }
  function setBooks(list) {
    const cur = $("book").value;
    books = list;
    $("book").innerHTML = `<option value="">직접 입력</option>` + books.map(b => `<option value="${esc(b.id)}">${esc(b.title)} (${esc(b.nick)})</option>`).join("");
    if (books.some(b => b.id === cur)) $("book").value = cur;
    else if (!$("bookTitle").value && params.get("book")) pick(params.get("book"));
  }

  $("kinds").onclick = e => {
    const btn = e.target.closest("[data-kind]");
    if (!btn) return;
    kind = btn.dataset.kind;
    renderKinds(); renderPrompt(); clearPages();
    $("kinds").querySelector(`[data-kind=${kind}]`).focus();
  };
  $("book").onchange = e => { pick(e.target.value); clearPages(); };
  $("bookTitle").oninput = () => { renderPrompt(); clearPages(); };
  $("source").oninput = renderPrompt;
  $("answer").oninput = clearPages;

  async function copyPrompt(open) {
    // 팝업 차단을 피하려고 누른 즉시 창을 엽니다
    const copying = BD.copy($("prompt").value);
    if (open) window.open("https://chatgpt.com/", "_blank", "noopener,noreferrer");
    BD.toast(await copying ? "요청문을 복사했습니다. ChatGPT에 붙여넣어 주세요." : "복사하지 못했습니다. ‘요청문 보기’를 열어 직접 복사해 주세요.");
  }
  $("copyOpen").onclick = () => copyPrompt(true);
  $("copyOnly").onclick = () => copyPrompt(false);

  /* ---------- 답 읽기 ---------- */
  const clean = s => s.replace(/^\s*(#{1,6}\s+|[-*•]\s+|>\s+)/, "").replace(/\*\*|__|`/g, "").trim();
  const isHead = s => /^\s*#{1,6}\s+/.test(s) || /^\s*\*\*[^*]+\*\*:?\s*$/.test(s);
  const linesOf = s => s.split("\n").filter(x => x.trim() && !/^\s*(-{3,}|\*{3,}|```.*)\s*$/.test(x));
  // 줄 맨 앞의 표시만 인정합니다(글 중간의 '3장', '장면 2'는 구분으로 보지 않음)
  const MARK = {
    carousel: /^[^\p{L}\p{N}]*(슬라이드\s*\d+|\d+\s*장)(?![\p{L}\p{N}])/u,
    comics: /^[^\p{L}\p{N}]*(\d+\s*컷|컷\s*\d+|장면\s*\d+)(?![\p{L}\p{N}])/u,
    flashcards: /^[^\p{L}\p{N}]*(카드\s*\d+(?![\p{L}\p{N}])|앞면[^\p{L}\p{N}]*[:：])/u
  };
  function chunks(raw) {
    let parts = raw.split(/^\s*-{3,}\s*$/m).map(linesOf).filter(p => p.length);
    if (parts.length > 1 || !MARK[kind]) return parts;
    // 구분선이 없으면 '슬라이드 1', '1컷', '앞면:' 같은 표시로 나눕니다
    const out = [];
    (parts[0] || []).forEach(l => {
      const start = MARK[kind].test(l) && !(kind === "flashcards" && /앞면/.test(l) && out.length && out.at(-1).length === 1 && /카드/.test(out.at(-1)[0]));
      if (start || !out.length) out.push([l]); else out.at(-1).push(l);
    });
    return out;
  }

  /* ---------- 그리기 (1200 × 1600) ---------- */
  const W = 1200, H = 1600, INK = "#1c2723", RED = "#c23b2c", YEL = "#ffd95a", IND = "#17463a", MIST = "#e9f0ea";
  const FONT = `"Apple SD Gothic Neo","Malgun Gothic","Noto Sans KR",sans-serif`;   // 기기에 있는 글꼴
  const font = (size, bold) => `${bold ? 700 : 400} ${size}px ${FONT}`;

  function wrap(g, text, width) {
    const out = [];
    let line = "";
    for (const word of text.split(/(?<=\s)/)) {
      if (g.measureText((line + word).trimEnd()).width <= width) { line += word; continue; }
      if (line.trim()) out.push(line.trimEnd());
      line = "";
      for (const ch of word) {                       // 한 낱말이 줄보다 길 때만 글자 단위로
        if (g.measureText(line + ch).width > width && line) { out.push(line); line = ""; }
        line += ch;
      }
    }
    if (line.trim()) out.push(line.trimEnd());
    return out;
  }
  // 상자 안에 다 들어갈 때까지 글자를 줄여 그립니다(내용을 자르지 않음)
  function box(g, items, x, y, w, h, max, { center, color = INK } = {}) {
    let size = max, rows;
    for (; size >= 10; size -= 1) {
      rows = items.flatMap(it => {
        g.font = font(size, it.b);
        return wrap(g, it.t, w).map((t, i, a) => ({ t, b: it.b, gap: i === a.length - 1 ? size * .35 : 0 }));
      });
      if (rows.reduce((s, r) => s + size * 1.4 + r.gap, 0) <= h) break;
    }
    const total = rows.reduce((s, r) => s + size * 1.4 + r.gap, 0);
    let cy = center ? y + Math.max(0, (h - total) / 2) : y;
    g.fillStyle = color;
    g.textAlign = center ? "center" : "left";
    rows.forEach(r => {
      g.font = font(size, r.b);
      g.fillText(r.t, center ? x + w / 2 : x, cy + size * 1.08);
      cy += size * 1.4 + r.gap;
    });
    g.textAlign = "left";
  }
  function sheet(heading) {
    const c = document.createElement("canvas");
    c.width = W; c.height = H;
    const g = c.getContext("2d");
    g.fillStyle = "#fff"; g.fillRect(0, 0, W, H);
    g.fillStyle = YEL; g.fillRect(0, 0, W, 210);
    // 머리띠 오른쪽의 책 세 권
    [[1052, 120, RED], [1088, 150, IND], [1126, 104, "#80502f"]].forEach(([x, h, c]) => { g.fillStyle = c; g.fillRect(x, 210 - h, 33, h); g.fillStyle = "#fff"; g.fillRect(x, 226 - h, 33, 4); });
    box(g, [{ t: heading, b: 1 }], 80, 40, 940, 130, 54, { center: false });
    return { c, g };
  }

  function drawText(parts) {            // 카드뉴스, 필기 노트
    const out = [];
    parts.forEach(p => {
      const head = clean(p[0]);
      const body = p.length > 1 ? p.slice(1) : p;
      const size = kind === "notes" ? 32 : 42;
      let page, y;
      const fresh = () => {
        page = sheet(head); out.push(page.c); y = 300;
        if (kind === "notes") {
          page.g.strokeStyle = "#cbd8d0"; page.g.lineWidth = 2;
          for (let ly = 318; ly < 1500; ly += 58) { page.g.beginPath(); page.g.moveTo(80, ly); page.g.lineTo(1120, ly); page.g.stroke(); }
        }
      };
      fresh();
      body.forEach(raw => {
        const h = isHead(raw), lh = kind === "notes" ? 58 : size * 1.6;
        const style = () => { page.g.font = font(h ? size + 4 : size, h); page.g.fillStyle = h ? RED : INK; };
        style();
        const bullet = !h && /^\s*[-*•]\s/.test(raw);
        const rows = wrap(page.g, clean(raw), bullet ? 990 : 1030);
        if (y + (rows.length + (h ? 2 : 0)) * lh > 1480 && y > 300 && rows.length * lh < 1100) { fresh(); }
        rows.forEach((r, i) => {
          if (y > 1480) fresh();
          style();
          if (bullet && !i) { page.g.beginPath(); page.g.arc(92, y - size * .32 + 8, 7, 0, 7); page.g.fill(); }
          page.g.fillText(r, bullet ? 120 : 80, y + 8);
          y += lh;
        });
        if (kind !== "notes") y += h ? 6 : 24;
      });
    });
    return out;
  }

  function drawComics(parts) {
    const title = $("bookTitle").value.trim() || "컷 만화", out = [];
    for (let s = 0; s < parts.length; s += 4) {
      const { c, g } = sheet(title);
      out.push(c);
      parts.slice(s, s + 4).forEach((p, i) => {
        const x = 70 + (i % 2) * 540, y = 260 + Math.floor(i / 2) * 625;
        g.fillStyle = [MIST, "#fff", "#fff", MIST][i]; g.fillRect(x, y, 520, 600);
        g.strokeStyle = INK; g.lineWidth = 6; g.strokeRect(x, y, 520, 600);
        g.fillStyle = RED; g.fillRect(x, y, 86, 62);
        g.fillStyle = "#fff"; g.font = font(36, 1); g.textAlign = "center"; g.fillText(s + i + 1, x + 43, y + 44); g.textAlign = "left";
        box(g, p.map((l, j) => ({ t: clean(l), b: !j })), x + 32, y + 84, 456, 490, 31);
      });
    }
    return out;
  }

  function drawMindmap(parts) {
    const all = parts.flat();
    const center = clean(all[0] || "중심 주제");
    let rest = all.slice(1);
    const indent = l => l.match(/^\s*/)[0].length;
    // 가지: '##' 제목이 있으면 제목, 없으면 가장 덜 들여 쓴 줄
    const heads = rest.some(isHead), min = Math.min(...rest.map(indent));
    const groups = [];
    rest.forEach(l => {
      if ((heads ? isHead(l) : indent(l) === min) || !groups.length) groups.push([clean(l)]); else groups.at(-1).push(clean(l));
    });
    const out = [];
    for (let s = 0; s < Math.max(1, groups.length); s += 6) {
      const { c, g } = sheet($("bookTitle").value.trim() || center);
      out.push(c);
      const part = groups.slice(s, s + 6);
      const pos = part.map((_, i) => ({ x: i % 2 ? 745 : 70, y: 260 + Math.floor(i / 2) * 420 }));
      const rows = Math.ceil(part.length / 2), cy = 260 + (rows * 420 - 40) / 2;
      const colors = [IND, RED, "#31659f", "#66477a", "#8b5e34", "#6f7f2e"];
      g.lineWidth = 9;
      pos.forEach((p, i) => {
        g.strokeStyle = colors[i];
        g.beginPath(); g.moveTo(600, cy);
        const ex = i % 2 ? p.x : p.x + 385, ey = p.y + 190;
        g.bezierCurveTo(600, ey, 600, ey, ex, ey); g.stroke();
      });
      part.forEach((br, i) => {
        const { x, y } = pos[i];
        g.fillStyle = "#fff"; g.fillRect(x, y, 385, 380);
        g.strokeStyle = colors[i]; g.lineWidth = 5; g.strokeRect(x, y, 385, 380);
        g.fillStyle = colors[i]; g.fillRect(x, y, 385, 90);
        box(g, [{ t: br[0], b: 1 }], x + 16, y + 8, 353, 78, 34, { center: true, color: "#fff" });
        if (br.length > 1) box(g, br.slice(1).map(t => ({ t: "· " + t })), x + 26, y + 112, 335, 250, 28);
      });
      g.fillStyle = YEL; g.beginPath(); g.arc(600, cy, 128, 0, 7); g.fill();
      g.strokeStyle = INK; g.lineWidth = 6; g.stroke();
      box(g, [{ t: center, b: 1 }], 510, cy - 80, 180, 160, 36, { center: true });
    }
    return out;
  }

  function drawFlash(parts) {
    const cards = parts.map(p => {
      const ls = p.map(clean);
      const cut = ls.findIndex(l => /^(뒷면|답|정답|뜻)\s*[:：]/.test(l));
      const strip = l => l.replace(/^(앞면|질문|단어|뒷면|답|정답|뜻)\s*[:：]\s*/, "");
      const at = cut < 0 ? 1 : cut;
      const front = ls.slice(0, at).filter((l, i, a) => !(a.length > 1 && /^카드\s*\d+\W*$/.test(l)));
      return [front.map(strip), ls.slice(at).map(strip)];
    });
    const out = [];
    for (let s = 0; s < cards.length; s += 4) {
      const { c, g } = sheet($("bookTitle").value.trim() || "플래시카드");
      out.push(c);
      cards.slice(s, s + 4).forEach(([f, b], i) => {
        const y = 250 + i * 318;
        g.fillStyle = MIST; g.fillRect(70, y, 530, 296);
        g.strokeStyle = INK; g.lineWidth = 4; g.strokeRect(70, y, 1060, 296);
        g.setLineDash([12, 10]); g.beginPath(); g.moveTo(600, y); g.lineTo(600, y + 296); g.stroke(); g.setLineDash([]);
        box(g, f.map(t => ({ t, b: 1 })), 100, y + 20, 470, 256, 38, { center: true });
        box(g, b.map(t => ({ t })), 630, y + 20, 470, 256, 32, { center: true });
      });
    }
    return out;
  }

  $("make").onclick = () => {
    const raw = $("answer").value.replace(/\r/g, "").trim();
    if (!raw) { $("msg").textContent = "먼저 ChatGPT의 답을 붙여넣어 주세요."; $("answer").focus(); return; }
    clearPages();
    try {
      let parts = chunks(raw);
      if (!parts.length) { $("msg").textContent = "자료로 만들 내용을 찾지 못했습니다. 답 전체를 붙여넣었는지 확인해 주세요."; return; }
      if (kind === "notes") parts = [parts.flat()];
      canvases = kind === "comics" ? drawComics(parts) : kind === "mindmap" ? drawMindmap(parts) : kind === "flashcards" ? drawFlash(parts) : drawText(parts);
      canvases.forEach((c, i) => {
        const g = c.getContext("2d");
        g.fillStyle = "#52625b"; g.font = font(22);
        g.fillText(`백독도서관 · ${KINDS[kind].name}`, 80, 1562);
        g.textAlign = "right"; g.fillText(`${i + 1} / ${canvases.length}`, 1120, 1562); g.textAlign = "left";
      });
      $("pages").innerHTML = canvases.map((c, i) => `<img alt="학습자료 ${i + 1}쪽" src="${c.toDataURL("image/png")}">`).join("");
      $("pdf").disabled = $("png").disabled = false;
      $("msg").textContent = `${canvases.length}쪽을 만들었습니다.`;
    } catch (err) {
      console.error(err);
      clearPages();
      $("msg").textContent = "자료를 만들지 못했습니다. 답을 조금 줄여 다시 시도해 주세요.";
    }
  };

  /* ---------- 저장 ---------- */
  const fileName = () => `백독_${($("bookTitle").value.trim() || "학습자료").replace(/[\\/:*?"<>|]/g, "")}_${KINDS[kind].name}`;

  $("png").onclick = async () => {
    const list = canvases.slice(), name = fileName();
    for (let i = 0; i < list.length; i++) {
      const blob = await new Promise(r => list[i].toBlob(r, "image/png"));
      BD.saveFile(blob, `${name}_${i + 1}.png`);
      await new Promise(r => setTimeout(r, 350));    // 여러 장을 연달아 받을 때 빠지지 않도록
    }
  };

  function makePDF(list) {
    const enc = new TextEncoder(), out = [], offs = [];
    let at = 0;
    const put = d => { const b = typeof d === "string" ? enc.encode(d) : d; out.push(b); at += b.length; };
    const obj = (id, fn) => { offs[id] = at; put(`${id} 0 obj\n`); fn(); put("\nendobj\n"); };
    put("%PDF-1.4\n");
    obj(1, () => put("<< /Type /Catalog /Pages 2 0 R >>"));
    obj(2, () => put(`<< /Type /Pages /Kids [${list.map((_, i) => `${3 + i * 3} 0 R`).join(" ")}] /Count ${list.length} >>`));
    list.forEach((c, i) => {
      const id = 3 + i * 3;
      const jpg = Uint8Array.from(atob(c.toDataURL("image/jpeg", .92).split(",")[1]), ch => ch.charCodeAt(0));
      // A4에 비율을 지켜 가운데 배치
      const w = 595.28, h = w * H / W, draw = `q ${w} 0 0 ${h.toFixed(2)} 0 ${((841.89 - h) / 2).toFixed(2)} cm /Im0 Do Q`;
      obj(id, () => put(`<< /Type /Page /Parent 2 0 R /MediaBox [0 0 595.28 841.89] /Resources << /XObject << /Im0 ${id + 1} 0 R >> >> /Contents ${id + 2} 0 R >>`));
      obj(id + 1, () => { put(`<< /Type /XObject /Subtype /Image /Width ${W} /Height ${H} /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /DCTDecode /Length ${jpg.length} >>\nstream\n`); put(jpg); put("\nendstream"); });
      obj(id + 2, () => put(`<< /Length ${draw.length} >>\nstream\n${draw}\nendstream`));
    });
    const xref = at;
    put(`xref\n0 ${offs.length}\n0000000000 65535 f \n` + offs.slice(1).map(o => `${String(o).padStart(10, "0")} 00000 n \n`).join(""));
    put(`trailer\n<< /Size ${offs.length} /Root 1 0 R >>\nstartxref\n${xref}\n%%EOF`);
    return new Blob(out, { type: "application/pdf" });
  }
  $("pdf").onclick = () => BD.saveFile(makePDF(canvases), fileName() + ".pdf");

  renderKinds();
  setBooks((BD.readCache() || { books: [] }).books);
  renderPrompt();
  BD.recentList().then(setBooks).catch(() => { if (!books.length) BD.toast("서가를 불러오지 못했습니다. 책 제목을 직접 입력해 주세요."); });
}
