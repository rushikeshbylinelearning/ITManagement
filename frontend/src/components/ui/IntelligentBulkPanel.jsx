import { useMemo, useState } from 'react';
import { Sparkles, ChevronDown, AlertTriangle, CheckCircle2, X } from 'lucide-react';
import Card, { CardContent } from './Card';
import Button from './Button';
import Modal from './Modal';
import Select from './Select';
import Input from './Input';
import { partitionForAction, runBulkDetailed } from '@/utils/bulkOperations';

function BulkResultBanner({ result, onDismiss }) {
  if (!result) return null;
  const { succeeded, failed, actionLabel } = result;

  return (
    <div
      className={`flex items-center justify-between gap-2 rounded-md border px-2.5 py-1.5 text-xs ${
        failed.length
          ? 'border-warning-200 bg-warning-50 text-warning-800'
          : 'border-success-200 bg-success-50 text-success-800'
      }`}
    >
      <span>
        {actionLabel}: {succeeded.length} succeeded
        {failed.length ? `, ${failed.length} failed` : ''}.
      </span>
      <button type="button" className="underline" onClick={onDismiss}>
        Dismiss
      </button>
    </div>
  );
}

export function IntelligentBulkPanel({
  canManage = true,
  visibleItems = [],
  getItemId = (item) => item._id,
  getItemLabel = (item) => item.name || item.title || 'Item',
  selection,
  presets = [],
  actions = [],
  fetchAllMatching,
  summarizeSelection,
  embedded = false,
}) {
  const [hint, setHint] = useState('');
  const [loadingPreset, setLoadingPreset] = useState(null);
  const [running, setRunning] = useState(false);
  const [pendingAction, setPendingAction] = useState(null);
  const [actionConfig, setActionConfig] = useState({});
  const [lastResult, setLastResult] = useState(null);
  const [expanded, setExpanded] = useState(true);
  const [selectingAll, setSelectingAll] = useState(false);

  const selectedItems = selection.getSelectedItems();
  const summary = useMemo(() => {
    if (!selectedItems.length) return [];
    if (summarizeSelection) return summarizeSelection(selectedItems);
    return [];
  }, [selectedItems, summarizeSelection]);

  const recommendedActions = useMemo(() => {
    return actions.filter((action) => {
      if (!action.recommend) return false;
      const { eligible } = partitionForAction(
        selectedItems,
        action.canApply,
        action.getSkipReason
      );
      return action.recommend(selectedItems, eligible);
    });
  }, [actions, selectedItems]);

  if (!canManage || visibleItems.length === 0) return null;

  const handleSelectAllOnPage = () => {
    selection.selectAllVisible();
    setHint(`Selected ${visibleItems.length} on this page`);
  };

  const handleSelectAllMatching = async () => {
    if (!fetchAllMatching) {
      handleSelectAllOnPage();
      return;
    }

    setHint('');
    setSelectingAll(true);
    try {
      const pool = await fetchAllMatching();
      selection.registerItems(pool);
      selection.selectMany(pool.map(getItemId));
      setHint(`Selected ${pool.length} matching filters`);
    } catch (error) {
      setHint(error.message || 'Could not select all matching items.');
    } finally {
      setSelectingAll(false);
    }
  };

  const applyPreset = async (preset) => {
    setHint('');
    setLoadingPreset(preset.id);
    try {
      let pool = visibleItems;
      if (preset.scope === 'allMatching' && fetchAllMatching) {
        pool = await fetchAllMatching();
        selection.registerItems(pool);
      }

      const matched = selection.selectByPredicate(pool, preset.match);
      setHint(
        matched.length
          ? `${matched.length} selected · ${preset.label}`
          : `No match for "${preset.label}"`
      );
    } catch (error) {
      setHint(error.message || 'Could not apply smart selection.');
    } finally {
      setLoadingPreset(null);
    }
  };

  const openAction = (action) => {
    const { eligible, skipped } = partitionForAction(
      selectedItems,
      action.canApply,
      action.getSkipReason
    );

    setActionConfig(action.defaultConfig ? { ...action.defaultConfig } : {});
    setPendingAction({ action, eligible, skipped });
  };

  const executePending = async () => {
    if (!pendingAction) return;
    const { action, eligible } = pendingAction;
    if (!eligible.length) return;

    setRunning(true);
    try {
      let report;
      
      // Check if action should run once for all items
      if (action.runOnce) {
        try {
          await action.run(eligible, actionConfig);
          report = {
            succeeded: eligible,
            failed: [],
          };
        } catch (error) {
          report = {
            succeeded: [],
            failed: eligible.map(item => ({ item, error })),
          };
        }
      } else {
        // Run per item
        report = await runBulkDetailed(eligible, (item) => action.run(item, actionConfig));
      }
      
      setLastResult({
        actionLabel: action.label,
        succeeded: report.succeeded,
        failed: report.failed,
      });
      if (action.onComplete) await action.onComplete(report);
      selection.clear();
      setHint('');
      setPendingAction(null);
    } finally {
      setRunning(false);
    }
  };

  const handleClear = () => {
    selection.clear();
    setHint('');
  };

  const bulkToolbar = (
    <>
          {/* Compact toolbar header */}
          <div className="flex flex-wrap items-center gap-x-3 gap-y-2 border-b border-surface-border px-3 py-2">
            <div className="flex items-center gap-1.5 text-sm font-medium text-charcoal-800">
              <Sparkles className="h-3.5 w-3.5 text-primary-600" />
              Bulk
            </div>

            <span className="hidden h-4 w-px bg-surface-border sm:block" />

            <label className="flex cursor-pointer items-center gap-1.5 text-xs text-charcoal-600">
              <input
                type="checkbox"
                className="h-3.5 w-3.5 rounded border-surface-border text-primary-700 focus:ring-primary-400"
                checked={selection.allVisibleSelected}
                onChange={selection.toggleAllVisible}
                aria-label="Toggle all on page"
              />
              <span>
                {selection.visibleSelectedCount}/{visibleItems.length}
              </span>
            </label>

            <button
              type="button"
              disabled={selectingAll || visibleItems.length === 0}
              onClick={handleSelectAllOnPage}
              className="rounded-md border border-surface-border bg-surface-raised px-2 py-1 text-xs font-medium text-charcoal-700 hover:bg-surface-muted disabled:opacity-50"
            >
              Select page
            </button>
            <button
              type="button"
              disabled={selectingAll || visibleItems.length === 0}
              onClick={handleSelectAllMatching}
              className="rounded-md border border-surface-border bg-surface-raised px-2 py-1 text-xs font-medium text-charcoal-700 hover:bg-surface-muted disabled:opacity-50"
            >
              {selectingAll ? 'Selecting…' : 'Select all'}
            </button>

            <div className="ml-auto flex items-center gap-2">
              <span className="text-xs text-charcoal-500">
                Selected{' '}
                <strong className="text-charcoal-800">{selection.selectedCount}</strong>
              </span>
              {selection.selectedCount > 0 && (
                <button
                  type="button"
                  onClick={handleClear}
                  className="inline-flex items-center gap-1 text-xs text-charcoal-500 hover:text-charcoal-800"
                >
                  <X className="h-3 w-3" />
                  Clear
                </button>
              )}
              <button
                type="button"
                onClick={() => setExpanded((v) => !v)}
                className="inline-flex items-center gap-0.5 text-xs text-charcoal-500 hover:text-charcoal-800"
                aria-label={expanded ? 'Collapse' : 'Expand'}
              >
                <ChevronDown
                  className={`h-3.5 w-3.5 transition-transform ${expanded ? 'rotate-180' : ''}`}
                />
              </button>
            </div>
          </div>

          {expanded && (
            <div className="space-y-2 px-3 py-2.5">
              {/* Presets + hint in one row */}
              {(presets.length > 0 || hint) && (
                <div className="flex flex-wrap items-center gap-2">
                  {presets.map((preset) => (
                    <button
                      key={preset.id}
                      type="button"
                      disabled={!!loadingPreset}
                      onClick={() => applyPreset(preset)}
                      title={preset.hint}
                      className="rounded-md border border-surface-border bg-surface-muted/50 px-2 py-1 text-xs text-charcoal-700 transition-colors hover:border-primary-400 hover:bg-surface-muted disabled:opacity-50"
                    >
                      {loadingPreset === preset.id ? '…' : preset.label}
                    </button>
                  ))}
                  {hint && (
                    <span className="text-xs text-charcoal-500">{hint}</span>
                  )}
                </div>
              )}

              {/* Summary + actions only when selected */}
              {selection.selectedCount > 0 && (
                <div className="flex flex-wrap items-center gap-2 border-t border-surface-border pt-2">
                  {summary.map((row) => (
                    <span
                      key={row.key}
                      className="rounded bg-surface-muted px-1.5 py-0.5 text-[11px] text-charcoal-600"
                    >
                      {row.label} <strong>{row.count}</strong>
                    </span>
                  ))}

                  <span className="mx-1 hidden h-4 w-px bg-surface-border sm:block" />

                  {actions.map((action) => {
                    const { eligible } = partitionForAction(
                      selectedItems,
                      action.canApply,
                      action.getSkipReason
                    );
                    const recommended = recommendedActions.some((a) => a.id === action.id);

                    return (
                      <Button
                        key={action.id}
                        size="sm"
                        variant={action.variant || 'outline'}
                        disabled={!eligible.length || running}
                        leftIcon={action.icon}
                        onClick={() => openAction(action)}
                        className="!px-2 !py-1 !text-xs"
                      >
                        {action.label}
                        {eligible.length ? ` · ${eligible.length}` : ''}
                        {recommended ? ' ★' : ''}
                      </Button>
                    );
                  })}
                </div>
              )}

              <BulkResultBanner result={lastResult} onDismiss={() => setLastResult(null)} />
            </div>
          )}
    </>
  );

  return (
    <>
      {embedded ? (
        <div>{bulkToolbar}</div>
      ) : (
        <Card padding={false}>
          <CardContent className="p-0">{bulkToolbar}</CardContent>
        </Card>
      )}

      {pendingAction && (
        <Modal
          isOpen
          onClose={() => !running && setPendingAction(null)}
          title={`Confirm: ${pendingAction.action.label}`}
          size="lg"
        >
          <div className="space-y-4">
            <p className="text-sm text-charcoal-600">
              {pendingAction.action.description ||
                'Review eligible and skipped items before applying this bulk action.'}
            </p>

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <div className="rounded-lg border border-success-200 bg-success-50/50 p-3">
                <div className="mb-2 flex items-center gap-2 text-sm font-medium text-success-800">
                  <CheckCircle2 className="h-4 w-4" />
                  Will apply ({pendingAction.eligible.length})
                </div>
                <ul className="max-h-32 space-y-1 overflow-y-auto text-xs text-charcoal-700">
                  {pendingAction.eligible.slice(0, 8).map((item) => (
                    <li key={getItemId(item)} className="truncate">
                      {getItemLabel(item)}
                    </li>
                  ))}
                  {pendingAction.eligible.length > 8 && (
                    <li className="text-charcoal-500">
                      +{pendingAction.eligible.length - 8} more…
                    </li>
                  )}
                </ul>
              </div>

              <div className="rounded-lg border border-warning-200 bg-warning-50/50 p-3">
                <div className="mb-2 flex items-center gap-2 text-sm font-medium text-warning-800">
                  <AlertTriangle className="h-4 w-4" />
                  Skipped ({pendingAction.skipped.length})
                </div>
                {pendingAction.skipped.length === 0 ? (
                  <p className="text-xs text-charcoal-500">None</p>
                ) : (
                  <ul className="max-h-32 space-y-1 overflow-y-auto text-xs text-charcoal-700">
                    {pendingAction.skipped.slice(0, 8).map(({ item, reason }) => (
                      <li key={getItemId(item)}>
                        <span className="font-medium">{getItemLabel(item)}</span>
                        <span className="text-charcoal-500"> — {reason}</span>
                      </li>
                    ))}
                    {pendingAction.skipped.length > 8 && (
                      <li className="text-charcoal-500">
                        +{pendingAction.skipped.length - 8} more…
                      </li>
                    )}
                  </ul>
                )}
              </div>
            </div>

            {pendingAction.action.fields?.map((field) => {
              if (field.type === 'select') {
                return (
                  <Select
                    key={field.key}
                    label={field.label}
                    value={actionConfig[field.key] ?? field.defaultValue ?? ''}
                    onChange={(e) =>
                      setActionConfig((prev) => ({ ...prev, [field.key]: e.target.value }))
                    }
                    options={field.options}
                  />
                );
              }
              if (field.type === 'number') {
                return (
                  <Input
                    key={field.key}
                    label={field.label}
                    type="number"
                    value={actionConfig[field.key] ?? field.defaultValue ?? ''}
                    onChange={(e) =>
                      setActionConfig((prev) => ({ ...prev, [field.key]: e.target.value }))
                    }
                    min={field.min}
                  />
                );
              }
              return null;
            })}

            <div className="flex justify-end gap-2 pt-2">
              <Button variant="outline" onClick={() => setPendingAction(null)} disabled={running}>
                Cancel
              </Button>
              <Button
                variant={pendingAction.action.variant || 'primary'}
                loading={running}
                disabled={!pendingAction.eligible.length}
                onClick={executePending}
              >
                Apply to {pendingAction.eligible.length} item(s)
              </Button>
            </div>
          </div>
        </Modal>
      )}
    </>
  );
}
