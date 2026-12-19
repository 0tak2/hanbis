import {
  createServer,
  type IncomingMessage,
  type Server,
  type ServerResponse,
} from "node:http";
import { handleTestCors } from "./api-cors";
import type { HanbiToday } from "@hanbis/contracts/hanbi";

export type TestUser = {
  id: string;
  email: string;
  nickname: string;
  emailVerifiedAt: string;
  createdAt: string;
};

export type TestTokenPair = {
  accessToken: string;
  refreshToken: string;
  accessTokenExpiresAt: string;
  refreshTokenExpiresAt: string;
};

export type AuthRequestRecord = {
  method: string;
  path: string;
  authorization: string | null;
  body: Record<string, unknown>;
};

type FakeAccount = { user: TestUser; password: string; withdrawn: boolean };
type TokenOwner = { userId: string; sessionId: string };
type Gate = {
  entered: Promise<void>;
  markEntered: () => void;
  release: () => void;
  wait: Promise<void>;
};

export const testEmailCode = "AbCdEfGhIjKlMnOpQr_9-z";

const responseMessage =
  "메일함을 확인해 주세요. 인증 메일이 도착하지 않으면 잠시 후 다시 요청해 주세요.";

function tokenFor(
  userId: string,
  sessionId: string,
  generation: number,
  type: "access" | "refresh",
  issuedAt: number,
  expiresAt: number,
) {
  const header = Buffer.from(
    JSON.stringify({ alg: "HS256", typ: "JWT" }),
  ).toString("base64url");
  const payload = Buffer.from(
    JSON.stringify({
      sub: userId,
      sid: sessionId,
      type,
      iat: issuedAt,
      exp: expiresAt,
      jti: `test-${type}-${generation}`,
    }),
  ).toString("base64url");
  return `${header}.${payload}.test-signature-${generation}`;
}

function readBody(request: IncomingMessage): Promise<Record<string, unknown>> {
  return new Promise((resolve, reject) => {
    const chunks: Buffer[] = [];
    request.on("data", (chunk: Buffer) => chunks.push(chunk));
    request.on("end", () => {
      if (chunks.length === 0) {
        resolve({});
        return;
      }
      try {
        resolve(
          JSON.parse(Buffer.concat(chunks).toString("utf8")) as Record<
            string,
            unknown
          >,
        );
      } catch (error) {
        reject(error);
      }
    });
    request.on("error", reject);
  });
}

function respond(response: ServerResponse, status: number, value?: unknown) {
  response.statusCode = status;
  if (status === 204) {
    response.end();
    return;
  }
  response.setHeader("Content-Type", "application/json");
  response.end(JSON.stringify(value ?? {}));
}

export class AuthApiServer {
  private server: Server | undefined;
  private sequence = 0;
  private readonly accounts = new Map<string, FakeAccount>();
  private readonly userById = new Map<string, FakeAccount>();
  private readonly grants = new Map<
    string,
    { email: string; purpose: string }
  >();
  private readonly codes = new Map<string, string>();
  private readonly accessOwners = new Map<string, TokenOwner>();
  private readonly refreshOwners = new Map<string, TokenOwner>();
  private readonly usedRefreshTokens = new Set<string>();
  private readonly expiredAccessTokens = new Set<string>();
  private readonly revokedSessions = new Set<string>();
  private readonly hanbiLikes = new Map<string, string[]>();
  private hanbis: HanbiToday[] = [];
  private readonly waiters = new Set<() => void>();
  private readonly gates = new Set<Gate>();
  private nextRefreshGate: Gate | undefined;
  private nextMeGate: { userId: string; gate: Gate } | undefined;
  private readonly responseGates = new Map<
    string,
    { gate: Gate; status?: number }
  >();
  private refreshFailureStatus: number | undefined;

  readonly requests: AuthRequestRecord[] = [];

  async start() {
    this.server = createServer((request, response) => {
      if (handleTestCors(request, response)) return;
      void this.handle(request, response).catch(() =>
        respond(response, 500, { message: "테스트 API 오류" }),
      );
    });
    await new Promise<void>((resolve, reject) => {
      this.server!.once("error", reject);
      this.server!.listen(4411, "127.0.0.1", resolve);
    });
  }

  async close() {
    if (!this.server) return;
    this.releaseGates();
    await new Promise<void>((resolve, reject) => {
      this.server!.close((error) => (error ? reject(error) : resolve()));
    });
    this.server = undefined;
  }

