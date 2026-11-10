import { useCallback, useEffect, useMemo, useRef, useState } from 'react';

const defaultGetItemId = (item) => item._id;

export function useBulkSelection(items, getItemId = defaultGetItemId, resetKey = null) {
  const [selectedIds, setSelectedIds] = useState(() => new Set());
  const [itemRegistry, setItemRegistry] = useState(() => new Map());
  const getItemIdRef = useRef(getItemId);
  getItemIdRef.current = getItemId;

  useEffect(() => {
    setSelectedIds(new Set());
    setItemRegistry(new Map());
  }, [resetKey]);

  useEffect(() => {
    setItemRegistry((prev) => {
      const next = new Map(prev);
      for (const item of items) {
        next.set(getItemIdRef.current(item), item);
      }
      return next;
    });
  }, [items]);

  const pageIds = useMemo(() => items.map(getItemId), [items, getItemId]);

  const registerItems = useCallback(
    (extraItems) => {
      if (!extraItems?.length) return;
      setItemRegistry((prev) => {
        const next = new Map(prev);
        for (const item of extraItems) {
          next.set(getItemIdRef.current(item), item);
        }
        return next;
      });
    },
    []
  );

  const selectedCount = selectedIds.size;

  const visibleSelectedCount = useMemo(() => {
    let count = 0;
    for (const id of pageIds) {
      if (selectedIds.has(id)) count += 1;
    }
    return count;
  }, [pageIds, selectedIds]);

  const allVisibleSelected = pageIds.length > 0 && visibleSelectedCount === pageIds.length;

  const toggle = useCallback((id) => {
    setSelectedIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  }, []);

  const toggleAllVisible = useCallback(() => {
    setSelectedIds((prev) => {
      const next = new Set(prev);
      if (allVisibleSelected) {
        for (const id of pageIds) next.delete(id);
      } else {
        for (const id of pageIds) next.add(id);
      }
      return next;
    });
  }, [allVisibleSelected, pageIds]);

  const selectAllVisible = useCallback(() => {
    setSelectedIds((prev) => {
      const next = new Set(prev);
      for (const id of pageIds) next.add(id);
      return next;
    });
  }, [pageIds]);

  const selectMany = useCallback((ids) => {
    setSelectedIds((prev) => {
      const next = new Set(prev);
      for (const id of ids) next.add(id);
      return next;
    });
  }, []);

  const selectByPredicate = useCallback(
    (pool, predicate) => {
      const matched = pool.filter(predicate);
      selectMany(matched.map((item) => getItemIdRef.current(item)));
      return matched;
    },
    [selectMany]
  );

  const clear = useCallback(() => setSelectedIds(new Set()), []);

  const isSelected = useCallback((id) => selectedIds.has(id), [selectedIds]);

  const getSelectedItems = useCallback(() => {
    const resolved = [];
    for (const id of selectedIds) {
      const item = itemRegistry.get(id);
      if (item) resolved.push(item);
    }
    return resolved;
  }, [itemRegistry, selectedIds]);

  return {
    selectedIds,
    selectedCount,
    visibleSelectedCount,
    allVisibleSelected,
    toggle,
    toggleAllVisible,
    selectAllVisible,
    selectMany,
    selectByPredicate,
    registerItems,
    clear,
    isSelected,
    getSelectedItems,
  };
}

export async function runBulkIds(ids, action) {
  const results = await Promise.allSettled(ids.map((id) => action(id)));
  const failed = results.filter((r) => r.status === 'rejected').length;
  return { failed, succeeded: ids.length - failed };
}
