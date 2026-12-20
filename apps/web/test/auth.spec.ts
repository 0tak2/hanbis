import { expect, test, type Page } from "@playwright/test";
import { testApiOrigin, testWebOrigin } from "./api-cors";
import { AuthApiServer, testEmailCode, type TestTokenPair } from "./auth-api-server";
import type { HanbiToday } from "@hanbis/contracts/hanbi";

const authStorageKey = "hanbis.auth.v1";
const defaultPassword = "HanbisPassword!123";
const newPassword = "NewHanbisPassword!456";
const api = new AuthApiServer();

test.beforeAll(async () => {
  await api.start();
});

test.afterAll(async () => {
  await api.close();
});

test.beforeEach(() => {
  api.reset();
});

async function storePair(page: Page, pair: TestTokenPair) {
  await page.addInitScript(
    ({ key, value }) => {
      if (sessionStorage.getItem("hanbis.test.auth-seeded") === "1") return;
      if (localStorage.getItem(key) === null) {
        localStorage.setItem(key, JSON.stringify(value));
      }
      sessionStorage.setItem("hanbis.test.auth-seeded", "1");
    },
    { key: authStorageKey, value: pair },
  );
}

function field(page: Page, label: string) {
  const escapedLabel = label.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  return page.getByLabel(
    new RegExp(`^${escapedLabel}(?:\\s+(?:∙\\s*)?Required)?$`),
  );
}

async function storedPair(page: Page) {
  return page.evaluate((key) => {
    const value = localStorage.getItem(key);
    return value ? (JSON.parse(value) as TestTokenPair) : null;
  }, authStorageKey);
}

async function fillLogin(
  page: Page,
  email: string,
  password = defaultPassword,
) {
  await field(page, "이메일").fill(email);
  await field(page, "비밀번호").fill(password);
  await page.getByRole("button", { name: "로그인" }).click();
}

async function requestSignupCode(page: Page, email: string) {
  await field(page, "이메일").fill(email);
  await page.getByRole("button", { name: "인증 코드 보내기" }).click();
  await expect(field(page, "인증 코드")).toBeVisible();
  await expect(page.getByText(`입력한 이메일 주소: ${email}`)).toBeVisible();
  await expect(page.getByText("메일함을 확인해 주세요. 인증 메일이 도착하지 않으면 잠시 후 다시 요청해 주세요.")).toBeVisible();
  await field(page, "인증 코드").fill("123456");
  await page.getByRole("button", { name: "코드 확인" }).click();
  await expect(field(page, "인증 코드")).toHaveAccessibleDescription(/메일에서 받은 22자 인증 코드를 그대로 입력해 주세요/);
  await field(page, "인증 코드").fill(testEmailCode.toLowerCase());
  await page.getByRole("button", { name: "코드 확인" }).click();
  await expect(page.getByText("인증 코드가 올바르지 않거나 만료되었습니다.")).toBeVisible();
  await field(page, "인증 코드").fill(testEmailCode);
  await page.getByRole("button", { name: "코드 확인" }).click();
}

async function completeNewPassword(page: Page, password = newPassword) {
  await field(page, "새 비밀번호").fill(password);
  await field(page, "새 비밀번호 확인").fill(password);
}

async function addPageSession(
  page: Page,
  email: string,
  options: { withdrawn?: boolean } = {},
) {
  const user = api.addUser(
    email,
    defaultPassword,
    email.split("@")[0],
    options.withdrawn,
  );
  const pair = api.issuePair(user.id);
  await storePair(page, pair);
  return { user, pair };
}

function userPath(userId: string, suffix = "") {
  return `/api/v1/users/${encodeURIComponent(userId)}${suffix}`;
}

function favoriteHanbis(count: number): HanbiToday[] {
  return Array.from({ length: count }, (_, index) => {
    const id = String(index + 100);
    return { id, name: `매장 ${index + 1}`, address: null, latitude: null, longitude: null,
      businessDays: null, businessHours: null, isClosed: index === 1,
      menu: index === 0 ? { id, hanbiId: id, mealDate: "2026-12-12", items: ["오늘의 제육볶음"],
        sourceUrl: "https://example.com/menu", publishedAt: null, photoUrls: [],
        createdAt: "2026-12-12T00:00:00.000Z", updatedAt: "2026-12-12T00:00:00.000Z", ogImageUrl: null } : null };
  });
}