  reset() {
    this.releaseGates();
    this.sequence = 0;
    this.accounts.clear();
    this.userById.clear();
    this.grants.clear();
    this.codes.clear();
    this.accessOwners.clear();
    this.refreshOwners.clear();
    this.usedRefreshTokens.clear();
    this.expiredAccessTokens.clear();
    this.revokedSessions.clear();
    this.hanbiLikes.clear();
    this.hanbis = [];
    this.requests.length = 0;
    this.nextRefreshGate = undefined;
    this.nextMeGate = undefined;
    this.responseGates.clear();
    this.refreshFailureStatus = undefined;
  }

  addUser(
    email: string,
    password = "HanbisPassword!123",
    nickname = "김사용자",
    withdrawn = false,
  ) {
    const id = String(++this.sequence);
    const account = {
      user: {
        id,
        email: email.trim().toLowerCase(),
        nickname,
        emailVerifiedAt: "2026-12-12T00:00:00.000Z",
        createdAt: "2026-12-12T00:00:00.000Z",
      },
      password,
      withdrawn,
    };
    this.accounts.set(account.user.email, account);
    this.userById.set(id, account);
    return account.user;
  }

  issuePair(
    userId: string,
    sessionId = `session-${userId}-${++this.sequence}`,
  ): TestTokenPair {
    const generation = ++this.sequence;
    const issuedAt = Math.floor(Date.now() / 1000);
    const accessExpiresAt = issuedAt + 5 * 60;
    const refreshExpiresAt = issuedAt + 7 * 24 * 60 * 60;
    const accessToken = tokenFor(
      userId,
      sessionId,
      generation,
      "access",
      issuedAt,
      accessExpiresAt,
    );
    const refreshToken = tokenFor(
      userId,
      sessionId,
      generation,
      "refresh",
      issuedAt,
      refreshExpiresAt,
    );
    const owner = { userId, sessionId };
    this.accessOwners.set(accessToken, owner);
    this.refreshOwners.set(refreshToken, owner);
    return {
      accessToken,
      refreshToken,
      accessTokenExpiresAt: new Date(accessExpiresAt * 1000).toISOString(),
      refreshTokenExpiresAt: new Date(refreshExpiresAt * 1000).toISOString(),
    };
  }

  expireAccess(pair: TestTokenPair) {
    this.expiredAccessTokens.add(pair.accessToken);
  }

  userByIdForTest(id: string) {
    return this.userById.get(id)?.user;
  }

  setHanbis(hanbis: HanbiToday[]) {
    this.hanbis = hanbis;
  }

  setHanbiLikes(userId: string, hanbiIds: string[]) {
    this.hanbiLikes.set(userId, hanbiIds);
  }

  failRefreshWith(status: number) {
    this.refreshFailureStatus = status;
  }

  holdNextRefresh(): Gate {
    const gate = this.createGate();
    this.nextRefreshGate = gate;
    return gate;
  }

  holdNextResponse(method: string, path: string, status = 401): Gate {
    const gate = this.createGate();
    this.responseGates.set(`${method} ${path}`, { gate, status });
    return gate;
  }

  holdNextRequest(method: string, path: string): Gate {
    const gate = this.createGate();
    this.responseGates.set(`${method} ${path}`, { gate });
    return gate;
  }

  async waitForRequests(predicate: (records: AuthRequestRecord[]) => boolean) {
    if (predicate(this.requests)) return;
    await new Promise<void>((resolve, reject) => {
      const timeout = setTimeout(() => {
        this.waiters.delete(check);
        reject(
          new Error(`테스트 API 요청 대기 시간 초과: ${this.requests.length}`),
        );
      }, 10_000);
      const check = () => {
        if (!predicate(this.requests)) return;
        clearTimeout(timeout);
        this.waiters.delete(check);
        resolve();
      };
      this.waiters.add(check);
      check();
    });
  }

  private createGate(): Gate {
    let resolveWait!: () => void;
    let enter!: () => void;
    const wait = new Promise<void>((resolve) => {
      resolveWait = resolve;
    });
    const entered = new Promise<void>((resolve) => {
      enter = resolve;
    });
    const gate = {
      entered,
      wait,
      release: () => {
        resolveWait();
        this.gates.delete(gate);
      },
      markEntered: enter,
    };
    this.gates.add(gate);
    return gate;
  }

  private releaseGates() {
    for (const gate of [...this.gates]) gate.release();
  }

  private async waitForResponse(method: string, path: string) {
    const pending = this.responseGates.get(`${method} ${path}`);
    if (!pending) return undefined;
    this.responseGates.delete(`${method} ${path}`);
    pending.gate.markEntered();
    await pending.gate.wait;
    return pending.status;
  }

