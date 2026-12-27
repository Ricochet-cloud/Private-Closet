/**
 * app.js
 * 애플리케이션 진입점 및 해시 라우터 (인증 가드 포함)
 */

import { onAuthChange, logout, getCurrentUser } from "./auth.js";
import { isFirebaseConfigured } from "./firebase.js";
import { renderLoginView } from "./views/login.js";
import { renderClosetView } from "./views/closet.js";
import { renderClothFormView } from "./views/clothForm.js";
import { renderTodayView } from "./views/today.js";
import { renderLogView } from "./views/log.js";
import { renderPackListView, renderPackDetailView, renderPackFormView } from "./views/pack.js";
import { renderPerfumeView, renderPerfumeFormView } from "./views/perfume.js";

const appContainer = document.getElementById("app");
const navContainer = document.getElementById("main-nav");

let currentUser = null;
let initialAuthChecked = false;

/**
 * 테마 관리 함수
 */
function initTheme() {
  const savedTheme = localStorage.getItem("theme") || "light";
  setTheme(savedTheme);
}

function setTheme(theme) {
  if (theme === "dark") {
    document.documentElement.setAttribute("data-theme", "dark");
    localStorage.setItem("theme", "dark");
  } else {
    document.documentElement.removeAttribute("data-theme");
    localStorage.setItem("theme", "light");
  }
  // 브라우저 상단 바 색도 테마에 맞춤
  const meta = document.querySelector('meta[name="theme-color"]');
  if (meta) meta.setAttribute("content", theme === "dark" ? "#10151F" : "#1B2A49");
}

// 테마 버튼 아이콘: 이모지 대신 얇은 선 아이콘 (글자색을 따라감)
const MOON_ICON = `<svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M20 14.5A8 8 0 0 1 9.5 4a8 8 0 1 0 10.5 10.5Z"/></svg>`;
const SUN_ICON = `<svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" aria-hidden="true"><circle cx="12" cy="12" r="4"/><path d="M12 2.5v2M12 19.5v2M2.5 12h2M19.5 12h2M5.3 5.3l1.4 1.4M17.3 17.3l1.4 1.4M5.3 18.7l1.4-1.4M17.3 6.7l1.4-1.4"/></svg>`;

function getCurrentTheme() {
  return document.documentElement.getAttribute("data-theme") === "dark" ? "dark" : "light";
}

function toggleTheme() {
  const currentTheme = getCurrentTheme();
  setTheme(currentTheme === "dark" ? "light" : "dark");
}

/**
 * 네비게이션 바 렌더링
 */
function updateNavbar(hash) {
  if (!currentUser) {
    navContainer.innerHTML = "";
    navContainer.style.display = "none";
    return;
  }

  navContainer.style.display = "block";
  navContainer.innerHTML = `
    <header class="app-header">
      <div class="header-inner">
        <a href="#/closet" class="header-brand">
          <span class="header-wordmark">MY CLOSET</span>
        </a>

        <nav class="nav-links">
          <a href="#/closet" class="nav-link ${hash.startsWith('#/closet') || hash.startsWith('#/cloth') ? 'active' : ''}">
            옷장
          </a>
          <a href="#/today" class="nav-link ${hash.startsWith('#/today') ? 'active' : ''}">
            오늘의 코디
          </a>
          <a href="#/log" class="nav-link ${hash.startsWith('#/log') || hash.startsWith('#/pack') ? 'active' : ''}">
            착용 기록
          </a>
          <a href="#/perfume" class="nav-link ${hash.startsWith('#/perfume') ? 'active' : ''}">
            향수
          </a>
        </nav>

        <div class="header-user">
          <span class="user-email text-xs text-muted" title="${currentUser.email || ''}">
            ${currentUser.email || '사용자'}
          </span>
          <button id="btn-theme-toggle" class="btn btn-secondary btn-sm theme-toggle"
            title="${getCurrentTheme() === "dark" ? "라이트 모드로" : "다크 모드로"}"
            aria-label="${getCurrentTheme() === "dark" ? "라이트 모드로 바꾸기" : "다크 모드로 바꾸기"}">
            ${getCurrentTheme() === "dark" ? SUN_ICON : MOON_ICON}
          </button>
          <button id="btn-logout" class="btn btn-secondary btn-sm">
            로그아웃
          </button>
        </div>
      </div>
    </header>
  `;

  const themeToggleBtn = navContainer.querySelector("#btn-theme-toggle");
  if (themeToggleBtn) {
    themeToggleBtn.addEventListener("click", () => {
      toggleTheme();
      updateNavbar(window.location.hash || "#/closet");
    });
  }

  const logoutBtn = navContainer.querySelector("#btn-logout");
  if (logoutBtn) {
    logoutBtn.addEventListener("click", async () => {
      try {
        await logout();
        window.location.hash = "#/login";
      } catch (err) {
        console.error("로그아웃 실패:", err);
      }
    });
  }
}