test("내 계정 즐겨찾기는 자동으로 다음 페이지를 조회하고 별표로 해제할 수 있다", async ({ page }) => {
  const { user } = await addPageSession(page, "favorites@example.com");
  const hanbis = favoriteHanbis(23);
  api.setHanbis(hanbis);
  api.setHanbiLikes(user.id, hanbis.map(({ id }) => id));
  await page.setViewportSize({ width: 375, height: 700 });
  await page.goto("/account");
  await expect(page.getByRole("heading", { name: "즐겨찾는 매장" })).toBeVisible();
  await expect(page.getByText("오늘의 제육볶음")).toBeVisible();
  await expect(page.getByText("폐업한 매장")).toBeVisible();
  await expect(page.getByRole("heading", { name: "매장 23", exact: true })).toHaveCount(0);
  const path = userPath(user.id, "/likes/hanbis");
  const gate = api.holdNextResponse("GET", path, 503);
  await page.getByRole("button", { name: "즐겨찾기 더 보기" }).scrollIntoViewIfNeeded();
  await gate.entered;
  await expect(page.getByRole("status", { name: "다음 즐겨찾기를 불러오는 중입니다." })).toBeVisible();
  gate.release();
  await expect(page.getByText("다음 즐겨찾기를 불러오지 못했어요.")).toBeVisible();
  await page.getByRole("button", { name: "다음 즐겨찾기 다시 시도" }).click();
  await expect(page.getByRole("heading", { name: "매장 23", exact: true })).toBeVisible();
  await expect(page.getByRole("link", { name: /식단 이력 보기/ })).toHaveCount(23);
  await page.getByRole("button", { name: "매장 1 즐겨찾기 해제", exact: true }).click();
  await expect(page.getByRole("heading", { name: "매장 1", exact: true })).toHaveCount(0);
  await expect(page).toHaveURL(/\/account$/);
  expect(api.requests.filter((record) => record.method === "DELETE" && record.path === `${path}/100`)).toHaveLength(1);
  expect(await page.evaluate(() => document.documentElement.scrollWidth > innerWidth)).toBe(false);
});

test("비로그인 사용자는 메인 즐겨찾기 안내에서 식단 카드의 별표를 눌러 로그인한다", async ({ page }) => {
  api.setHanbis(favoriteHanbis(1));
  await page.goto("/");
  await expect(page.getByText("로그인하면 즐겨찾기를 이용할 수 있어요.")).toBeVisible();
  await expect(page.getByText("오늘의 제육볶음")).toBeVisible();
  await page.getByRole("button", { name: "매장 1 즐겨찾기 등록" }).click();
  await expect(page).toHaveURL(/\/login$/);
  expect(api.requests.filter(({ path }) => path.includes("/likes/hanbis"))).toHaveLength(0);
});

