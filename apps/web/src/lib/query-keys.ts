export const queryKeys = {
  menuHistory: (hanbiId: string, initialPageSignature: string) =>
    ['menu-history', hanbiId, initialPageSignature] as const,
} as const;