/**
 * 라우트 파싱 및 뷰 렌더링
 */
async function router() {
  // 인증 상태 확인 전이면 로딩 표시
  if (!initialAuthChecked) {
    appContainer.innerHTML = `
      <div class="initial-loader">
        <div class="spinner"></div>
        <p class="mt-2 text-muted">옷장을 불러오는 중...</p>
      </div>
    `;
    return;
  }

  let hash = window.location.hash || "#/closet";

  // 로그인 상태가 아닐 때: 로그인 화면만 허용
  if (!currentUser) {
    if (hash !== "#/login") {
      // 로그인 후 원래 가려던 화면으로 돌아가기 (예: 무신사 가져오기로 열린 #/cloth/new)
      sessionStorage.setItem("afterLoginHash", hash);
      window.location.hash = "#/login";
      return;
    }
    updateNavbar(hash);
    renderLoginView(appContainer);
    return;
  }

  // 로그인 상태일 때: #/login 또는 빈 해시는 #/closet으로 리다이렉트
  if (hash === "#/login" || hash === "#" || hash === "" || hash === "#/") {
    const back = sessionStorage.getItem("afterLoginHash");
    sessionStorage.removeItem("afterLoginHash");
    window.location.hash = back && back !== "#/login" ? back : "#/closet";
    return;
  }

  updateNavbar(hash);

  // 라우팅 분기 (#/cloth/new?import=musinsa 처럼 뒤에 붙은 값은 무시하고 경로만 본다)
  const path = hash.split("?")[0];
  if (path === "#/closet") {
    await renderClosetView(appContainer);
  } else if (path === "#/cloth/new") {
    await renderClothFormView(appContainer, { mode: "new" });
  } else if (hash.startsWith("#/cloth/")) {
    const id = hash.replace("#/cloth/", "").split("?")[0];
    if (id) {
      await renderClothFormView(appContainer, { mode: "edit", id });
    } else {
      window.location.hash = "#/closet";
    }
  } else if (hash === "#/today") {
    renderTodayView(appContainer);
  } else if (hash === "#/log") {
    renderLogView(appContainer);
  } else if (path === "#/pack") {
    await renderPackListView(appContainer);
  } else if (path === "#/pack/new") {
    await renderPackFormView(appContainer, { mode: "new" });
  } else if (path.startsWith("#/pack/")) {
    // #/pack/{id} 는 체크 화면, #/pack/{id}/edit 는 수정 화면
    const [id, sub] = path.replace("#/pack/", "").split("/");
    if (!id) {
      window.location.hash = "#/pack";
    } else if (sub === "edit") {
      await renderPackFormView(appContainer, { mode: "edit", id });
    } else {
      await renderPackDetailView(appContainer, { id });
    }
  } else if (path === "#/perfume") {
    await renderPerfumeView(appContainer);
  } else if (path === "#/perfume/new") {
    await renderPerfumeFormView(appContainer, { mode: "new" });
  } else if (path.startsWith("#/perfume/") && path.endsWith("/edit")) {
    await renderPerfumeFormView(appContainer, { mode: "edit", id: decodeURIComponent(path.split("/")[2]) });
  } else {
    // 정의되지 않은 경로는 옷장 목록으로 이동
    window.location.hash = "#/closet";
  }
}

// 테마 초기화
initTheme();

// 해시 변경 이벤트 리스너
window.addEventListener("hashchange", () => {
  router();
});

// Firebase 인증 상태 리스너 초기화
onAuthChange((user) => {
  currentUser = user;
  initialAuthChecked = true;
  router();
});