test("메인은 최근 즐겨찾기 최대 다섯 개를 표시하고 전체 식단과 별표 상태를 동기화한다", async ({ page }) => {
  const { user } = await addPageSession(page, "home-favorites@example.com");
  const hanbis = favoriteHanbis(7);
  api.setHanbis(hanbis);
  api.setHanbiLikes(user.id, hanbis.slice(0, 6).map(({ id }) => id));
  const recentGate = api.holdNextRequest("GET", userPath(user.id, "/likes/hanbis"));
  await page.goto("/");
  const recent = page.getByRole("region", { name: "즐겨찾는 매장" });
  const all = page.getByRole("region", { name: "전체 매장 식단" });
  await recentGate.entered;
  const loading = recent.getByRole("status", { name: "즐겨찾기를 불러오는 중입니다." });
  await expect(loading).toBeVisible();
  await expect(loading.locator(".react-loading-skeleton").first()).toBeVisible();
  recentGate.release();
  await expect(loading).toHaveCount(0);
  await expect(recent.getByRole("link", { name: /식단 이력 보기/ })).toHaveCount(5);
  await expect(all.getByRole("link", { name: /식단 이력 보기/ })).toHaveCount(6);
  await expect(recent.getByText("오늘의 제육볶음")).toBeVisible();
  await expect(all.getByText("오늘의 제육볶음")).toBeVisible();
  await expect(all.getByRole("button", { name: "매장 1 즐겨찾기 해제" })).toHaveAttribute("aria-pressed", "true");
  const path = userPath(user.id, "/likes/hanbis");
  const gate = api.holdNextRequest("DELETE", `${path}/100`);
  await recent.getByRole("button", { name: "매장 1 즐겨찾기 해제" }).click();
  await gate.entered;
  await expect(all.getByRole("button", { name: "매장 1 즐겨찾기 해제" })).toBeDisabled();
  gate.release();
  await expect(all.getByRole("button", { name: "매장 1 즐겨찾기 등록" })).toHaveAttribute("aria-pressed", "false");
  await expect(recent.getByRole("heading", { name: "매장 1", exact: true })).toHaveCount(0);
  await expect(recent.getByRole("heading", { name: "매장 6", exact: true })).toBeVisible();
  await all.getByRole("button", { name: "매장 7 즐겨찾기 등록" }).click();
  await expect(recent.getByRole("heading", { level: 3 }).first()).toHaveText("매장 7");
  await expect(all.getByRole("button", { name: "매장 7 즐겨찾기 해제" })).toBeVisible();
  await expect(recent.getByRole("link", { name: /식단 이력 보기/ })).toHaveCount(5);
  await expect(page).toHaveURL(/\/$/);
  await recent.getByRole("link", { name: "더보기" }).click();
  await expect(page).toHaveURL(/\/account$/);
  await expect(page.getByRole("link", { name: /식단 이력 보기/ })).toHaveCount(6);
});

test("이전 계정의 늦은 즐겨찾기 응답은 새 계정의 별표와 목록을 바꾸지 않는다", async ({ page, context }) => {
  const first = api.addUser("favorites-first@example.com");
  const second = api.addUser("favorites-second@example.com");
  const hanbis = favoriteHanbis(3);
  api.setHanbis(hanbis);
  api.setHanbiLikes(second.id, [hanbis[2].id]);
  const firstPair = api.issuePair(first.id);
  await storePair(page, firstPair);
  await page.goto("/");
  const all = page.getByRole("region", { name: "전체 매장 식단" });
  const recent = page.getByRole("region", { name: "즐겨찾는 매장" });
  const path = userPath(first.id, `/likes/hanbis/${hanbis[0].id}`);
  const gate = api.holdNextRequest("POST", path);
  await all.getByRole("button", { name: "매장 1 즐겨찾기 등록" }).click();
  await gate.entered;
  const secondTab = await context.newPage();
  await secondTab.goto("/login");
  await fillLogin(secondTab, second.email);
  await expect(secondTab).toHaveURL(/\/account$/);
  await expect(recent.getByRole("heading", { name: "매장 3", exact: true })).toBeVisible();
  const response = page.waitForResponse((result) => new URL(result.url()).pathname === path && result.request().method() === "POST");
  gate.release();
  await (await response).finished();
  await expect(all.getByRole("button", { name: "매장 1 즐겨찾기 등록" })).toBeEnabled();
  await expect(recent.getByRole("heading", { name: "매장 1", exact: true })).toHaveCount(0);
  await expect(recent.getByRole("link", { name: /식단 이력 보기/ })).toHaveCount(1);
  expect(await storedPair(page)).toEqual(await storedPair(secondTab));
});

