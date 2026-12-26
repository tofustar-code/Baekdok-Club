/* 학습자료 다섯 종류: 이름, 아이콘, ChatGPT 제작 지침. 지침은 관리자 페이지의 '설정'에서 바꿀 수 있고, 여기 적힌 것은 기본값입니다 */
const KINDS = {
  carousel: {
    name: "카드뉴스",
    guide: "핵심 메시지를 5~7장의 슬라이드로 나누고, 각 장은 첫 줄에 짧은 제목, 그 아래 핵심 문장 2~3개로 구성. 장과 장 사이에는 --- 만 있는 줄을 넣어 구분",
    icon: `<rect x="8" y="14" width="44" height="52" fill="#d5dcea"/><rect x="16" y="24" width="28" height="6" fill="#1d2433"/><path d="M16 38h28M16 46h22" stroke="#1d2433" stroke-width="3"/><rect x="56" y="20" width="8" height="40" fill="#c4574a"/><rect x="68" y="26" width="6" height="28" fill="#22345c"/>`
  },
  comics: {
    name: "컷 만화",
    guide: "핵심 개념을 쉽게 설명하는 4~6컷 교육 만화 대본으로 구성. 각 컷은 첫 줄에 컷 제목, 그 아래 장면 설명, 인물 대사, 학습 포인트를 한 줄씩 작성. 컷과 컷 사이에는 --- 만 있는 줄을 넣어 구분",
    icon: `<path d="M8 12h30v26H8zM42 12h30v26H42zM8 42h30v26H8zM42 42h30v26H42z" fill="none" stroke="#1d2433" stroke-width="3"/><circle cx="23" cy="27" r="7" fill="#c4574a"/><path d="M48 18h18v11H57l-5 5v-5h-4z" fill="#d5dcea"/><path d="M14 62l9-13 9 13z" fill="#22345c"/><circle cx="57" cy="55" r="7" fill="#c4574a"/>`
  },
  mindmap: {
    name: "마인드맵",
    guide: "첫 줄에 중심 주제 1개만 쓰고, 그 아래 핵심 가지 4~6개를 각각 '## 가지 이름' 형식으로, 각 가지의 하위 개념 2~3개를 '- 내용' 형식으로 정리",
    icon: `<path d="M40 40L16 18M40 40l26-20M40 40L14 60M40 40l26 22" stroke="#1d2433" stroke-width="3"/><circle cx="40" cy="40" r="12" fill="#c4574a"/><circle cx="16" cy="18" r="8" fill="#d5dcea"/><circle cx="66" cy="20" r="8" fill="#22345c"/><circle cx="14" cy="60" r="8" fill="#22345c"/><circle cx="66" cy="62" r="8" fill="#d5dcea"/>`
  },
  notes: {
    name: "필기 노트",
    guide: "공책에 정리한 듯이 첫 줄에 제목을 쓰고, 핵심 개념, 요약, 기억할 점, 생각해 볼 질문을 각각 '## 소제목' 아래 '- 내용' 형식으로 정리",
    icon: `<rect x="14" y="8" width="52" height="64" fill="#fff" stroke="#1d2433" stroke-width="3"/><path d="M26 8v64" stroke="#c4574a" stroke-width="2.5"/><path d="M32 24h26M32 34h26M32 44h18M32 54h22" stroke="#22345c" stroke-width="3"/>`
  },
  flashcards: {
    name: "플래시카드",
    guide: "암기·복습용 카드 8~12개를 구성. 각 카드는 '앞면: 질문이나 단어' 한 줄과 '뒷면: 답이나 뜻' 한 줄로 쓰고, 카드 사이에는 --- 만 있는 줄을 넣어 구분",
    icon: `<rect x="22" y="10" width="48" height="34" fill="#22345c"/><rect x="10" y="30" width="52" height="38" fill="#fff" stroke="#1d2433" stroke-width="3"/><path d="M30 43c0-8 13-8 13 0 0 5-6 5-6 10M37 58v1" fill="none" stroke="#c4574a" stroke-width="4"/>`
  }
};
// 모든 종류에 함께 붙는 지침
const COMMON_GUIDE = `- 중학생이 이해하기 쉬운 정확하고 간결한 표현을 사용해.
- 책에 없는 사실이나 인용문을 지어내지 말고, 불확실한 내용은 표시해.
- 책의 문장을 길게 옮기지 말고 핵심을 자기 말로 요약해.
- 제작 안내나 서론 없이 완성된 학습자료만 출력해.`;
const kindIcon = k => `<svg viewBox="0 0 80 80" aria-hidden="true">${KINDS[k].icon}</svg>`;
