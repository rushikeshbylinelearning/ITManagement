import Card, { CardContent } from './Card';

export function BulkActionBar({
  selectedCount,
  totalCount,
  allSelected,
  onToggleAll,
  onClear,
  children,
  canManage = true,
}) {
  if (!canManage || totalCount === 0) return null;

  return (
    <Card padding={false}>
      <CardContent className="flex flex-wrap items-center gap-3 p-3">
        <label className="flex cursor-pointer items-center gap-2 text-sm text-charcoal-700">
          <input
            type="checkbox"
            className="h-4 w-4 rounded border-surface-border text-primary-700 focus:ring-primary-400"
            checked={allSelected}
            onChange={onToggleAll}
          />
          <span>
            Select all on page ({selectedCount}/{totalCount})
          </span>
        </label>

        {selectedCount > 0 && (
          <>
            <span className="hidden h-4 w-px bg-surface-border sm:block" />
            <div className="flex flex-wrap items-center gap-2">{children}</div>
            <button
              type="button"
              onClick={onClear}
              className="text-sm text-charcoal-500 hover:text-charcoal-800"
            >
              Clear
            </button>
          </>
        )}
      </CardContent>
    </Card>
  );
}

export function SelectableCheckbox({ checked, onChange, label }) {
  return (
    <label className="inline-flex cursor-pointer items-center">
      <input
        type="checkbox"
        className="h-4 w-4 rounded border-surface-border text-primary-700 focus:ring-primary-400"
        checked={checked}
        onChange={onChange}
        aria-label={label}
      />
    </label>
  );
}