test("로그인 입력을 검증하고 token pair를 한 항목으로 저장해 Bearer 요청에 쓴다", async ({
  page,
  context,
}) => {
  const user = api.addUser("known@example.com");
  const pageErrors: string[] = [];
  page.on("pageerror", (error) => pageErrors.push(error.message));
  await page.emulateMedia({ colorScheme: "light" });
  await page.goto("/login");
  await expect(page.getByRole("button", { name: "로그인" })).toHaveCSS("background-color", "rgb(231, 185, 27)");
  await expect(page.getByRole("button", { name: "로그인" })).toHaveCSS("color", "rgb(38, 28, 0)");
  await page.getByRole("button", { name: "로그인" }).click();
  await expect(
    page.getByText("이메일을 입력해 주세요.", { exact: true }),
  ).toBeVisible();
  await expect(
    page.getByText("비밀번호를 입력해 주세요.", { exact: true }),
  ).toBeVisible();
  expect(
    api.requests.filter((request) => request.path === "/api/v1/auth/login"),
  ).toHaveLength(0);

  await fillLogin(page, user.email);
  await expect(page).toHaveURL(/\/account$/);
  await expect(page.getByRole("heading", { name: "내 계정" })).toBeVisible();
  const pair = await storedPair(page);
  expect(pair).toMatchObject({
    accessToken: expect.any(String),
    refreshToken: expect.any(String),
  });
  expect(
    Object.keys(pair!).sort((left, right) => left.localeCompare(right)),
  ).toEqual([
    "accessToken",
    "accessTokenExpiresAt",
    "refreshToken",
    "refreshTokenExpiresAt",
  ]);
  expect(
    await page.evaluate(() => localStorage.getItem("accessToken")),
  ).toBeNull();
  expect(
    await page.evaluate(() => localStorage.getItem("refreshToken")),
  ).toBeNull();
  expect(await context.cookies()).toEqual([]);
  expect(
    api.requests.find((request) => request.path === userPath(user.id))
      ?.authorization,
  ).toBe(`Bearer ${pair!.accessToken}`);

  await page.reload();
  await expect(page).toHaveURL(/\/account$/);
  await expect(page.getByRole("heading", { name: "내 계정" })).toBeVisible();
  await page.goto("/");
  await page.goto("/account");
  await expect(page.getByRole("heading", { name: "내 계정" })).toBeVisible();
  expect(await storedPair(page)).toEqual(pair);
  expect(pageErrors).toEqual([]);
});

test("사용자 경로 ID가 Bearer token family와 다르면 직접 호출한 API가 403을 반환한다", async ({ request }) => {
  const owner = api.addUser("path-owner@example.com");
  const other = api.addUser("path-other@example.com");
  const pair = api.issuePair(owner.id);
  const response = await request.get(testApiOrigin + userPath(other.id), {
    headers: { authorization: `Bearer ${pair.accessToken}` },
  });
  expect(response.status()).toBe(403);
  expect(
    api.requests.find((item) => item.path === userPath(other.id))?.authorization,
  ).toBe(`Bearer ${pair.accessToken}`);
});

test("회원가입 이메일 코드와 비밀번호 확인을 거쳐 계정을 만든다", async ({
  page,
  context,
}) => {
  await page.goto("/signup");
  await requestSignupCode(page, "new-user@example.com");
  await expect(
    page.getByRole("heading", { name: "계정 정보 입력" }),
  ).toBeVisible();
  await field(page, "닉네임").fill("새 사용자");
  await field(page, "새 비밀번호").fill(newPassword);
  await field(page, "새 비밀번호 확인").fill("다른비밀번호!789012");
  await page.getByRole("button", { name: "회원가입 완료" }).click();
  await expect(field(page, "새 비밀번호 확인")).toHaveAccessibleDescription(
    /비밀번호가 일치하지 않습니다\./,
  );
  await field(page, "새 비밀번호 확인").fill(newPassword);
  await page.getByRole("button", { name: "회원가입 완료" }).click();

  await expect(page).toHaveURL(/\/account$/);
  await expect(page.getByText("new-user@example.com")).toBeVisible();
  const completeRequest = api.requests.find(
    (request) => request.path === "/api/v1/auth/signup/complete",
  );
  expect(completeRequest?.body).toMatchObject({
    nickname: "새 사용자",
    password: newPassword,
  });
  expect(completeRequest?.body).not.toHaveProperty("email");
  expect((await storedPair(page))?.accessToken).toEqual(expect.any(String));
  expect(await context.cookies()).toEqual([]);
});

test("비밀번호 재설정 인증 후 새 비밀번호로 다시 로그인한다", async ({
  page,
}) => {
  api.addUser("reset@example.com");
  await page.goto("/password-reset");
  await requestSignupCode(page, "reset@example.com");
  await expect(
    page.getByRole("heading", { name: "새 비밀번호 설정" }),
  ).toBeVisible();
  await completeNewPassword(page);
  await page.getByRole("button", { name: "비밀번호 변경" }).click();
  await expect(
    page.getByRole("heading", { name: "비밀번호를 변경했습니다" }),
  ).toBeVisible();
  await page.getByRole("link", { name: "로그인으로 이동" }).click();
  await fillLogin(page, "reset@example.com", newPassword);
  await expect(page).toHaveURL(/\/account$/);
  expect(
    api.requests.some(
      (request) => request.path === "/api/v1/auth/password-reset/complete",
    ),
  ).toBe(true);
});