  private notifyRequestWaiters() {
    for (const waiter of [...this.waiters]) waiter();
  }

  private async handle(request: IncomingMessage, response: ServerResponse) {
    const url = new URL(request.url ?? "/", "http://127.0.0.1:4411");
    const body = await readBody(request);
    const record = {
      method: request.method ?? "GET",
      path: url.pathname,
      authorization: request.headers.authorization ?? null,
      body,
    };
    const userRoute = /^\/api\/v1\/users\/([1-9]\d{0,18})(\/password)?$/.exec(record.path);
    const requestedUserId = userRoute?.[1];
    const isPasswordRoute = userRoute?.[2] === "/password";
    const likesRoute = /^\/api\/v1\/users\/([1-9]\d{0,18})\/likes\/hanbis(?:\/([1-9]\d{0,18}))?$/.exec(record.path);
    this.requests.push(record);
    this.notifyRequestWaiters();

    if (record.method === "POST" && record.path === "/api/v1/auth/login") {
      const account = this.accounts.get(
        String(body.email ?? "")
          .trim()
          .toLowerCase(),
      );
      if (!account || account.withdrawn || account.password !== body.password) {
        respond(response, 401, {
          message: "이메일 또는 비밀번호를 확인해 주세요.",
        });
        return;
      }
      respond(response, 200, this.authResult(account));
      return;
    }

    const authPath = record.path.replace("/api/v1/auth/", "");
    const [purpose, action] = authPath.split("/");
    if (
      record.method === "POST" &&
      action === "send-email-verification" &&
      ["signup", "password-reset", "recovery"].includes(purpose)
    ) {
      const email = String(body.email ?? "")
        .trim()
        .toLowerCase();
      const account = this.accounts.get(email);
      const eligible =
        purpose === "signup"
          ? !account
          : purpose === "password-reset"
            ? Boolean(account && !account.withdrawn)
            : Boolean(account?.withdrawn);
      if (eligible) this.codes.set(`${purpose}:${email}`, testEmailCode);
      respond(response, 200, { message: responseMessage });
      return;
    }

    if (
      record.method === "POST" &&
      action === "verify-email-code" &&
      ["signup", "password-reset", "recovery"].includes(purpose)
    ) {
      const email = String(body.email ?? "")
        .trim()
        .toLowerCase();
      if (this.codes.get(`${purpose}:${email}`) !== body.code) {
        respond(response, 400, { message: "인증 코드가 올바르지 않거나 만료되었습니다." });
        return;
      }
      const failureStatus = await this.waitForResponse(record.method, record.path);
      if (failureStatus) {
        respond(response, failureStatus, { message: "인증 코드가 올바르지 않거나 만료되었습니다." });
        return;
      }
      const verificationToken = `grant-${purpose}-${email}`;
      this.grants.set(verificationToken, { email, purpose });
      respond(response, 200, { verificationToken });
      return;
    }

    if (
      record.method === "POST" &&
      record.path === "/api/v1/auth/signup/complete"
    ) {
      const grant = this.grants.get(String(body.verificationToken ?? ""));
      if (!grant || grant.purpose !== "signup") {
        respond(response, 400, { message: "이메일 인증을 다시 해 주세요." });
        return;
      }
      const account = this.addUser(
        grant.email,
        String(body.password ?? ""),
        String(body.nickname ?? ""),
      );
      this.grants.delete(String(body.verificationToken));
      respond(response, 201, this.authResult(this.userById.get(account.id)!));
      return;
    }

    if (
      record.method === "POST" &&
      record.path === "/api/v1/auth/password-reset/complete"
    ) {
      const grant = this.grants.get(String(body.verificationToken ?? ""));
      const account = grant && this.accounts.get(grant.email);
      if (
        !grant ||
        grant.purpose !== "password-reset" ||
        !account ||
        account.withdrawn
      ) {
        respond(response, 400, { message: "이메일 인증을 다시 해 주세요." });
        return;
      }
      account.password = String(body.newPassword ?? "");
      this.grants.delete(String(body.verificationToken));
      respond(response, 204);
      return;
    }

    if (
      record.method === "POST" &&
      record.path === "/api/v1/auth/recovery/complete"
    ) {
      const grant = this.grants.get(String(body.verificationToken ?? ""));
      const account = grant && this.accounts.get(grant.email);
      if (!grant || grant.purpose !== "recovery" || !account?.withdrawn) {
        respond(response, 400, { message: "이메일 인증을 다시 해 주세요." });
        return;
      }
      account.withdrawn = false;
      account.password = String(body.newPassword ?? "");
      this.grants.delete(String(body.verificationToken));
      respond(response, 200, this.authResult(account));
      return;
    }

    if (record.method === "POST" && record.path === "/api/v1/auth/refresh") {
      await this.refresh(request, response, String(body.refreshToken ?? ""));
      return;
    }

    if (record.method === "POST" && record.path === "/api/v1/auth/logout") {
      const owner = this.ownerFromAuthorization(record.authorization);
      if (!owner) {
        respond(response, 401, { message: "로그인 정보가 유효하지 않습니다. 다시 로그인해 주세요." });
        return;
      }
      this.revokedSessions.add(owner.sessionId);
      respond(response, 204);
      return;
    }

    if (userRoute && !isPasswordRoute && record.method === "GET") {
      const owner = this.ownerFromAuthorization(record.authorization);
      if (
        !owner ||
        this.expiredAccessTokens.has(record.authorization!.slice(7)) ||
        this.revokedSessions.has(owner.sessionId)
      ) {
        respond(response, 401, { message: "로그인 정보가 유효하지 않습니다. 다시 로그인해 주세요." });
        return;
      }
      if (owner.userId !== requestedUserId) {
        respond(response, 403, { message: "요청한 사용자와 인증 정보가 일치하지 않습니다." });
        return;
      }
      if (this.nextMeGate?.userId === owner.userId) {
        const gate = this.nextMeGate.gate;
        this.nextMeGate = undefined;
        gate.markEntered();
        await gate.wait;
      }
      const account = this.userById.get(owner.userId);
      if (!account || account.withdrawn) {
        respond(response, 401, { message: "로그인 정보가 유효하지 않습니다. 다시 로그인해 주세요." });
        return;
      }
      respond(response, 200, account.user);
      return;
    }

    if (userRoute && !isPasswordRoute && record.method === "PATCH") {
      const owner = this.ownerFromAuthorization(record.authorization);
      const account = owner && this.userById.get(owner.userId);
      if (!account || this.revokedSessions.has(owner.sessionId)) {
        respond(response, 401, { message: "로그인 정보가 유효하지 않습니다. 다시 로그인해 주세요." });
        return;
      }
      if (owner.userId !== requestedUserId) {
        respond(response, 403, { message: "요청한 사용자와 인증 정보가 일치하지 않습니다." });
        return;
      }
      const failureStatus = await this.waitForResponse(
        "PATCH",
        record.path,
      );
      if (failureStatus) {
        respond(response, failureStatus, {
          message: "인증 정보가 만료되었습니다.",
        });
        return;
      }
      account.user.nickname = String(body.nickname ?? account.user.nickname);
      respond(response, 200, account.user);
      return;
    }

    if (userRoute && isPasswordRoute && record.method === "POST") {
      const owner = this.ownerFromAuthorization(record.authorization);
      const account = owner && this.userById.get(owner.userId);
      if (!owner || !account) {
        respond(response, 401, { message: "로그인 정보가 유효하지 않습니다. 다시 로그인해 주세요." });
        return;
      }
      if (owner.userId !== requestedUserId) {
        respond(response, 403, { message: "요청한 사용자와 인증 정보가 일치하지 않습니다." });
        return;
      }
      if (account.password !== body.currentPassword) {
        respond(response, 400, {
          message: "현재 비밀번호가 올바르지 않습니다.",
        });
        return;
      }
      const failureStatus = await this.waitForResponse(
        "POST",
        record.path,
      );
      if (failureStatus) {
        respond(response, failureStatus, {
          message: "인증 정보가 만료되었습니다.",
        });
        return;
      }
      account.password = String(body.newPassword ?? "");
      this.revokedSessions.add(owner.sessionId);
      respond(response, 204);
      return;
    }

    if (userRoute && !isPasswordRoute && record.method === "DELETE") {
      const owner = this.ownerFromAuthorization(record.authorization);
      const account = owner && this.userById.get(owner.userId);
      if (!owner || !account) {
        respond(response, 401, { message: "로그인 정보가 유효하지 않습니다. 다시 로그인해 주세요." });
        return;
      }
      if (owner.userId !== requestedUserId) {
        respond(response, 403, { message: "요청한 사용자와 인증 정보가 일치하지 않습니다." });
        return;
      }
      if (account.password !== body.currentPassword) {
        respond(response, 400, {
          message: "현재 비밀번호가 올바르지 않습니다.",
        });
        return;
      }
      account.withdrawn = true;
      this.revokedSessions.add(owner.sessionId);
      respond(response, 204);
      return;
    }

    if (likesRoute) {
      const owner = this.ownerFromAuthorization(record.authorization);
      if (!owner || this.expiredAccessTokens.has(record.authorization!.slice(7)) || this.revokedSessions.has(owner.sessionId)) {
        respond(response, 401, { message: "로그인이 필요합니다." });
        return;
      }
      if (owner.userId !== likesRoute[1]) {
        respond(response, 403, { message: "다른 사용자의 정보에는 접근할 수 없습니다." });
        return;
      }
      const errorStatus = await this.waitForResponse(record.method, record.path);
      if (errorStatus) {
        respond(response, errorStatus, { message: "즐겨찾기 요청 실패" });
        return;
      }
      const liked = this.hanbiLikes.get(owner.userId) ?? [];
      if (record.method === "GET" && !likesRoute[2]) {
        const cursor = url.searchParams.get("cursor");
        const limit = Number(url.searchParams.get("limit") ?? 20);
        const start = cursor ? liked.indexOf(cursor) + 1 : 0;
        const page = liked.slice(start, start + limit);
        respond(response, 200, {
          items: page.flatMap((id) => this.hanbis.filter((hanbi) => hanbi.id === id)),
          nextCursor: start + limit < liked.length ? page.at(-1) : null,
        });
        return;
      }
      const hanbiId = likesRoute[2];
      if (hanbiId && record.method === "POST") {
        if (!liked.includes(hanbiId)) this.hanbiLikes.set(owner.userId, [hanbiId, ...liked]);
        respond(response, 204);
        return;
      }
      if (hanbiId && record.method === "DELETE") {
        this.hanbiLikes.set(owner.userId, liked.filter((id) => id !== hanbiId));
        respond(response, 204);
        return;
      }
    }

    if (record.method === "GET" && record.path === "/api/v1/hanbis") {
      const owner = this.ownerFromAuthorization(record.authorization);
      if (record.authorization && (!owner || this.expiredAccessTokens.has(record.authorization.slice(7)) || this.revokedSessions.has(owner.sessionId))) {
        respond(response, 401, { message: "로그인이 필요합니다." });
        return;
      }
      const liked = owner ? this.hanbiLikes.get(owner.userId) ?? [] : [];
      respond(response, 200, { date: "2026-12-12",
        hanbis: this.hanbis.filter((hanbi) => !hanbi.isClosed).map((hanbi) => ({ ...hanbi, isLiked: liked.includes(hanbi.id) })) });
      return;
    }

    respond(response, 404, { message: "찾을 수 없습니다." });
  }

