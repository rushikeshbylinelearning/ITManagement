export async function fetchAllPages(getPage, params = {}) {
  const firstResponse = await getPage({ ...params, page: 1, limit: 100 });
  const firstItems = firstResponse.data.items || [];
  const pages = firstResponse.data.pagination?.pages || 1;

  if (pages <= 1) return firstItems;

  const remainingResponses = await Promise.all(
    Array.from({ length: pages - 1 }, (_, index) =>
      getPage({ ...params, page: index + 2, limit: 100 })
    )
  );

  return [
    ...firstItems,
    ...remainingResponses.flatMap((response) => response.data.items || []),
  ];
}
