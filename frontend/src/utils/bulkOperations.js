export function partitionForAction(items, canApply, getSkipReason) {
  const eligible = [];
  const skipped = [];

  for (const item of items) {
    if (canApply(item)) {
      eligible.push(item);
    } else {
      skipped.push({
        item,
        reason: getSkipReason ? getSkipReason(item) : 'Not eligible for this action',
      });
    }
  }

  return { eligible, skipped };
}

export async function runBulkDetailed(items, perItemAction, { concurrency = 4 } = {}) {
  const succeeded = [];
  const failed = [];

  for (let i = 0; i < items.length; i += concurrency) {
    const batch = items.slice(i, i + concurrency);
    const results = await Promise.allSettled(batch.map((item) => perItemAction(item)));

    results.forEach((result, index) => {
      const item = batch[index];
      if (result.status === 'fulfilled') {
        succeeded.push(item);
      } else {
        failed.push({
          item,
          error:
            result.reason?.response?.data?.message ||
            result.reason?.message ||
            'Unknown error',
        });
      }
    });
  }

  return {
    succeeded,
    failed,
    total: items.length,
  };
}

export function summarizeByField(items, getField, labels = {}) {
  const counts = {};
  for (const item of items) {
    const key = getField(item) ?? 'unknown';
    counts[key] = (counts[key] || 0) + 1;
  }

  return Object.entries(counts).map(([key, count]) => ({
    key,
    label: labels[key] || String(key),
    count,
  }));
}