test("탈퇴 계정 복구도 새 비밀번호로 로그인 pair를 발급한다", async ({
  page,
  context,
}) => {
  api.addUser("restore@example.com", defaultPassword, "복구 사용자", true);
  await page.goto("/recovery");
  await requestSignupCode(page, "restore@example.com");
  await expect(page.getByRole("heading", { name: "계정 복구" })).toBeVisible();
  await completeNewPassword(page);
  await page.getByRole("button", { name: "계정 복구" }).click();
  await expect(page).toHaveURL(/\/account$/);
  await expect(page.getByText("restore@example.com")).toBeVisible();
  expect(
    api.requests.some(
      (request) => request.path === "/api/v1/auth/recovery/complete",
    ),
  ).toBe(true);
  expect((await storedPair(page))?.refreshToken).toEqual(expect.any(String));
  expect(await context.cookies()).toEqual([]);
});

test("계정에서 닉네임·비밀번호를 바꾸고 탈퇴한다", async ({ page }) => {
  const { user } = await addPageSession(page, "account@example.com");
  await page.goto("/account");
  await expect(page.getByRole("heading", { name: "내 계정" })).toBeVisible();

  await page.getByRole("link", { name: "계정 관리", exact: true }).click();
  await expect(page.getByRole("heading", { name: "계정 관리" })).toBeVisible();
  await page.getByRole("link", { name: "닉네임 변경" }).click();
  await expect(page).toHaveURL(/\/account\/settings\/nickname$/);
  await field(page, "닉네임").fill("바꾼 사용자");
  await page.getByRole("button", { name: "닉네임 저장" }).click();
  await expect(page.getByText("닉네임을 변경했습니다.")).toBeVisible();
  expect(
    api.requests.filter(
      (request) =>
        request.method === "PATCH" && request.path === userPath(user.id),
    ),
  ).toHaveLength(1);

  await page.getByRole("link", { name: "계정 관리로 돌아가기" }).click();
  await page.getByRole("link", { name: "비밀번호 변경" }).click();
  await expect(page).toHaveURL(/\/account\/settings\/password$/);
  await field(page, "현재 비밀번호").fill(defaultPassword);
  await field(page, "새 비밀번호").fill(newPassword);
  await field(page, "새 비밀번호 확인").fill(newPassword);
  await page.getByRole("button", { name: "비밀번호 변경" }).click();
  await expect(
    page.getByRole("heading", { name: "비밀번호를 변경했습니다" }),
  ).toBeVisible();
  expect(await storedPair(page)).toBeNull();
  await page.getByRole("button", { name: "로그인으로 이동" }).click();
  await fillLogin(page, "account@example.com", newPassword);
  await expect(page.getByRole("heading", { name: "내 계정" })).toBeVisible();

  await page.getByRole("link", { name: "계정 관리", exact: true }).click();
  await page.getByRole("link", { name: "계정 탈퇴" }).click();
  await expect(page).toHaveURL(/\/account\/settings\/withdraw$/);
  await field(page, "탈퇴할 계정의 비밀번호").fill(newPassword);
  await field(page, "계정 탈퇴에 동의합니다").check();
  await page.getByRole("button", { name: "계정 탈퇴" }).click();
  await expect(
    page.getByRole("heading", { name: "계정 탈퇴가 완료되었습니다" }),
  ).toBeVisible();
  expect(await storedPair(page)).toBeNull();
});

