export const queryKeys = {
  menuHistory: (hanbiId: string, initialPageSignature: string) =>
    ['menu-history', hanbiId, initialPageSignature] as const,
  private: {
    all: ['private'] as const,
    user: (userId: string, sessionId: string) => ['private', 'user', userId, sessionId] as const,
    me: (userId: string, sessionId: string) => ['private', 'user', userId, sessionId, 'me'] as const,
    hanbiLikes: (userId: string, sessionId: string) => ['private', 'user', userId, sessionId, 'hanbi-likes'] as const,
    todayMenus: (userId: string, sessionId: string) => ['private', 'user', userId, sessionId, 'today-menus'] as const,
  },
} as const;
