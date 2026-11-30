function extractPageItems(data, itemsKey) {
  if (!data || typeof data !== 'object') return [];
  if (itemsKey && Array.isArray(data[itemsKey])) return data[itemsKey];
  return (
    data.items ||
    data.users ||
    data.workstations ||
    data.allocations ||
    data.systems ||
    []
  );
}

export async function fetchAllPages(getPage, params = {}, options = {}) {
  const { itemsKey } = options;
  const firstResponse = await getPage({ ...params, page: 1, limit: 100 });
  const firstItems = extractPageItems(firstResponse.data, itemsKey);
  const pages = firstResponse.data.pagination?.pages || 1;

  if (pages <= 1) return firstItems;

  const remainingResponses = await Promise.all(
    Array.from({ length: pages - 1 }, (_, index) =>
      getPage({ ...params, page: index + 2, limit: 100 })
    )
  );

  return [
    ...firstItems,
    ...remainingResponses.flatMap((response) =>
      extractPageItems(response.data, itemsKey)
    ),
  ];
}