test("A의 비밀번호 변경 응답이 늦게 와도 B 세션과 계정 화면을 보존한다", async ({
  page,
  context,
}) => {
  const first = api.addUser(
    "password-a@example.com",
    defaultPassword,
    "첫 사용자",
  );
  const second = api.addUser(
    "password-b@example.com",
    defaultPassword,
    "다른 사용자",
  );
  const firstPair = api.issuePair(first.id);
  await storePair(page, firstPair);
  await page.goto("/account/settings/password");
  await expect(page.getByText(first.email)).toBeVisible();

  const gate = api.holdNextRequest("POST", userPath(first.id, "/password"));
  await field(page, "현재 비밀번호").fill(defaultPassword);
  await field(page, "새 비밀번호").fill(newPassword);
  await field(page, "새 비밀번호 확인").fill(newPassword);
  await page.getByRole("button", { name: "비밀번호 변경" }).click();
  await gate.entered;

  const secondTab = await context.newPage();
  await secondTab.goto("/login");
  await fillLogin(secondTab, second.email);
  await expect(secondTab).toHaveURL(/\/account$/);
  const secondPair = await storedPair(secondTab);
  expect(secondPair?.accessToken).not.toBe(firstPair.accessToken);
  await expect.poll(() => storedPair(page)).toEqual(secondPair);

  const passwordChangeResponse = page.waitForResponse(
    (response) =>
      new URL(response.url()).pathname === userPath(first.id, "/password") &&
      response.request().method() === "POST" &&
      response.status() === 204,
  );
  gate.release();
  const response = await passwordChangeResponse;
  await response.finished();
  await expect(
    page.getByRole("button", { name: "비밀번호 변경" }),
  ).toBeEnabled();
  await expect(page.getByRole("heading", { name: "비밀번호 변경" })).toBeVisible();
  await expect(page.getByText(second.email)).toBeVisible();
  await expect(field(page, "현재 비밀번호")).toHaveValue("");
  await expect(field(page, "새 비밀번호")).toHaveValue("");
  await expect(field(page, "새 비밀번호 확인")).toHaveValue("");
  await expect(
    page.getByRole("heading", { name: "비밀번호를 변경했습니다" }),
  ).toHaveCount(0);
  expect(await storedPair(page)).toEqual(secondPair);
  expect(
    api.requests.find(
      (request) =>
        request.method === "POST" && request.path === userPath(first.id, "/password"),
    )?.authorization,
  ).toBe(`Bearer ${firstPair.accessToken}`);
});

test("만료 access token은 한 번 refresh한 뒤 요청을 다시 보낸다", async ({
  page,
  context,
}) => {
  const user = api.addUser("refresh@example.com");
  const originalPair = api.issuePair(user.id);
  api.expireAccess(originalPair);
  await storePair(page, originalPair);
  await page.goto("/account");
  await expect(page.getByRole("heading", { name: "내 계정" })).toBeVisible();

  const refreshRequests = api.requests.filter(
    (request) => request.path === "/api/v1/auth/refresh",
  );
  expect(refreshRequests).toHaveLength(1);
  expect(refreshRequests[0].body.refreshToken).toBe(originalPair.refreshToken);
  const meRequests = api.requests.filter(
    (request) => request.path === userPath(user.id) && request.method === "GET",
  );
  expect(meRequests.map((request) => request.authorization)).toEqual([
    `Bearer ${originalPair.accessToken}`,
    `Bearer ${(await storedPair(page))?.accessToken}`,
  ]);
  expect((await storedPair(page))?.refreshToken).not.toBe(
    originalPair.refreshToken,
  );
  expect(await context.cookies()).toEqual([]);
});

test("동시 탭은 Web Locks 아래 refresh를 한 번만 회전한다", async ({
  page,
  context,
}) => {
  const user = api.addUser("tabs@example.com");
  const originalPair = api.issuePair(user.id);
  api.expireAccess(originalPair);
  await storePair(page, originalPair);
  const gate = api.holdNextRefresh();
  await page.goto("/account");
  await gate.entered;

  const secondTab = await context.newPage();
  await secondTab.goto("/account");
  await api.waitForRequests(
    (requests) =>
      requests.filter((request) => request.path === userPath(user.id)).length >=
      2,
  );
  gate.release();
  await expect(page.getByRole("heading", { name: "내 계정" })).toBeVisible();
  await expect(
    secondTab.getByRole("heading", { name: "내 계정" }),
  ).toBeVisible();
  expect(
    api.requests.filter((request) => request.path === "/api/v1/auth/refresh"),
  ).toHaveLength(1);
  expect((await storedPair(page))?.refreshToken).not.toBe(
    originalPair.refreshToken,
  );
});

