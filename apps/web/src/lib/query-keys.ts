export const queryKeys = {
  menuHistory: (hanbiId: string, initialPageSignature: string) =>
    ['menu-history', hanbiId, initialPageSignature] as const,
  private: {
    all: ['private'] as const,
    user: (userId: string, sessionId: string) => ['private', 'user', userId, sessionId] as const,
    me: (userId: string, sessionId: string) => ['private', 'user', userId, sessionId, 'me'] as const,
  },
} as const;
