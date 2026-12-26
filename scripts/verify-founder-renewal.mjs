import { execFileSync } from "node:child_process";
import { readFileSync } from "node:fs";

const html = readFileSync(new URL("../index.html", import.meta.url), "utf8");

// T-261012-029: 한국어/EN 전환 사전 누락 검사 — 본문 텍스트와 aria-label·alt·title·placeholder 의 한국어가 전부 사전 키여야 한다.
const dictSource = readFileSync(new URL("../i18n-en.js", import.meta.url), "utf8");
const dict = JSON.parse(dictSource.slice(dictSource.indexOf("{"), dictSource.lastIndexOf("}") + 1));
const decode = (s) => s.replace(/&nbsp;/g, " ").replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&quot;/g, '"').replace(/&#39;/g, "'").replace(/&amp;/g, "&");
const norm = (s) => decode(s).replace(/\s+/g, " ").trim();
const bodyHtml = html.slice(html.indexOf("<body"), html.lastIndexOf("</body>")).replace(/<script[\s\S]*?<\/script>/g, "").replace(/<style[\s\S]*?<\/style>/g, "");
const koreanTexts = bodyHtml.replace(/<[^>]+>/g, "\u0000").split("\u0000").map(norm).filter((text) => /[가-힣]/.test(text));
const koreanAttrs = [...bodyHtml.matchAll(/\s(?:aria-label|alt|title|placeholder)="([^"]*)"/g)].map((match) => norm(match[1])).filter((text) => /[가-힣]/.test(text));
const missingEnglish = [...new Set([...koreanTexts, ...koreanAttrs])].filter((text) => !Object.prototype.hasOwnProperty.call(dict, text));
// T-261213-076: EN 에서 공용 머리말 메뉴가 한국어로 남았고(사전에 머리말 글이 없음), 값 몇 개에 「한줄일기 · One-Line Diary」처럼 한글이 섞여 있었다.
// T-261226-111: 둘러보기 판과 꼬리말의 제품 이름도 본다. 회사 홈 메뉴에 이름이 늘면 여기에도 넣는다.
const SHARED_HEADER = ["제품", "지금까지", "회사", "기록", "공지", "매출", "둘러보기", "언어 선택", "듬뿍", "브릿지", "입타", "토정비결", "첫이름", "잡탕 모음", "매출 공개", "기간과 판매처별로 확인한 매출", ...["GitHub", "Instagram", "Threads", "X", "YouTube", "LinkedIn", "Facebook", "네이버 블로그", "Substack"].map((name) => `${name} (새 탭)`)];
const missingHeader = SHARED_HEADER.filter((text) => !Object.prototype.hasOwnProperty.call(dict, text));
const hangulValues = Object.entries(dict).filter(([key, value]) => !key.startsWith("__") && /[가-힣]/.test(String(value))).map(([key]) => key);
// T-261216-138: 공용 바닥글 저작권은 해를 뺀 글이다. 열쇠에 네 자리 해가 있으면 화면 글과 어긋나 EN에서 한국어로 남는다.
const SHARED_COPYRIGHT = "© 마이너스베타스튜디오. All rights reserved.";
const copyrightKeys = Object.keys(dict).filter((key) => key.includes("All rights reserved"));

const checks = [
  {
    label: "founder hero introduces the maker and work direction",
    ok: /id="page-title"/.test(html) && /강대종이에요/.test(html) && /class="f-phones"/.test(html),
  },
  {
    // T-260816-006 — 아니키 지시(2026-08-16)로 대표 사진·명함을 공개면에서 내렸다.
    // 종전 검사는 그 둘이 "있어야 한다"고 강제했다. 의도가 뒤집혔으므로 검사도 뒤집는다.
    // ★명함이 사진보다 민감했다 — namecard.png 에 개인 휴대폰번호·사업장 주소가
    //   평문 이미지로 박혀 있었고 공개 URL 로 열려 있었다(얼굴이 없어 사진 축 점검에 안 걸림).
    // 이 검사는 실수로 되살아나는 것을 막는 가드다. 되돌리려면 아니키 재지시가 근거로 필요하다.
    label: "founder page must not expose profile photo or namecard",
    ok:
      !/profile\.jpg/.test(html) &&
      !/namecard\.png/.test(html) &&
      !/class="portrait-image"/.test(html) &&
      !/class="namecard-image"/.test(html),
  },
  {
    label: "founder page links story, work and working approach",
    ok: ['story', 'work', 'approach'].every(id => html.includes(`id="${id}"`) && html.includes(`href="#${id}"`)),
  },
  {
    label: "renewed founder page explains operating loop",
    ok:
      /진행 중인 작업/.test(html) &&
      /작게 만든다/.test(html) &&
      /계속 본다/.test(html) &&
      /덜어낸다/.test(html),
  },
  {
    label: "renewed founder page links company, products, and worklog",
    ok:
      /href="https:\/\/kangdaejong\.com\/"[^>]*>회사홈/.test(html) &&
      /href="https:\/\/kangdaejong\.com\/bridge\/"/.test(html) && /href="https:\/\/kangdaejong\.com\/ipta\/"/.test(html) && /href="https:\/\/terran\.kangdaejong\.com\/\?src=founder"/.test(html) && /href="https:\/\/cheotireum\.kangdaejong\.com\/\?src=founder"/.test(html) && !/href="https:\/\/cheotireum\.kangdaejong\.com\/?"/.test(html) && !/apps\.apple\.com|play\.google\.com/.test(html) &&
      /href="https:\/\/kangdaejong\.com\/work\/worklog\/"[^>]*>작업일지/.test(html),
  },
  {
    label: "renewed founder page keeps shared chrome",
    ok:
      /<script src="https:\/\/kangdaejong\.com\/mb-components\.js" defer><\/script>/.test(html) &&
      /<mb-header active="founder" tone="studio" lang-toggle><\/mb-header>/.test(html) &&
      /<mb-footer tone="studio"><\/mb-footer>/.test(html),
  },
  {
    label: `every Korean string on the page has an English entry in i18n-en.js${missingEnglish.length ? ` (missing ${missingEnglish.length}: ${missingEnglish.slice(0, 3).join(" | ")})` : ""}`,
    ok: koreanTexts.length > 0 && missingEnglish.length === 0,
  },
  {
    label: `shared header menu (mb-header shadow DOM) has English entries${missingHeader.length ? ` (missing: ${missingHeader.join(" | ")})` : ""}`,
    ok: missingHeader.length === 0,
  },
  {
    label: `English values contain no Hangul${hangulValues.length ? ` (${hangulValues.length}: ${hangulValues.slice(0, 3).join(" | ")})` : ""}`,
    ok: hangulValues.length === 0,
  },
  {
    // T-261226-111: 앱 이름은 「듬뿍」(2026-12-23). 안드로이드 앱은 구글플레이에 나왔고 아이폰은 아직이다. 아이폰이 나오면 이 검사와 글을 같이 고친다.
    label: "the app is called 듬뿍 (Deumppuk) and its store status is current",
    ok:
      !/테란/.test(html) && !/테란|\bTerran\b/.test(dictSource) &&
      /<h3>듬뿍<\/h3>/.test(html) && dict["듬뿍"] === "Deumppuk" &&
      /안드로이드 앱은 구글플레이에서 받을 수 있어요\. 아이폰 앱은 곧 나와요\./.test(html) && !/안드로이드 앱은 곧 나와요/.test(html),
  },
  {
    label: "bridge copy names all three messengers",
    ok: (html.match(/텔레그램·슬랙·디스코드에서/g) || []).length === 2 && !/텔레그램·슬랙에서/.test(html),
  },
  {
    label: `shared footer copyright key exists and has no four-digit year${copyrightKeys.length === 1 && copyrightKeys[0] === SHARED_COPYRIGHT && !/\d{4}/.test(copyrightKeys[0]) ? "" : ` (saw: ${copyrightKeys.join(" | ") || "none"})`}`,
    ok: copyrightKeys.length === 1 && copyrightKeys[0] === SHARED_COPYRIGHT && !/\d{4}/.test(copyrightKeys[0]),
  },
];

const failures = checks.filter((check) => !check.ok);

if (failures.length > 0) {
  console.error("Founder renewal verification failed:");
  for (const failure of failures) {
    console.error(`- ${failure.label}`);
  }
  process.exit(1);
}

console.log("Founder renewal verification passed");

// T-261024-058: 생김새 복사·다크 되돌림 게이트(직접 숫자 래칫·다크 규칙·--tone-* 정의 복사). auto-merge.yml 이 이 파일을 부르므로 PR 마다 같이 돈다.
// 저장소 뿌리에서 실행한다(게이트가 git ls-files 와 scripts/tone-copies-baseline.json 을 상대 경로로 읽는다).
try {
  execFileSync(process.execPath, ["scripts/verify-tone-copies.mjs"], { stdio: "inherit" });
} catch (error) {
  process.exit(error.status || 1);
}