test("refresh가 401이면 세션 pair와 계정 화면을 지운다", async ({ page }) => {
  const user = api.addUser("expired@example.com");
  const pair = api.issuePair(user.id);
  api.expireAccess(pair);
  api.failRefreshWith(401);
  await storePair(page, pair);
  await page.goto("/account");
  await expect(page).toHaveURL(/\/login$/);
  expect(await storedPair(page)).toBeNull();
  expect(
    api.requests.filter((request) => request.path === "/api/v1/auth/refresh"),
  ).toHaveLength(1);
});

test("refresh 네트워크 장애 때 기존 pair를 보존한다", async ({ page }) => {
  const user = api.addUser("temporary-failure@example.com");
  const pair = api.issuePair(user.id);
  api.expireAccess(pair);
  api.failRefreshWith(503);
  await storePair(page, pair);
  await page.goto("/account");
  await expect(
    page.getByText("계정 정보를 불러오지 못했습니다."),
  ).toBeVisible();
  await expect(page.getByRole("button", { name: "다시 시도" })).toBeVisible();
  expect(await storedPair(page)).toEqual(pair);
  expect(
    api.requests.filter((request) => request.path === "/api/v1/auth/refresh")
      .length,
  ).toBeGreaterThan(0);
});

test("logout이 refresh 대기 중 완료되면 응답이 기존 pair를 복원하지 않는다", async ({
  page,
  context,
}) => {
  const user = api.addUser("logout-race@example.com");
  const pair = api.issuePair(user.id);
  api.expireAccess(pair);
  await storePair(page, pair);
  const gate = api.holdNextRefresh();
  await page.goto("/account");
  await gate.entered;

  const secondTab = await context.newPage();
  await secondTab.goto("/account");
  await expect(
    secondTab.getByRole("button", { name: "로그아웃" }),
  ).toBeVisible();
  await secondTab.getByRole("button", { name: "로그아웃" }).click();
  await expect.poll(() => storedPair(page)).toBeNull();
  gate.release();
  await expect(page).toHaveURL(/\/login$/);
  expect(await storedPair(page)).toBeNull();
});

test("계정이 바뀐 뒤 늦은 A 탭의 401 요청을 B 토큰으로 다시 보내지 않는다", async ({
  page,
  context,
}) => {
  const first = api.addUser("first@example.com", defaultPassword, "첫 사용자");
  const second = api.addUser(
    "second@example.com",
    defaultPassword,
    "다른 사용자",
  );
  const firstPair = api.issuePair(first.id);
  await storePair(page, firstPair);
  await page.goto("/account/settings/nickname");
  await expect(field(page, "닉네임")).toHaveValue("첫 사용자");
  const gate = api.holdNextResponse("PATCH", userPath(first.id), 401);
  await field(page, "닉네임").fill("A의 늦은 변경");
  await page.getByRole("button", { name: "닉네임 저장" }).click();
  await gate.entered;

  const secondTab = await context.newPage();
  await secondTab.goto("/login");
  await fillLogin(secondTab, second.email);
  await expect(secondTab).toHaveURL(/\/account$/);
  const secondPair = await storedPair(secondTab);
  expect(secondPair?.accessToken).not.toBe(firstPair.accessToken);
  gate.release();

  await expect(field(page, "닉네임")).toHaveValue("다른 사용자");
  await expect
    .poll(() =>
      api.requests.filter(
        (request) =>
          request.method === "PATCH" && request.path === userPath(first.id),
      ),
    )
    .toHaveLength(1);
  expect(
    api.requests.find((request) => request.method === "PATCH")?.authorization,
  ).toBe(`Bearer ${firstPair.accessToken}`);
  expect(await storedPair(page)).toEqual(secondPair);
  expect(api.userByIdForTest(second.id)?.nickname).toBe("다른 사용자");
});

