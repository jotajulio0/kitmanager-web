function extractApiPathname(url: string): string {
  const withoutOrigin = url.replace(/^https?:\/\/[^/]+/i, '');
  const queryIndex = withoutOrigin.indexOf('?');
  const hashIndex = withoutOrigin.indexOf('#');
  const cutIndex =
    queryIndex >= 0 && hashIndex >= 0
      ? Math.min(queryIndex, hashIndex)
      : queryIndex >= 0
        ? queryIndex
        : hashIndex;
  return cutIndex >= 0 ? withoutOrigin.slice(0, cutIndex) : withoutOrigin;
}

/**
 * Returns true for unauthenticated electronic-signature endpoints that must
 * never receive Staff or Tenant Portal Bearer tokens, refresh-token flows, or
 * login redirects.
 */
export function isPublicSignatureApiPath(url: string): boolean {
  const pathname = extractApiPathname(url);
  return (
    pathname === '/api/v1/public/signatures' ||
    pathname.startsWith('/api/v1/public/signatures/') ||
    pathname === '/api/v1/signatures/verify' ||
    pathname.startsWith('/api/v1/signatures/verify/')
  );
}
