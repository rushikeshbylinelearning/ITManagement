import { useMemo } from 'react';
import { ChevronDown } from 'lucide-react';

const defaultCategory = (item) => item.category || 'Uncategorized';
const defaultKey = (item) => item._id;

export default function GroupedInventoryList({
  items,
  columns,
  getCategory = defaultCategory,
  getItemKey = defaultKey,
}) {
  const groups = useMemo(() => {
    const grouped = new Map();

    for (const item of items) {
      const category = getCategory(item) || 'Uncategorized';
      if (!grouped.has(category)) grouped.set(category, []);
      grouped.get(category).push(item);
    }

    return [...grouped.entries()]
      .sort(([left], [right]) => left.localeCompare(right))
      .map(([category, categoryItems]) => ({
        category,
        items: [...categoryItems].sort((left, right) =>
          String(left.name || left.itemName || left.componentName || '').localeCompare(
            String(right.name || right.itemName || right.componentName || '')
          )
        ),
      }));
  }, [getCategory, items]);

  return (
    <div className="space-y-3">
      {groups.map((group) => (
        <details
          key={group.category}
          className="group overflow-hidden rounded-lg border border-surface-border bg-surface-raised"
          open
        >
          <summary className="flex cursor-pointer list-none items-center justify-between gap-3 bg-surface-muted/70 px-4 py-3">
            <div>
              <h3 className="text-sm font-semibold text-charcoal-800">{group.category}</h3>
              <p className="text-xs text-charcoal-500">
                {group.items.length} {group.items.length === 1 ? 'item' : 'items'}
              </p>
            </div>
            <ChevronDown className="h-4 w-4 text-charcoal-500 transition-transform group-open:rotate-180" />
          </summary>

          <div className="overflow-x-auto">
            <table className="min-w-full divide-y divide-surface-border text-sm">
              <thead className="bg-surface-muted/35">
                <tr>
                  {columns.map((column) => (
                    <th
                      key={column.key}
                      className={`whitespace-nowrap px-4 py-2.5 text-left text-xs font-medium uppercase tracking-wide text-charcoal-500 ${
                        column.className || ''
                      }`}
                    >
                      {column.label}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody className="divide-y divide-surface-border">
                {group.items.map((item) => (
                  <tr key={getItemKey(item)} className="hover:bg-surface-muted/35">
                    {columns.map((column) => (
                      <td
                        key={column.key}
                        className={`whitespace-nowrap px-4 py-3 text-charcoal-700 ${
                          column.cellClassName || ''
                        }`}
                      >
                        {column.render(item)}
                      </td>
                    ))}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </details>
      ))}
    </div>
  );
}