test("인증 화면과 계정 화면은 모바일·데스크톱에서 hydration 오류나 가로 넘침 없이 보인다", async ({
  page,
}, testInfo) => {
  const user = api.addUser("layout@example.com");
  const pair = api.issuePair(user.id);
  await storePair(page, pair);
  const errors: string[] = [];
  page.on("pageerror", (error) => errors.push(error.message));
  const routes = [
    { path: "/login", heading: "로그인" },
    { path: "/signup", heading: "회원가입" },
    { path: "/password-reset", heading: "비밀번호 재설정" },
    { path: "/recovery", heading: "계정 복구" },
    { path: "/account", heading: "내 계정" },
    { path: "/account/settings", heading: "계정 관리" },
    { path: "/account/settings/nickname", heading: "닉네임 변경" },
    { path: "/account/settings/password", heading: "비밀번호 변경" },
    { path: "/account/settings/withdraw", heading: "계정 탈퇴" },
  ];

  for (const width of [375, 1280]) {
    await page.setViewportSize({ width, height: 900 });
    for (const route of routes) {
      await page.goto(route.path);
      await expect(
        page.getByRole("heading", { name: route.heading }),
      ).toBeVisible();
      if (route.path === "/account/settings/nickname") {
        await expect(field(page, "닉네임")).toBeVisible();
      }
      expect(
        await page.evaluate(
          () => document.documentElement.scrollWidth > innerWidth,
        ),
      ).toBe(false);
      if (route.path === "/login" || route.path === "/account") {
        await page.screenshot({
          path: testInfo.outputPath(`auth-${width}-${route.path.slice(1)}.png`),
        });
      }
    }
  }
  expect(errors).toEqual([]);
});

test("이메일을 변경하면 이전 코드 확인 응답을 무시한다", async ({ page }) => {
  await page.goto("/signup");
  await field(page, "이메일").fill("old-code@example.com");
  await page.getByRole("button", { name: "인증 코드 보내기" }).click();
  await expect(field(page, "인증 코드")).toBeVisible();
  const path = "/api/v1/auth/signup/verify-email-code";
  const gate = api.holdNextRequest("POST", path);
  await field(page, "인증 코드").fill(testEmailCode);
  await page.getByRole("button", { name: "코드 확인" }).click();
  await gate.entered;
  await page.getByRole("button", { name: "이메일 주소 변경" }).click();
  await field(page, "이메일").fill("new-code@example.com");
  const response = page.waitForResponse((result) => new URL(result.url()).pathname === path);
  gate.release();
  await (await response).finished();
  await expect(field(page, "이메일")).toHaveValue("new-code@example.com");
  await page.getByRole("button", { name: "인증 코드 보내기" }).click();
  await expect(page.getByText("입력한 이메일 주소: new-code@example.com")).toBeVisible();
});

test("재전송 제한은 실제 경과 시간을 기준으로 해제한다", async ({ page }) => {
  await page.clock.install();
  await page.goto("/signup");
  await field(page, "이메일").fill("cooldown@example.com");
  await page.getByRole("button", { name: "인증 코드 보내기" }).click();
  await expect(page.getByRole("button", { name: /초 뒤 다시 보내기/ })).toBeDisabled();
  await page.clock.fastForward(61_000);
  await expect(page.getByRole("button", { name: "인증 코드 다시 보내기" })).toBeEnabled();
});

test("프로필 재조회 중 편집한 닉네임을 유지한다", async ({ page }) => {
  const { user } = await addPageSession(page, "draft@example.com");
  await page.goto("/account/settings/nickname");
  await expect(field(page, "닉네임")).toHaveValue(user.nickname);
  await field(page, "닉네임").fill("편집 중");
  const path = userPath(user.id);
  await page.route(testApiOrigin + path, (route) => route.request().method() === "OPTIONS" ? route.continue() : route.fulfill({
    headers: { "Access-Control-Allow-Origin": testWebOrigin },
    json: { ...user, email: "updated-draft@example.com", nickname: "서버 변경" },
  }));
  const response = page.waitForResponse((result) => new URL(result.url()).pathname === path && result.request().method() === "GET");
  await page.evaluate(() => {
    Object.defineProperty(document, "visibilityState", { configurable: true, value: "hidden" });
    window.dispatchEvent(new Event("visibilitychange"));
    Object.defineProperty(document, "visibilityState", { configurable: true, value: "visible" });
    window.dispatchEvent(new Event("visibilitychange"));
  });
  await (await response).finished();
  await expect(page.getByText("updated-draft@example.com")).toBeVisible();
  await expect(field(page, "닉네임")).toHaveValue("편집 중");
});
