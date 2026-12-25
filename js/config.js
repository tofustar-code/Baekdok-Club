/* 관리자 설정: 운영하면서 바꿀 만한 값은 모두 이 파일에 있습니다.
   따옴표("")와 쉼표(,)는 지우지 말고 안의 내용만 고쳐 주세요. */
const SITE = {
  // 구글 시트 서버(Apps Script) 주소. 새 서버를 배포하면 여기에 붙여넣습니다.
  apiUrl: "https://script.google.com/macros/s/AKfycbwY4uILR9cx6fDkSlVczdqulzWgcwtBUXNwD2Avc3_DV8KsBWhxFjHkY3AuR8GxS-qlsg/exec",

  // 예전 서버에서만 쓰던 시트 ID. 지금 서버는 쓰지 않으므로 비워 둡니다.
  sheetId: "",

  // 공지와 쇼윈도 책은 새 서버의 '설정' 탭에서 고치는 것이 편합니다. 아래 값은 '설정' 탭이 비어 있을 때만 쓰입니다.
  // 화면 맨 위 공지. 비워 두면 보이지 않습니다. 예: "12월 모임은 20일 점심시간입니다."
  notice: "",

  // 쇼윈도에 세워 둘 책 제목. 비워 두면 날마다 한 권씩 저절로 바뀝니다. 예: "어린왕자"
  windowBook: "",

  // 서가에 한 번에 보여 줄 책 수 (나머지는 '더 보기'로 펼칩니다)
  booksPerPage: 24,

  // 등록 화면에서 고를 수 있는 동아리 기수
  cohortFrom: 39,
  cohortTo: 59,

  // 책 주제. cover: 표지 색, ink: 표지 글자 색, words: 시트에 다르게 적혀 있어도 이 주제로 볼 낱말
  // 맨 마지막 주제에는 어디에도 맞지 않는 책이 들어갑니다.
  categories: [
    { name: "소설/문학",     cover: "#c94a38", ink: "#fff4e6", words: ["소설", "문학"] },
    { name: "시/에세이",     cover: "#f3bda9", ink: "#5b211b", words: ["시", "에세이", "산문"] },
    { name: "인문/철학",     cover: "#2c7a6b", ink: "#f2f8e8", words: ["인문", "철학", "고전"] },
    { name: "역사/문화",     cover: "#8b5e34", ink: "#fff1d6", words: ["역사", "문화"] },
    { name: "사회/정치",     cover: "#66477a", ink: "#f8ecff", words: ["사회", "정치", "법", "복지"] },
    { name: "경제/경영",     cover: "#6f7f2e", ink: "#fbf9df", words: ["경제", "경영", "금융", "투자"] },
    { name: "자기계발",      cover: "#f1bf35", ink: "#33270a", words: ["자기계발", "습관"] },
    { name: "과학/수학",     cover: "#31659f", ink: "#eef6ff", words: ["과학", "수학", "생명", "물리", "화학"] },
    { name: "IT/컴퓨터",     cover: "#2d363c", ink: "#a5ecca", words: ["IT", "컴퓨터", "AI", "소프트웨어", "프로그래밍"] },
    { name: "예술/대중문화", cover: "#dd7430", ink: "#fff5e4", words: ["예술", "미술", "음악", "영화", "건축", "디자인"] },
    { name: "기타/교양",     cover: "#d5dfd0", ink: "#24382f", words: [] }
  ]
};
