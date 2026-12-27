/* 회원: 가입, 로그인, 핀번호 바꾸기 창. 핀번호는 어디에도 저장하지 않고 서버로만 보냅니다 */
{
  const { $, esc } = BD;
  const dlg = document.createElement("dialog");
  dlg.id = "member";
  dlg.setAttribute("aria-labelledby", "mTitle");
  document.body.append(dlg);
  let after = null;               // 로그인한 뒤 이어서 할 일

  const pin = (id, label, kind, hint = "") => `
    <div class="f"><label for="${id}">${label}</label>
    <input id="${id}" type="password" inputmode="numeric" pattern="[0-9]{4,6}" minlength="4" maxlength="6" required autocomplete="${kind}" title="숫자 4~6자리">${hint && `<small>${hint}</small>`}</div>`;
  const frame = (title, body) => `<button type="button" class="x" data-close aria-label="닫기">×</button><h2 id="mTitle">${title}</h2>${body}`;
  const nickField = '<div class="f"><label for="mNick">닉네임</label><input id="mNick" maxlength="20" required autocomplete="username"></div>';
  const end = label => `<p class="msg" id="mMsg" role="alert"></p><button class="btn" id="mGo">${label}</button>`;

  const VIEWS = {
    login: () => frame("로그인", `<form>${nickField}${pin("mPin", "핀번호", "current-password")}${end("로그인")}</form>
      <p class="switch">처음 오셨나요? <button type="button" class="link" data-view="signup">회원가입</button></p>
      <p class="muted">핀번호를 잊었다면 동아리 선생님께 새 핀번호를 받아 주세요.</p>`),
    signup: () => {
      const gens = ["선생님"];
      const from = +BD.setting("cohortFrom") || SITE.cohortFrom, to = +BD.setting("cohortTo") || SITE.cohortTo;
      for (let g = from; g <= to && g < from + 100; g++) gens.push(`${g}기`);
      return frame("회원가입", `<form>
        <div class="f"><label for="mNick">닉네임</label><input id="mNick" maxlength="20" required autocomplete="username" placeholder="예: 새벽책장"><small>누구나 볼 수 있으니 실명은 쓰지 마세요.</small></div>
        <div class="f"><label for="mCohort">동아리 기수</label><select id="mCohort" required><option value="">골라 주세요</option>${gens.map(g => `<option>${g}</option>`).join("")}</select></div>
        ${pin("mPin", "핀번호", "new-password", "숫자 4~6자리. 휴대폰이나 은행에서 쓰는 번호는 피해 주세요.")}
        ${pin("mPin2", "핀번호 한 번 더", "new-password")}
        <div class="f"><label for="mCode">가입 코드${BD.setting("needCode") ? "" : " (받은 경우)"}</label><input id="mCode" maxlength="40" ${BD.setting("needCode") ? "required" : ""} autocomplete="off"><small>동아리 선생님께 받은 코드를 적어 주세요.</small></div>
        ${end("가입하기")}</form>
        <p class="switch">이미 가입했나요? <button type="button" class="link" data-view="login">로그인</button></p>`);
    },
    mine: () => frame("내 계정", `<p class="muted">${esc(BD.account.member.cohort)} ${esc(BD.account.member.nick)}</p>
      <form>${pin("mPin", "지금 핀번호", "current-password")}${pin("mNew", "새 핀번호", "new-password", "숫자 4~6자리")}${end("핀번호 바꾸기")}</form>
      <p class="switch"><button type="button" class="link" data-logout>로그아웃</button></p>`)
  };

  let view;
  function show(name) {
    view = name;
    dlg.innerHTML = VIEWS[name]();
    if (name !== "signup") dlg.append(window.appInstall?.("btn line install") || "");
    if (!dlg.open) dlg.showModal();
    if (name !== "mine") $("mNick").focus();
  }

  const say = text => { $("mMsg").textContent = text; };
  dlg.addEventListener("submit", async e => {
    e.preventDefault();
    const val = id => $(id).value.trim();
    if (view === "signup" && val("mPin") !== val("mPin2")) return say("두 핀번호가 서로 다릅니다.");
    const btn = $("mGo"), now = view;
    btn.disabled = true;
    say("확인하고 있습니다.");
    try {
      const res = await (now === "login" ? BD.write("login", { nick: val("mNick"), pin: val("mPin") })
        : now === "signup" ? BD.write("signup", { nick: val("mNick"), cohort: val("mCohort"), pin: val("mPin"), code: val("mCode") })
        : BD.write("changePin", { pin: val("mPin"), newPin: val("mNew") }));
      BD.setAccount(res);
      const next = after;
      after = null;
      dlg.close();
      BD.toast(now === "mine" ? "핀번호를 바꿨습니다." : `${res.member.nick} 님, 반갑습니다.`);
      if (next) next();
    } catch (err) {
      if (view === now && $("mMsg")) say(err.message);
    } finally { btn.disabled = false; }
  });
  dlg.addEventListener("click", e => {
    const d = e.target.dataset;
    if (e.target === dlg || "close" in d) dlg.close();
    else if (d.view) show(d.view);
    else if ("logout" in d) { BD.setAccount(null); dlg.close(); BD.toast("로그아웃했습니다."); }
  });
  dlg.addEventListener("close", () => { after = null; dlg.innerHTML = ""; });

  // 회원만 할 수 있는 일: 로그인했으면 바로, 아니면 로그인한 뒤 이어서 합니다
  BD.asMember = work => {
    if (BD.account) return work();
    show("login");
    after = work;
  };

  const paint = () => { $("account").textContent = BD.account ? BD.account.member.nick : "로그인"; };
  $("account").onclick = () => show(BD.account ? "mine" : "login");
  document.addEventListener("account", paint);
  paint();
}