  private async refresh(
    _request: IncomingMessage,
    response: ServerResponse,
    refreshToken: string,
  ) {
    if (this.refreshFailureStatus) {
      respond(response, this.refreshFailureStatus, {
        message: "인증 서비스를 일시적으로 이용할 수 없습니다. 잠시 후 다시 시도해 주세요.",
      });
      return;
    }
    const owner = this.refreshOwners.get(refreshToken);
    if (!owner || this.usedRefreshTokens.has(refreshToken)) {
      if (owner) this.revokedSessions.add(owner.sessionId);
      respond(response, 401, { message: "인증 정보가 만료되었습니다." });
      return;
    }
    this.usedRefreshTokens.add(refreshToken);
    const gate = this.nextRefreshGate;
    this.nextRefreshGate = undefined;
    if (gate) {
      gate.markEntered();
      await gate.wait;
    }
    const account = this.userById.get(owner.userId);
    if (!account || account.withdrawn) {
      respond(response, 401, { message: "로그인 정보가 유효하지 않습니다. 다시 로그인해 주세요." });
      return;
    }
    respond(response, 200, this.issuePair(account.user.id, owner.sessionId));
  }

  private authResult(account: FakeAccount, sessionId?: string) {
    return {
      user: account.user,
      tokens: this.issuePair(account.user.id, sessionId),
    };
  }

  private ownerFromAuthorization(
    authorization: string | null,
  ): TokenOwner | undefined {
    if (!authorization?.startsWith("Bearer ")) return undefined;
    const token = authorization.slice(7);
    const owner = this.accessOwners.get(token);
    const account = owner && this.userById.get(owner.userId);
    if (
      !owner ||
      this.expiredAccessTokens.has(token) ||
      this.revokedSessions.has(owner.sessionId) ||
      !account ||
      account.withdrawn
    ) {
      return undefined;
    }
    return owner;
  }
}
