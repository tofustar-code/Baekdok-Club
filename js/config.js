/* 기본 설정: 자주 바꾸지 않는 값입니다. 공지, 오늘의 책, 표어, 기수, 책 주제, 회원 관리는
   관리자 페이지(admin.html)에서 하세요. 관리자 페이지에서 바꾼 것이 여기 적힌 것보다 먼저 쓰입니다.
   따옴표("")와 쉼표(,)는 지우지 말고 안의 내용만 고쳐 주세요. */
const SITE = {
  // 구글 시트 서버(Apps Script) 주소. 새 서버를 배포하면 여기에 붙여넣습니다.
  apiUrl: "https://script.google.com/macros/s/AKfycbwY4uILR9cx6fDkSlVczdqulzWgcwtBUXNwD2Avc3_DV8KsBWhxFjHkY3AuR8GxS-qlsg/exec",

  // 서가에 한 번에 보여 줄 책 수 (나머지는 '더 보기'로 펼칩니다)
  booksPerPage: 12,

  // 가입할 때 고를 수 있는 동아리 기수
  cohortFrom: 39,
  cohortTo: 59,

  // 책 주제. cover: 표지 색, ink: 표지 글자 색, words: 시트에 다르게 적혀 있어도 이 주제로 볼 낱말
  // 맨 마지막 주제에는 어디에도 맞지 않는 책이 들어갑니다.
  categories: [
    { name: "소설/문학",     cover: "#7d3540", ink: "#fbeef0", words: ["소설", "문학"] },
    { name: "시/에세이",     cover: "#dccfd6", ink: "#43283a", words: ["시", "에세이", "산문"] },
    { name: "인문/철학",     cover: "#22345c", ink: "#eef2fb", words: ["인문", "철학", "고전"] },
    { name: "역사/문화",     cover: "#6d5a46", ink: "#f7f1e8", words: ["역사", "문화"] },
    { name: "사회/정치",     cover: "#554766", ink: "#f4eefb", words: ["사회", "정치", "법", "복지"] },
    { name: "경제/경영",     cover: "#4f6152", ink: "#eef5ef", words: ["경제", "경영", "금융", "투자"] },
    { name: "자기계발",      cover: "#c8b27a", ink: "#2f2712", words: ["자기계발", "습관"] },
    { name: "과학/수학",     cover: "#3e6488", ink: "#eef5fc", words: ["과학", "수학", "생명", "물리", "화학"] },
    { name: "IT/컴퓨터",     cover: "#343b45", ink: "#e6ebf2", words: ["IT", "컴퓨터", "AI", "소프트웨어", "프로그래밍"] },
    { name: "예술/대중문화", cover: "#96593f", ink: "#fcf1ea", words: ["예술", "미술", "음악", "영화", "건축", "디자인"] },
    { name: "기타/교양",     cover: "#d3d8df", ink: "#27303f", words: [] }
  ]
};
